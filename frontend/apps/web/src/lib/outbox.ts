'use client';
/**
 * Work done on this phone that waits to be sent, and the practice saved for use without a connection (R-16).
 * Everything is kept per signed-in student, so a shared phone never sends one student's answers as another's.
 */
import { addOp, sendOutcome, sendWaiting, type OutboxOp, type OutboxWork, type SendOutcome, type SessionPack } from '@nebriqo/shared';
import { api, ApiFailure } from './api';

const QUEUE = 'nbq.outbox', SAVED = 'nbq.saved', LESSONS = 'nbq.lessons', OWNER = 'nbq.owner', OLD_PROGRESS = 'nbq.progress-queue';
/** Fired on window whenever waiting or saved work changes; `detail` says what was just sent. */
export const CHANGED = 'nbq:outbox';
export type SentDetail = { sent: OutboxOp[]; refused: OutboxOp[] };
const SEND_TIMEOUT = 12_000;
const KEEP_DAYS = 3;

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return fallback; }
}
function write(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; /* storage full or blocked */ }
}
const changed = (detail?: SentDetail) => window.dispatchEvent(new CustomEvent(CHANGED, { detail }));
const id = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export const waiting = (userId: string): OutboxOp[] => read<OutboxOp[]>(QUEUE, []).filter((o) => o.userId === userId);

/** Puts work in the queue. False when the phone could not keep it (then it must not be reported as saved). */
export function hold(userId: string, work: OutboxWork): boolean {
  const op = { ...work, id: id(), userId, at: new Date().toISOString() } as OutboxOp;
  const ok = write(QUEUE, addOp(read<OutboxOp[]>(QUEUE, []), op));
  if (ok) changed();
  return ok;
}

async function send(op: OutboxOp): Promise<SendOutcome> {
  const [path, body] = op.type === 'answer' ? [`/v1/practice/sessions/${op.sessionId}/answers`, op.body]
    : op.type === 'finish' ? [`/v1/practice/sessions/${op.sessionId}/finish`, undefined]
      : op.type === 'drill' ? [`/v1/drills/${op.runId}/finish`, op.body]
        : [`/v1/content/topics/${op.topicId}/progress`, op.body];
  try { await api(path as string, { method: 'POST', body, timeoutMs: SEND_TIMEOUT }); return 'sent'; }
  catch (e) { return e instanceof ApiFailure ? sendOutcome(e.status, e.code) : 'retry'; }
}

let sending: Promise<{ offline: boolean }> | null = null;
/** Sends what is waiting, oldest first. Calls made while sending share the same run. */
export function flush(userId: string): Promise<{ offline: boolean }> {
  sending ??= (async () => {
    // More may be added while sending, so go round until a pass makes no progress.
    for (;;) {
      const done = await sendWaiting(waiting(userId), userId, send, (op) => { write(QUEUE, read<OutboxOp[]>(QUEUE, []).filter((o) => o.id !== op.id)); });
      if (done.sent.length || done.refused.length) changed({ sent: done.sent, refused: done.refused });
      if (done.offline || !(done.sent.length || done.refused.length) || !waiting(userId).length) return { offline: done.offline };
    }
  })().finally(() => { sending = null; });
  return sending;
}

// ---- practice saved on the phone ----
export type SavedSession = { userId: string; savedAt: string; /** What was asked for, so the same thing is not saved twice in a day. */ request: string; pack: SessionPack };
const allSaved = () => read<SavedSession[]>(SAVED, []);
export const savedSessions = (userId: string) => allSaved().filter((s) => s.userId === userId);
export const savedSession = (userId: string, sessionId: string) => savedSessions(userId).find((s) => s.pack.session.id === sessionId) ?? null;

/** Keeps a session on the phone (or brings it up to date). Old finished ones are cleared out. */
export function saveSession(userId: string, pack: SessionPack, request = ''): boolean {
  const old = Date.now() - KEEP_DAYS * 86_400_000;
  const busy = new Set(read<OutboxOp[]>(QUEUE, []).flatMap((o) => (o.type === 'answer' || o.type === 'finish' ? [o.sessionId] : [])));
  const before = allSaved().find((s) => s.pack.session.id === pack.session.id);
  const rest = allSaved().filter((s) => s.pack.session.id !== pack.session.id && (busy.has(s.pack.session.id) || (!s.pack.session.completed && Date.parse(s.savedAt) > old)));
  const ok = write(SAVED, [...rest, { userId, savedAt: before?.savedAt ?? new Date().toISOString(), request: request || before?.request || '', pack }]);
  if (ok) changed();
  return ok;
}
export function updateSaved(userId: string, sessionId: string, change: (pack: SessionPack) => SessionPack) {
  const s = savedSession(userId, sessionId);
  if (s) saveSession(userId, change(s.pack));
}

export type SavedLesson = { userId: string; topicId: string; name: string };
export const savedLessons = (userId: string) => read<SavedLesson[]>(LESSONS, []).filter((l) => l.userId === userId);
export function rememberLesson(userId: string, topicId: string, name: string) {
  write(LESSONS, [...read<SavedLesson[]>(LESSONS, []).filter((l) => !(l.userId === userId && l.topicId === topicId)), { userId, topicId, name }]);
}

/**
 * Called when a student's pages open. If someone else used this phone last, their saved pages and practice go
 * (their unsent answers stay, and are sent if they sign in again).
 */
export async function claimPhone(userId: string) {
  const last = read<string | null>(OWNER, null);
  if (last && last !== userId) {
    write(SAVED, savedSessions(userId));
    write(LESSONS, savedLessons(userId));
    await dropSavedPages();
  }
  write(OWNER, userId);
  // Lesson places queued by the earlier version of the app.
  for (const p of read<{ topicId: string; chunkOrder: number; completed?: boolean }[]>(OLD_PROGRESS, [])) hold(userId, { type: 'progress', topicId: p.topicId, body: { chunkOrder: p.chunkOrder, completed: p.completed } });
  try { localStorage.removeItem(OLD_PROGRESS); } catch { /* storage blocked */ }
}

async function dropSavedPages() {
  if (typeof caches === 'undefined') return;
  await Promise.all(['nebriqo-lessons', 'nebriqo-pages'].map((c) => caches.delete(c).catch(() => false)));
}
/** Signing out leaves nothing of the student's on the phone. The light mode choice stays: it belongs to the phone. */
export async function clearPhone() {
  try {
    for (const k of [QUEUE, SAVED, LESSONS, OWNER, OLD_PROGRESS]) localStorage.removeItem(k);
    for (const k of Object.keys(localStorage)) if (k.startsWith('nbq.test.')) localStorage.removeItem(k);   // what the exam screen kept
  } catch { /* storage blocked */ }
  await dropSavedPages();
}
