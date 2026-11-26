// The study plan (LP-04, LP-05; spec 7.6): which topics fall in which week, fitted to the programme's length and the batch's
// hours, in prerequisite order. Pure functions.
const DEFAULT_WEEKS = 12;     // the roadmap's weeks are written for the 12-week plan
const LAST_NEW_WEEK = 11;     // week 12 is for weak-topic sprints and mock tests

// A week of the 12-week plan, in a programme of `weeks` weeks. Never changes the order of two weeks.
const scaleWeek = (week, weeks) => Math.min(weeks, Math.max(1, Math.floor(((week - 1) * weeks) / DEFAULT_WEEKS) + 1));

const round1 = (n) => Math.ceil(n * 2) / 2;      // up to the next half hour

/**
 * topics: roadmap topics [{ slug, week, position, prerequisites }], whose weeks already respect prerequisites.
 * modes: { slug: 'test_out' | 'quick_review' | 'full' }; done: slugs already mastered by other means.
 * rules: { minutesPerTopic, minutesQuickReview, newLearningShare }.
 * Tested-out topics drop out (the plan gets shorter). The default weeks are scaled to the programme. If that would leave a
 * teaching week empty (skipped topics, a longer programme) or give a week more new learning than the hours allow, the topics are
 * spread evenly over the teaching weeks instead, still in order.
 */
function layoutPlan(topics, modes, { weeks, hoursPerWeek, done = [], rules }) {
  const skip = new Set(done);
  const minutesOf = (t) => (modes[t.slug] === 'quick_review' ? rules.minutesQuickReview : rules.minutesPerTopic);
  const todo = topics.filter((t) => modes[t.slug] !== 'test_out' && !skip.has(t.slug)).sort((a, b) => a.week - b.week || a.position - b.position);
  const capacity = Math.round(hoursPerWeek * 60 * rules.newLearningShare);
  const teaching = scaleWeek(LAST_NEW_WEEK, weeks);
  const total = todo.reduce((n, t) => n + minutesOf(t), 0);

  let placed = todo.map((t) => ({ t, week: scaleWeek(t.week, weeks) }));
  const load = (list) => list.reduce((m, p) => m.set(p.week, (m.get(p.week) ?? 0) + minutesOf(p.t)), new Map());
  const first = load(placed);
  const gap = Array.from({ length: teaching }, (_, i) => i + 1).some((w) => !first.has(w));
  const evened = todo.length > 0 && (gap || [...first.values()].some((m) => m > capacity));
  if (evened) {
    let before = 0;
    placed = todo.map((t) => {
      const m = minutesOf(t);
      const week = Math.min(teaching, Math.floor(((before + m / 2) * teaching) / total) + 1);   // by the middle of the topic's time
      before += m;
      return { t, week };
    });
  }
  const loads = load(placed);
  const heaviest = Math.max(0, ...loads.values());
  return {
    weeks: Array.from({ length: weeks }, (_, i) => {
      const week = i + 1;
      return { week, minutes: loads.get(week) ?? 0, topics: placed.filter((p) => p.week === week).map((p) => ({ slug: p.t.slug, mode: modes[p.t.slug] ?? 'full' })) };
    }),
    totalWeeks: weeks, hoursPerWeek, minutesAllowed: capacity, minutesNeeded: total, evened,
    tooTight: heaviest > capacity,
    hoursNeeded: heaviest > capacity ? round1(heaviest / rules.newLearningShare / 60) : null,
  };
}

// Day strings are India dates (YYYY-MM-DD).
const dayNumber = (d) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
const mondayOf = (d) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
// Which week of the programme today is; before the start it is week 1, after the end it stays at the last.
const weekNow = (startDate, today, weeks) => Math.min(weeks, Math.max(1, Math.floor((dayNumber(today) - dayNumber(startDate)) / 7) + 1));

// Tested-out topics enter spaced review a few each day, so they do not all fall due at once.
const reviewDelay = (index, perDay = 3) => Math.floor(index / perDay);

module.exports = { DEFAULT_WEEKS, scaleWeek, layoutPlan, mondayOf, weekNow, reviewDelay };
