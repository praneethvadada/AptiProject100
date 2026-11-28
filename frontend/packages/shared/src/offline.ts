// Practising on a weak or no connection (R-16; wireframes L1-S4, L1-S8, L7-S3, S2). Pure functions: the screens keep the
// data on the phone, these decide what it means.
import type { AnswerFeedback, AnswerKey, DailyPlan, DrillAnswer, OptionKey, PracticeSession } from './contracts';

/** Work done on the phone that the server has not received yet. Held until sent, in the order it was done. */
export type OutboxOp = { id: string; userId: string; at: string } & (
  | { type: 'answer'; sessionId: string; body: { questionId: string; optionKey: OptionKey; sure: boolean; seconds: number; answeredAt: string } }
  | { type: 'finish'; sessionId: string }
  | { type: 'drill'; runId: string; body: { answers: DrillAnswer[] } }
  | { type: 'progress'; topicId: string; body: { chunkOrder: number; completed?: boolean } }
);
type WithoutMeta<T> = T extends unknown ? Omit<T, 'id' | 'userId' | 'at'> : never;
export type OutboxWork = WithoutMeta<OutboxOp>;

/** Work that must arrive in order shares a group: one session, one drill run or one lesson. */
export const opGroup = (op: OutboxWork) => (op.type === 'drill' ? `d:${op.runId}` : op.type === 'progress' ? `l:${op.topicId}` : `s:${op.sessionId}`);

/** Adds work to the queue. An answer or a finish is kept once; lesson progress for a topic is merged into one. */
export function addOp(ops: OutboxOp[], op: OutboxOp): OutboxOp[] {
  if (op.type === 'progress') {
    const before = ops.find((o): o is Extract<OutboxOp, { type: 'progress' }> => o.type === 'progress' && o.userId === op.userId && o.topicId === op.topicId);
    const merged = before ? { ...op, body: { chunkOrder: Math.max(before.body.chunkOrder, op.body.chunkOrder), completed: before.body.completed || op.body.completed } } : op;
    return [...ops.filter((o) => o !== before), merged];
  }
  const same = ops.some((o) => o.userId === op.userId && o.type === op.type && opGroup(o) === opGroup(op) && (o.type !== 'answer' || op.type !== 'answer' || o.body.questionId === op.body.questionId));
  return same ? ops : [...ops, op];
}

/**
 * What an attempt to send means. offline: stop and wait. retry: keep it and try later. sent: the server has it.
 * refused: the server will never take it (the session is finished or gone), so it is dropped and the student is told.
 */
export type SendOutcome = 'sent' | 'offline' | 'retry' | 'refused';
export function sendOutcome(status: number, code = ''): SendOutcome {
  if (status >= 200 && status < 300) return 'sent';
  if (status === 0) return 'offline';
  if (code === 'already_answered') return 'sent';
  if (status === 401 || status === 408 || status === 429 || status >= 500) return 'retry';
  return 'refused';
}

/**
 * Sends one student's waiting work, oldest first. `settle` is called as soon as each piece is done with, so closing the
 * page half way loses nothing. A piece that must be retried holds back only its own group.
 */
export async function sendWaiting(ops: OutboxOp[], userId: string, send: (op: OutboxOp) => Promise<SendOutcome>, settle: (op: OutboxOp, outcome: 'sent' | 'refused') => void) {
  const held = new Set<string>();
  const done = { sent: [] as OutboxOp[], refused: [] as OutboxOp[], offline: false };
  for (const op of ops) {
    if (op.userId !== userId || held.has(opGroup(op))) continue;
    const outcome = await send(op);
    if (outcome === 'offline') { done.offline = true; break; }
    if (outcome === 'retry') { held.add(opGroup(op)); continue; }
    done[outcome].push(op);
    settle(op, outcome);
  }
  return done;
}

const answersIn = (ops: OutboxOp[]) => ops.reduce((n, o) => n + (o.type === 'answer' ? 1 : o.type === 'drill' ? o.body.answers.length : 0), 0);

/** "3 answers are waiting to send." Lesson places and finished marks are mentioned only when nothing else is waiting. */
export function waitingText(ops: OutboxOp[]): string | null {
  const n = answersIn(ops);
  if (n) return `${n} ${n === 1 ? 'answer is' : 'answers are'} waiting to send.`;
  return ops.length ? 'Your work is waiting to send.' : null;
}
/** "Back online. 3 answers sent." */
export function sentText(ops: OutboxOp[]): string {
  const n = answersIn(ops);
  return n ? `Back online. ${n} ${n === 1 ? 'answer' : 'answers'} sent.` : 'Back online. Your work is sent.';
}

/** Marks an answer on the phone, for the feedback shown before the server has it. The server marks it again when it arrives. */
export function markOnPhone(key: AnswerKey, chosen: OptionKey, seconds: number, limit: number | null, answered: number, total: number): AnswerFeedback {
  const correct = chosen === key.correctKey;
  return { correct, correctKey: key.correctKey, chosenKey: chosen, mistake: correct ? null : key.mistakes[chosen] ?? null,
    solution: key.solution, shortcut: key.shortcut, answered, total, overTime: limit !== null && seconds > limit, remedials: [] };
}

/** The session as it stands on this phone: the server's answers plus those still waiting. */
export function withWaiting<T extends PracticeSession>(session: T, ops: OutboxOp[], correctOf: (questionId: string, chosen: OptionKey) => boolean): T {
  const have = new Set(session.answers.map((a) => a.questionId));
  const extra = ops.flatMap((o) => (o.type === 'answer' && o.sessionId === session.session.id && !have.has(o.body.questionId)
    ? [{ questionId: o.body.questionId, optionKey: o.body.optionKey, correct: correctOf(o.body.questionId, o.body.optionKey), sure: o.body.sure, seconds: o.body.seconds }] : []));
  return extra.length ? { ...session, answers: [...session.answers, ...extra] } : session;
}

export type PackItem = { id: 'warmup' | 'practise' | 'review' | 'mistakes'; name: string; request: { kind: 'warmup' | 'review' | 'mistakes' } | { topicId: string; count: number } };

/** What to put on the phone for today: the practice still to do in the daily plan, and today's lesson. */
export function dayPack(day: DailyPlan): { lesson: { id: string; name: string } | null; sessions: PackItem[] } {
  const sessions: PackItem[] = [];
  for (const item of day.items) {
    if (item.done) continue;
    if (item.id === 'warmup') sessions.push({ id: 'warmup', name: 'Warm-up', request: { kind: 'warmup' } });
    else if (item.id === 'practise' && day.topic) sessions.push({ id: 'practise', name: `Practise: ${day.topic.name}`, request: { topicId: day.topic.id, count: Math.min(10, Math.max(1, item.questions)) } });
    else if (item.id === 'review') sessions.push({ id: 'review', name: 'Review', request: { kind: 'review' } });
    else if (item.id === 'mistakes' && item.due > 0) sessions.push({ id: 'mistakes', name: 'My mistakes', request: { kind: 'mistakes' } });
  }
  return { lesson: day.topic ? { id: day.topic.id, name: day.topic.name } : null, sessions };
}

/** Light mode (wireframe L1-S8): the student's choice, else on when the phone reports a slow or data-saving connection. */
export type LightChoice = 'auto' | 'on' | 'off';
export function lightMode(choice: LightChoice, connection?: { saveData?: boolean; effectiveType?: string } | null): 'off' | 'chosen' | 'slow' {
  if (choice === 'on') return 'chosen';
  if (choice === 'off') return 'off';
  return connection?.saveData || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '') ? 'slow' : 'off';
}
