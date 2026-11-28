// The rules a phone follows while a test runs: answers wait here until the server has them, so a lost connection loses nothing.
import type { TestAnswer, TestChange, TestQuestion, TestSaveReply, TestView } from './contracts';
import { formatDateIST, formatTimeIST } from './dates';

/** What the screen shows: the server's saved answers, with anything still waiting to be sent on top. */
export function mergeAnswers(saved: TestAnswer[], waiting: Record<string, TestChange>): Record<string, TestAnswer> {
  const out: Record<string, TestAnswer> = Object.fromEntries(saved.map((a) => [a.questionId, a]));
  for (const { at: _at, ...c } of Object.values(waiting)) out[c.questionId] = { ...c, seconds: Math.max(c.seconds, out[c.questionId]?.seconds ?? 0) };
  return out;
}

/** After a save: forget what the server answered about, unless it changed again while the request was on its way. */
export function stillWaiting<T extends TestChange>(waiting: Record<string, T>, sent: TestChange[], reply: Pick<TestSaveReply, 'saved' | 'rejected'>): Record<string, T> {
  const heard = new Set([...reply.saved, ...reply.rejected.map((r) => r.questionId)]);
  const out = { ...waiting };
  for (const c of sent) if (heard.has(c.questionId) && out[c.questionId]?.at === c.at) delete out[c.questionId];
  return out;
}

/** For the "submit this part?" sheet. */
export function reviewSummary(questions: Pick<TestQuestion, 'id' | 'no'>[], answers: Record<string, TestAnswer>) {
  const unanswered = questions.filter((q) => !answers[q.id]?.optionKey).map((q) => q.no);
  return { answered: questions.length - unanswered.length, total: questions.length, unanswered, flagged: questions.filter((q) => answers[q.id]?.flagged).map((q) => q.no) };
}

/** Seconds left by the server's clock, never below zero. */
export const secondsLeft = (deadlineAt: string, serverNowMs: number) => Math.max(0, Math.ceil((Date.parse(deadlineAt) - serverNowMs) / 1000));

/** A change waiting on the phone remembers its part and question number, so it can be sent after that part has ended. */
export type HeldChange = TestChange & { stage: number; no: number };

/** What to send next: the changes of the earliest part with anything waiting. Null when nothing waits. */
export function nextBatch(waiting: Record<string, HeldChange>): { stage: number; changes: TestChange[] } | null {
  const all = Object.values(waiting);
  if (!all.length) return null;
  const stage = Math.min(...all.map((c) => c.stage));
  return { stage, changes: all.filter((c) => c.stage === stage).map(({ stage: _s, no: _n, ...c }) => c) };
}

/**
 * What the exam screen opens with, before the server has been reached: the page's view, brought up to date with what this
 * phone has seen since the page was made (with no connection the page may be the phone's own, older copy). A later part
 * seen by the phone wins; for the same part the phone's answers are added to the page's.
 */
export function openingView(page: TestView, kept: TestView | null | undefined): TestView {
  if (!kept?.part || kept.id !== page.id) return page;
  if (!page.part || kept.part.stage > page.part.stage) return kept;
  if (kept.part.stage < page.part.stage) return page;
  const answers = new Map([...page.part.answers, ...kept.part.answers].map((a) => [a.questionId, a]));
  return { ...page, part: { ...page.part, answers: [...answers.values()] } };
}

/** The mark rule in words (AS-04). */
export function negativeText(negative: number): string {
  if (!negative) return 'No marks are taken off for wrong answers.';
  const share = ([[0.25, '¼'], [0.333, '⅓'], [0.33, '⅓'], [0.5, '½'], [0.2, '⅕'], [1, '1']] as const).find(([v]) => Math.abs(negative - v) < 0.002)?.[1] ?? String(negative);
  return `A wrong answer takes off ${share} mark. Leaving a question empty costs nothing.`;
}

const sameDay = (a: string, b: string) => formatDateIST(a) === formatDateIST(b);
/** "Mon, 7 Dec, 10:00 am" */
export const whenText = (iso: string) => `${formatDateIST(iso, { weekday: 'short', day: 'numeric', month: 'short' })}, ${formatTimeIST(iso)}`;

/** When a test can be taken (wireframe L14). `opensAt` null means it is open already or always. */
export function windowText(opensAt: string | null, closesAt: string | null, now: string): string {
  if (opensAt && Date.parse(opensAt) > Date.parse(now)) return `Opens ${whenText(opensAt)}${closesAt ? ` · Closes ${sameDay(opensAt, closesAt) ? formatTimeIST(closesAt) : whenText(closesAt)}` : ''}`;
  if (!closesAt) return 'Open now';
  const when = sameDay(closesAt, now) ? formatTimeIST(closesAt) : whenText(closesAt);
  return Date.parse(closesAt) <= Date.parse(now) ? `Closed ${when}` : `Open until ${when}`;
}

const minutes = (seconds: number) => { const n = Math.max(1, Math.floor(seconds / 60)); return `${n} minute${n === 1 ? '' : 's'}`; };
/** Starting when the window leaves less than the full time (wireframe L15-S3). */
export function lateText(shortened: { seconds: number; fullSeconds: number }, closesAt: string): { title: string; text: string } {
  return { title: `You have ${minutes(shortened.seconds)}`, text: `The window closes at ${formatTimeIST(closesAt)}, so your time ends then, not ${minutes(shortened.fullSeconds)} from now.` };
}

/** Answers chosen after the time ended (wireframe L15-S4). */
export function lateAnswersText(numbers: number[]): string | null {
  if (!numbers.length) return null;
  const list = [...new Set(numbers)].sort((a, b) => a - b);
  return `${list.length === 1 ? `Question ${list[0]} was` : `Questions ${list.slice(0, -1).join(', ')} and ${list.at(-1)} were`} answered after the time ended, so ${list.length === 1 ? 'it is' : 'they are'} not counted. Everything saved in time counts.`;
}

/** A length of time in a result: "45 s", "1 min 20 s", "12 min". */
export function durationText(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 600 && seconds % 60) return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
  return `${Math.round(seconds / 60)} min`;
}

/** When the worked solutions can be read, in words (wireframe L16). */
export function solutionsText(s: { open: boolean; opensAt: string | null; reason: string }, now: string): string {
  if (s.open) return 'The window has closed for everyone, so the solutions are open.';
  if (s.reason === 'topic_test') return 'Solutions are not shown for topic tests, which anyone can take at any time, so that the questions stay fair.';
  if (s.reason === 'window' && s.opensAt) return `Solutions open at ${sameDay(s.opensAt, now) ? formatTimeIST(s.opensAt) : whenText(s.opensAt)}, ten minutes after the test closes for everyone.`;
  if (s.reason === 'no_closing_time') return 'This test has no closing time yet. Solutions open after it is closed for everyone.';
  return 'Solutions open when everyone has finished the test.';
}

/** A time the student left the test screen or full screen (AS-08). `seconds` away is filled in on return. */
export type ScreenEvent = { id: string; kind: 'left' | 'fullscreen_exit'; at: number; seconds: number };

/** After the server has taken some events: keep those that were not sent, or have changed since. */
export function eventsStillWaiting(waiting: ScreenEvent[], sent: ScreenEvent[]): ScreenEvent[] {
  const done = new Map(sent.map((e) => [e.id, e.seconds]));
  return waiting.filter((e) => done.get(e.id) !== e.seconds);
}

/** "You left the test screen 2 times (45 s away)." Null when nothing happened. */
export function focusText(f: { leaves: number; awaySeconds: number; fullscreenExits: number }): string | null {
  const times = (n: number) => `${n} time${n === 1 ? '' : 's'}`;
  const parts = [
    f.leaves ? `left the test screen ${times(f.leaves)}${f.awaySeconds ? ` (${durationText(f.awaySeconds)} away)` : ''}` : null,
    f.fullscreenExits ? `left full screen ${times(f.fullscreenExits)}` : null,
  ].filter(Boolean);
  return parts.length ? `You ${parts.join(' and ')}.` : null;
}

/**
 * A new random id in the usual 8-4-4-4-12 form. Phones that open the app over plain http (a classroom network) have no
 * crypto.randomUUID, but do have getRandomValues; servers accept only well-formed ids.
 */
export function newId(source: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } | undefined = (globalThis as { crypto?: any }).crypto): string {
  if (source?.randomUUID) return source.randomUUID();
  const b = new Uint8Array(16);
  if (source?.getRandomValues) source.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6]! & 0x0f) | 0x40; b[8] = (b[8]! & 0x3f) | 0x80;      // version 4
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
