// The live classroom on a phone (R-22; LC-01, LC-02; wireframes L18, L19). What the API sends, and how it is said.
import type { OptionKey } from './contracts';

/** `GET /v1/live`: the student's batch, if they have one. */
export type LiveWhere = { batch: { name: string; collegeName: string } | null };

export type LiveStage = 'lobby' | 'voting' | 'closed' | 'revealed' | 'ended';
export type LiveQuestion = {
  no: number; stem: string; options: { key: OptionKey; text: string }[]; closesAt: string | null; myVote: OptionKey | null;
  /** Both only once the trainer shows the result. */
  correctKey?: OptionKey; chart?: { key: OptionKey; count: number; percent: number }[];
};
export type LiveState = {
  id: string; title: string; batchName: string; trainerName: string; status: 'open' | 'ended'; stage: LiveStage; version: number; serverNow: string; endedAt: string | null;
  question: LiveQuestion | null; joinedLate: { during: number | null; missed: number } | null; trainerAway: boolean;
};

export function lateJoinText(late: NonNullable<LiveState['joinedLate']>): { title: string; text: string } {
  return {
    title: late.during ? `You joined during question ${late.during}` : 'You joined after the class began',
    text: late.missed === 1 ? 'You missed one question.' : `You missed ${late.missed} questions.`,
  };
}

/** Said under the result chart. */
export function voteResultText(q: LiveQuestion): { text: string; right: boolean } {
  if (!q.myVote) return { text: `You did not vote. The answer is ${q.correctKey}.`, right: false };
  return q.myVote === q.correctKey ? { text: `Your vote: ${q.myVote}, correct.`, right: true } : { text: `Your vote: ${q.myVote}. The answer is ${q.correctKey}.`, right: false };
}

/** A vote chosen on the phone that the server has not confirmed is still worth sending only while that question takes votes. */
export const voteStillOpen = (state: LiveState, no: number) => state.status === 'open' && state.stage === 'voting' && state.question?.no === no;
