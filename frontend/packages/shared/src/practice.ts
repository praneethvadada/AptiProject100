/** m:ss, for the practice timer. */
export const clockText = (seconds: number) => `${Math.floor(Math.abs(seconds) / 60)}:${String(Math.abs(Math.round(seconds)) % 60).padStart(2, '0')}`;

/** What the timer says. With no limit (the Learning stage) there is no countdown. */
export function timerState(elapsed: number, limit: number | null): { text: string; over: boolean } {
  if (limit === null) return { text: 'No timer: take your time', over: false };
  const left = limit - elapsed;
  return left >= 0 ? { text: `${clockText(left)} left`, over: false } : { text: `${clockText(left)} over time`, over: true };
}

/** Whether what a student typed matches the expected answer, ignoring case, spaces, commas, currency signs and a final full stop. */
export function sameAnswer(given: string, expected: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[₹,\s]|rs\.?/g, '').replace(/[.%]+$/, '').replace(/×/g, 'x').replace(/−/g, '-');
  const g = norm(given);
  return g.length > 0 && expected.split('|').some((e) => norm(e) === g);
}

/** The first question without an answer, or -1 when every question has one. */
export const firstUnanswered = (questionIds: string[], answered: { questionId: string }[]) => {
  const done = new Set(answered.map((a) => a.questionId));
  return questionIds.findIndex((id) => !done.has(id));
};

/** A due date next to today's, in words: "today", "tomorrow", "in 3 days", "2 days ago". Both are YYYY-MM-DD. */
export function dayText(day: string, today: string): string {
  const n = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
