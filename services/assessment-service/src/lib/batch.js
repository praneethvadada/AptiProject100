// R-21 batch results (AS-07): ranks, a topic heat map and per-question analysis for one test and one group of students.
// Pure functions.
const round2 = (n) => Math.round(n * 100) / 100;
const pc = (n, of) => (of ? Math.round((n / of) * 100) : null);
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length ? (a.length % 2 ? a[m] : round2((a[m - 1] + a[m]) / 2)) : null; };

const MIN_FOR_FLAGS = 5;      // below this many students a share says little
const HARD_BELOW = 30;        // per cent right

/**
 * Orders students: finished ones by marks (equal marks share a rank: 1, 2, 2, 4), then those writing, then those who
 * have not taken it; names break ties for the order only. rows: [{ status, marks, name }].
 */
function rank(rows) {
  const order = { finished: 0, running: 1, not_taken: 2 };
  const sorted = [...rows].sort((a, b) => order[a.status] - order[b.status] || (b.marks ?? 0) - (a.marks ?? 0) || String(a.name).localeCompare(String(b.name)));
  let at = 0, last = null;
  return sorted.map((r, i) => {
    if (r.status !== 'finished') return { ...r, rank: null };
    if (r.marks !== last) { at = i + 1; last = r.marks; }
    return { ...r, rank: at };
  });
}

function summary(rows) {
  const done = rows.filter((r) => r.status === 'finished');
  const percents = done.map((r) => r.percent);
  return {
    students: rows.length, finished: done.length, running: rows.filter((r) => r.status === 'running').length, notTaken: rows.filter((r) => r.status === 'not_taken').length,
    average: done.length ? Math.round(percents.reduce((a, b) => a + b, 0) / done.length) : null, median: median(percents),
    highest: done.length ? Math.max(...percents) : null, lowest: done.length ? Math.min(...percents) : null,
  };
}

/**
 * answers: every question of every finished paper [{ userId, questionId, topicSlug, optionKey|null, correct, seconds }].
 * topics: the batch's share right per topic, weakest first; byStudent: Map userId -> { slug: [right, asked] }.
 */
function heatMap(answers) {
  const topics = new Map(), byStudent = new Map();
  for (const a of answers) {
    const t = topics.get(a.topicSlug) ?? { slug: a.topicSlug, correct: 0, total: 0 };
    t.total++; if (a.correct) t.correct++; topics.set(a.topicSlug, t);
    const mine = byStudent.get(a.userId) ?? {};
    const cell = mine[a.topicSlug] ?? [0, 0];
    mine[a.topicSlug] = [cell[0] + (a.correct ? 1 : 0), cell[1] + 1];
    byStudent.set(a.userId, mine);
  }
  return { topics: [...topics.values()].map((t) => ({ ...t, percent: pc(t.correct, t.total) })).sort((a, b) => a.percent - b.percent || b.total - a.total || a.slug.localeCompare(b.slug)), byStudent };
}

/**
 * One row for each question anyone was asked (papers differ between students), the least often right first.
 * Flags, once at least 5 were asked: 'hard' (under 30% right) and 'wrong_preferred' (a wrong option chosen more often
 * than the right one, often a sign of a wrong key or an unclear question).
 * questions: Map id -> { stem, topicSlug, level, correctKey, options: [{ key, text }] }.
 */
function questionStats(answers, questions) {
  const by = new Map();
  for (const a of answers) by.set(a.questionId, [...(by.get(a.questionId) ?? []), a]);
  return [...by].map(([id, list]) => {
    const q = questions.get(id);
    const options = q.options.map((o) => ({ key: o.key, text: o.text, count: list.filter((a) => a.optionKey === o.key).length }));
    const correct = list.filter((a) => a.correct).length, answered = list.filter((a) => a.optionKey).length;
    const right = options.find((o) => o.key === q.correctKey)?.count ?? 0;
    const flags = [];
    if (list.length >= MIN_FOR_FLAGS) {
      if (pc(correct, list.length) < HARD_BELOW) flags.push('hard');
      if (options.some((o) => o.key !== q.correctKey && o.count > right)) flags.push('wrong_preferred');
    }
    return { id, stem: q.stem, topicSlug: q.topicSlug, level: q.level, correctKey: q.correctKey, asked: list.length, answered, correct, percent: pc(correct, list.length),
      options, medianSeconds: median(list.filter((a) => a.optionKey).map((a) => a.seconds)), flags };
  }).sort((a, b) => a.percent - b.percent || b.asked - a.asked || a.stem.localeCompare(b.stem));
}

module.exports = { MIN_FOR_FLAGS, HARD_BELOW, rank, summary, heatMap, questionStats };
