// The rules a phone follows while a test runs: answers wait here until the server has them, so a lost connection loses nothing.
import type { TestAnswer, TestChange, TestQuestion, TestSaveReply } from './contracts';

/** What the screen shows: the server's saved answers, with anything still waiting to be sent on top. */
export function mergeAnswers(saved: TestAnswer[], waiting: Record<string, TestChange>): Record<string, TestAnswer> {
  const out: Record<string, TestAnswer> = Object.fromEntries(saved.map((a) => [a.questionId, a]));
  for (const { at: _at, ...c } of Object.values(waiting)) out[c.questionId] = { ...c, seconds: Math.max(c.seconds, out[c.questionId]?.seconds ?? 0) };
  return out;
}

/** After a save: forget what the server answered about, unless it changed again while the request was on its way. */
export function stillWaiting(waiting: Record<string, TestChange>, sent: TestChange[], reply: Pick<TestSaveReply, 'saved' | 'rejected'>): Record<string, TestChange> {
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
