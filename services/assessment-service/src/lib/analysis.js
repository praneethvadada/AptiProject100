// R-19 results and analysis (AS-06; spec 20; wireframe L16): what a finished test says about accuracy, speed, sections and
// topics, and when its solutions may be shown. Pure functions; times are milliseconds.
const { LATE_SYNC_MS } = require('./engine');

const WEAK_SHARE = 0.6;      // a topic with fewer than this share right is one to work on (our figure)
const WORK_ON = 3;

const percent = (n, of) => (of ? Math.round((n / of) * 100) : null);
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length ? (a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2)) : null; };

// Speed and accuracy of some answers. Speed counts only questions that were answered.
function measure(items) {
  const done = items.filter((i) => i.answered);
  const correct = items.filter((i) => i.correct).length;
  const med = median(done.map((i) => i.seconds)), target = median(items.map((i) => i.targetSeconds));
  return {
    total: items.length, answered: done.length, correct, accuracyPercent: percent(correct, done.length),
    medianSeconds: med, targetSeconds: target, withinTarget: items.filter((i) => i.correct && i.seconds <= i.targetSeconds).length,
    slow: med !== null && target !== null && med > target,
  };
}

/**
 * items: every question of the paper [{ section, topicSlug, answered, correct, seconds, targetSeconds }];
 * sections: the marked rows from the result (same order as item.section).
 * Topics come weakest first. workOn: up to three topics, the least right first, then those answered too slowly.
 */
function analyse(items, sections) {
  const bySlug = new Map();
  for (const i of items) bySlug.set(i.topicSlug, [...(bySlug.get(i.topicSlug) ?? []), i]);
  const topics = [...bySlug].map(([slug, list]) => ({ slug, ...measure(list) }))
    .sort((a, b) => a.correct / a.total - b.correct / b.total || b.total - a.total || a.slug.localeCompare(b.slug));
  const weak = topics.filter((t) => t.correct / t.total < WEAK_SHARE).map((t) => ({ slug: t.slug, why: 'accuracy' }));
  const slow = topics.filter((t) => t.correct / t.total >= WEAK_SHARE && t.slow).sort((a, b) => b.medianSeconds / b.targetSeconds - a.medianSeconds / a.targetSeconds).map((t) => ({ slug: t.slug, why: 'speed' }));
  return {
    ...measure(items),
    sections: sections.map((s, n) => { const m = measure(items.filter((i) => i.section === n)); return { ...s, accuracyPercent: m.accuracyPercent, medianSeconds: m.medianSeconds, targetSeconds: m.targetSeconds, slow: m.slow }; }),
    topics, workOn: [...weak, ...slow].slice(0, WORK_ON),
  };
}

/**
 * May the solutions be shown (AS-06: "after the window closes")? They open once nobody can still add an answer: every
 * window has closed, no one is still writing, and the time for answers held on a phone to arrive has passed.
 * openings: the live ones [{ closesAt|null }]; running: someone's attempt is unfinished; lastTimedEnd: the latest end of
 * a part that ran out of time, or null.
 * Returns { open, opensAt|null, reason }: open | topic_test | no_closing_time | still_writing | window.
 */
function solutionsState({ type, openings, running, lastTimedEnd, now }) {
  const shut = (reason, opensAt = null) => ({ open: false, opensAt, reason });
  // A topic test can be taken at any time (BT-07), so there is no moment when everyone has finished.
  if (type === 'topic') return shut('topic_test');
  if (openings.some((o) => o.closesAt === null)) return shut('no_closing_time');
  const closes = openings.length ? Math.max(...openings.map((o) => o.closesAt)) : null;
  if (running) return closes !== null && closes > now ? shut('window', closes + LATE_SYNC_MS) : shut('still_writing');
  const last = Math.max(closes ?? 0, lastTimedEnd ?? 0);
  const opensAt = last ? last + LATE_SYNC_MS : null;
  return opensAt !== null && now < opensAt ? shut('window', opensAt) : { open: true, opensAt, reason: 'open' };
}

module.exports = { WEAK_SHARE, WORK_ON, measure, analyse, solutionsState };
