// R-13 spaced review (spec 7.7, LP-08, LP-09): a mastered topic comes back after 1, 3, 7, 14 and 30 days (the settings' gaps).
// A passed review moves to the next, longer gap; a failed one goes back to the shortest gap and the topic drops to Practised (7.2).
// Pure functions; dates are India-time day strings (YYYY-MM-DD).

const addDays = (day, n) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const gapAt = (gaps, step) => gaps[Math.min(Math.max(step, 0), gaps.length - 1)];

// The first review after a topic is mastered (or tested out).
const firstReview = (gaps, today) => ({ step: 0, dueOn: addDays(today, gapAt(gaps, 0)) });

// After a review: stretch the gap when passed (staying at the longest once there), start again at the shortest when failed.
function afterReview(step, passed, gaps, today) {
  const next = passed ? Math.min(step + 1, gaps.length - 1) : 0;
  return { step: next, dueOn: addDays(today, gapAt(gaps, next)) };
}

// Does this session count as the topic's review? It needs enough questions of the topic (all of them if the topic has fewer),
// and is passed at the review accuracy. Returns null when there are too few to judge.
function judge({ n, correct }, rules, available) {
  const need = Math.min(rules.minQuestions, available ?? rules.minQuestions);
  if (n < Math.max(1, need)) return null;
  return { passed: correct / n >= rules.accuracy };
}

const isDue = (review, today) => !!review && review.dueOn <= today;

// LP-09: once a track has three mastered topics, mixed review also draws from them.
function mixTopics(topics, statusOf, perTrack = 3) {
  const byTrack = new Map();
  for (const t of topics) if (['mastered', 'retained'].includes(statusOf(t.slug))) byTrack.set(t.trackCode, [...(byTrack.get(t.trackCode) ?? []), t.slug]);
  return [...byTrack.values()].filter((l) => l.length >= perTrack).flat();
}

module.exports = { addDays, firstReview, afterReview, judge, isDue, mixTopics };
