// The daily plan (R-08; LP-06, FD-02; spec 7.7): warm-up, new learning and mixed review, sized to the batch's hours a week.
// Pure functions. The specification's figures: 5 to 10 minutes of warm-up, 20 to 30 of new learning, 10 to 15 of review,
// about 50 minutes a day on 6 days at the default 6 hours a week.
// The specification's own example: 6 hours a week is about 50 minutes a day on 6 days; other hours scale from there.
const DEFAULT_HOURS = 6, DEFAULT_DAILY = 50, SECONDS_PER_WARMUP_QUESTION = 45, PARTS_A_DAY = 2;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// More hours give more new learning; warm-up and review stay within the specification's ranges.
function minutesFor(hoursPerWeek) {
  const daily = Math.round((hoursPerWeek * DEFAULT_DAILY) / DEFAULT_HOURS);
  const warmup = clamp(Math.round(daily * 0.16), 5, 10), review = clamp(Math.round(daily * 0.24), 10, 15);
  return { daily, warmup, review, newLearning: Math.max(10, daily - warmup - review) };
}

const warmupCount = (minutes) => clamp(Math.ceil((minutes * 60) / SECONDS_PER_WARMUP_QUESTION), 5, 15);

/**
 * How much each foundation skill needs the warm-up (FD-02: weighted to weak skills). stats: { answers, correct, medianSeconds }
 * over recent answers. Never practised counts as fairly weak; every skill keeps some weight, so strong ones stay sharp.
 */
function warmupWeight(stats, targetSeconds) {
  if (!stats?.answers) return 3;
  const wrongShare = 1 - stats.correct / stats.answers;
  const slow = targetSeconds && stats.medianSeconds > targetSeconds ? 1 : 0;
  return Math.round((1 + 4 * wrongShare + slow) * 100) / 100;
}

/**
 * Today's new topic. ordered: topics in plan order, each { slug, week, status, locked, parts, partsRead, lessonDone, lessonAllowed, questions }.
 * Only a topic that is open, not yet practised and has something to do. One already being learnt, from this week or earlier,
 * comes first; otherwise the first in plan order.
 */
function pickNew(ordered, currentWeek = Infinity) {
  const lesson = (t) => t.parts > 0 && !t.lessonDone && t.lessonAllowed;
  const ready = ordered.filter((t) => !t.locked && (t.status === 'not_started' || t.status === 'learning') && (lesson(t) || t.questions > 0));
  return ready.find((t) => t.status === 'learning' && t.week <= currentWeek) ?? ready[0] ?? null;
}

// Plan order: everything due by this week (earlier weeks first), then what comes later.
const planOrder = (weeks) => weeks.flatMap((w) => w.topics.map((t) => ({ ...t, week: w.week })));

/**
 * Today's list. state: { minutes, warmup: { available, done }, topic: { parts, from, read, lessonDone, questions, practised } | null,
 * review: { topics, mix, done }, mistakes: { due, done } }. An item shows when there is something to do or it was done today.
 */
function itemsFor(s) {
  const items = [];
  const add = (id, minutes, done, extra = {}) => items.push({ id, minutes, done: !!done, ...extra });
  if (s.warmup.available || s.warmup.done) add('warmup', s.minutes.warmup, s.warmup.done);
  const t = s.topic;
  if (t) {
    const hasLesson = t.parts > 0 && t.from < t.parts, hasPractice = t.questions > 0;
    const n = s.minutes.newLearning;
    if (hasLesson) {
      const to = Math.min(t.parts, t.from + PARTS_A_DAY);
      add('learn', hasPractice ? Math.ceil(n / 2) : n, t.lessonDone || t.read >= to, { fromPart: t.from + 1, toPart: to, parts: t.parts });
    }
    if (hasPractice) add('practise', hasLesson ? Math.floor(n / 2) : n, t.practised, { questions: Math.min(10, t.questions) });
  }
  const review = s.review.topics > 0 || s.review.mix > 0 || s.review.done, mistakes = s.mistakes.due > 0 || s.mistakes.done;
  const r = s.minutes.review, half = Math.round(r / 2);
  if (review) add('review', mistakes ? r - half : r, s.review.done, { topics: s.review.topics });
  if (mistakes) add('mistakes', review ? half : r, s.mistakes.done, { due: s.mistakes.due });
  return items;
}

const dayNumber = (d) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
/**
 * Days in a row with the warm-up plus one more item (wireframe L1). kinds: [{ day, kind }] of finished work.
 * Today does not break the run until it is over.
 */
function streakFrom(kinds, today) {
  const days = new Map();
  for (const k of kinds) days.set(dayNumber(k.day), (days.get(dayNumber(k.day)) ?? new Set()).add(k.kind));
  const counts = (d) => { const set = days.get(d); return !!set && set.has('warmup') && set.size > 1; };
  let d = dayNumber(today);
  if (!counts(d)) d -= 1;
  let n = 0;
  while (counts(d - n)) n++;
  return n;
}

module.exports = { PARTS_A_DAY, minutesFor, warmupCount, warmupWeight, pickNew, planOrder, itemsFor, streakFrom };
