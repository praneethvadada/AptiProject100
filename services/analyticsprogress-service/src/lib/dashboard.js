// The student's progress page (R-15; RP-01, wireframes L17 and L17D). Pure functions.
// Trends (speed, days active) need a few days of answers before they say anything (L17-S1).
const TREND_DAYS = 5, QUIET_DAYS = 7;
const AREAS = [
  { key: 'foundations', name: 'Foundations', tracks: ['F'] }, { key: 'quant', name: 'Quantitative', tracks: ['Q'] },
  { key: 'logical', name: 'Logical', tracks: ['L', 'N'] }, { key: 'verbal', name: 'Verbal', tracks: ['V'] }, { key: 'di', name: 'Data interpretation', tracks: ['D'] },
];
const dayNumber = (d) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
const pc = (n, of) => (of ? Math.round((n / of) * 100) : 0);
const AT_LEAST = { practised: ['practised', 'mastered', 'retained'], mastered: ['mastered', 'retained'] };

// One word on an area's speed from its topics (the desktop table): the pattern that needs help, else on target.
function areaSpeed(speeds) {
  const worst = (flag, by) => speeds.filter((s) => s.flag === flag).sort(by)[0];
  const slow = worst('accurate_slow', (a, b) => b.ratio - a.ratio);
  if (slow) return { state: 'slow', ratio: slow.ratio };
  const careless = worst('fast_careless', (a, b) => a.accuracyPercent - b.accuracyPercent);
  if (careless) return { state: 'careless', accuracyPercent: careless.accuracyPercent };
  if (speeds.some((s) => s.enough && s.targetSeconds !== null)) return { state: 'on_target' };
  return { state: speeds.length ? 'too_early' : 'not_started' };
}

/** topics: [{ slug, trackCode }]; statusOf(slug); speeds: [{ slug, flag, ... }]. Mastered share of every area. */
function areas(topics, statusOf, speeds) {
  const by = new Map(speeds.map((s) => [s.slug, s]));
  return AREAS.map((a) => {
    const mine = topics.filter((t) => a.tracks.includes(t.trackCode));
    const mastered = mine.filter((t) => AT_LEAST.mastered.includes(statusOf(t.slug))).length;
    return { key: a.key, name: a.name, total: mine.length, mastered, practised: mine.filter((t) => statusOf(t.slug) === 'practised').length,
      learning: mine.filter((t) => statusOf(t.slug) === 'learning').length, percent: pc(mastered, mine.length), speed: areaSpeed(mine.map((t) => by.get(t.slug)).filter(Boolean)) };
  });
}

/**
 * days: India dates on which the student did something; since: when to count from (the plan's start, else the first such day).
 * Returns how many days had answers, out of how many, and whether last week was empty.
 */
function activity(days, today, since = null) {
  const t = dayNumber(today);
  const done = [...new Set(days.map(dayNumber))].filter((d) => d <= t);
  const first = since && dayNumber(since) <= t ? dayNumber(since) : done.length ? Math.min(...done) : t;
  const from = Math.min(first, done.length ? Math.min(...done) : first);
  const last = done.length ? Math.max(...done) : null;
  return { days: done.length, active: done.filter((d) => d >= from).length, of: t - from + 1, quietWeek: last !== null && t - last > QUIET_DAYS, early: done.length < TREND_DAYS };
}

/** Of the topics the plan has reached (this week and earlier), how many are practised or better. null before the plan has any. */
function planCompletion(weeks, currentWeek) {
  const due = weeks.filter((w) => w.week <= currentWeek).flatMap((w) => w.topics);
  return due.length ? { percent: pc(due.filter((t) => AT_LEAST.practised.includes(t.status)).length, due.length), done: due.filter((t) => AT_LEAST.practised.includes(t.status)).length, due: due.length } : null;
}

/**
 * Learning gain (spec 8.3 and 20): the final test, a parallel form of the baseline, against the baseline. `share` is the
 * part of the possible gain achieved, (final − baseline) / (100 − baseline); null when the baseline left nothing to gain.
 * Null until both tests are finished.
 */
function learningGain(baseline, final) {
  if (baseline === undefined || baseline === null || final === undefined || final === null) return null;
  return { baseline, final, change: final - baseline, share: baseline < 100 ? Math.round(((final - baseline) / (100 - baseline)) * 100) : null };
}

module.exports = { learningGain, TREND_DAYS, QUIET_DAYS, AREAS, areas, areaSpeed, activity, planCompletion };
