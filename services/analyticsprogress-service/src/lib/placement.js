// Placement from the baseline (BT-03, FD-04; spec 8.2). Pure functions.
// "For each topic cluster the result places the student": test out (strong accuracy at target time; topics marked Mastered),
// quick review (good accuracy but slow or unsteady) or full learning. The specification does not list the clusters or give figures:
// the groups below are ours (to confirm with CCC), and the figures are settings (content-service, group "Placement").

const SECTIONS = { foundations: 'Foundations', quant: 'Quantitative aptitude', logical: 'Logical and non-verbal reasoning', verbal: 'Verbal ability', di: 'Data interpretation' };
const range = (letter, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `${letter}${from + i}`);
const c = (key, section, name, codes) => ({ key, section, name, codes });

// Every roadmap topic code (spec 7.4) is in exactly one cluster.
const CLUSTERS = [
  c('F-calculation', 'foundations', 'Calculation fluency', ['F1', 'F2', 'F3', 'F5', 'F6']),
  c('F-fractions', 'foundations', 'Fractions and percentages', ['F4']),
  c('F-equations', 'foundations', 'Simple equations', ['F7']),
  c('F-charts', 'foundations', 'Reading tables and charts', ['F8']),
  c('F-english', 'foundations', 'English basics', ['F9']),
  c('F-logic', 'foundations', 'Logic basics', ['F10']),
  c('Q-number', 'quant', 'Number system', ['Q1', 'Q2', 'Q3', 'Q4', 'Q30']),
  c('Q-ratio', 'quant', 'Ratio, percentages and mixtures', ['Q8', 'Q9', 'Q13', 'Q14']),
  c('Q-money', 'quant', 'Profit, loss and interest', ['Q10', 'Q11', 'Q12']),
  c('Q-algebra', 'quant', 'Averages, numbers, ages and algebra', ['Q5', 'Q6', 'Q7', 'Q20', 'Q21', 'Q22']),
  c('Q-time', 'quant', 'Time, work, speed and distance', range('Q', 15, 19)),
  c('Q-geometry', 'quant', 'Geometry and mensuration', ['Q23', 'Q24', 'Q25']),
  c('Q-counting', 'quant', 'Counting and probability', ['Q26', 'Q27']),
  c('Q-calendar', 'quant', 'Clocks and calendars', ['Q28', 'Q29']),
  c('L-series', 'logical', 'Series, coding and patterns', ['L1', 'L2', 'L3', 'L14']),
  c('L-relations', 'logical', 'Directions, relations and ranking', ['L4', 'L5', 'L6']),
  c('L-arrange', 'logical', 'Arrangements and puzzles', ['L7', 'L8', 'L9', 'L15']),
  c('L-deduce', 'logical', 'Statements and deductions', range('L', 10, 13)),
  c('L-figures', 'logical', 'Figure reasoning', range('N', 1, 5)),
  c('V-grammar', 'verbal', 'Grammar and usage', ['V1', 'V4', 'V8']),
  c('V-vocabulary', 'verbal', 'Vocabulary and idioms', ['V5', 'V7']),
  c('V-correction', 'verbal', 'Errors and sentence correction', ['V2', 'V3']),
  c('V-reading', 'verbal', 'Reading and reasoning', ['V6', 'V9', 'V10', 'V11']),
  c('D-charts', 'di', 'Tables, charts and caselets', range('D', 1, 6)),
  c('D-sets', 'di', 'Venn diagrams and sets', ['D7']),
];
const MODES = ['test_out', 'quick_review', 'full'];
const share = (n, of) => (of ? n / of : 0);
const pc = (n, of) => Math.round(share(n, of) * 100);

/** The decision for one cluster from what was asked of it. rules: settings.placement. */
function decide({ asked, correct, within }, rules) {
  if (!asked) return { mode: 'full', reason: 'not_asked' };
  if (asked >= rules.testOut.minQuestions && share(within, asked) >= rules.testOut.accuracy) return { mode: 'test_out', reason: 'strong' };
  if (share(correct, asked) >= rules.quickReview.accuracy) {
    const reason = asked < rules.testOut.minQuestions ? 'few_questions' : share(correct, asked) >= rules.testOut.accuracy ? 'slow' : 'unsteady';
    return { mode: 'quick_review', reason };
  }
  return { mode: 'full', reason: 'weak' };
}

/**
 * items: the baseline's per-question record [{ section, topicCode, answered, correct, withinTarget, seconds, targetSeconds }];
 * topics: the roadmap [{ slug, code, name }].
 * Returns { clusters, areas, foundations: { eligible, withinPercent } }. Topic ids are listed per cluster.
 */
function place(items, topics, rules) {
  const byCode = new Map(topics.filter((t) => t.code).map((t) => [t.code, t]));
  const clusters = CLUSTERS.map((k) => {
    const mine = items.filter((i) => k.codes.includes(i.topicCode));
    const tally = { asked: mine.length, correct: mine.filter((i) => i.correct).length, within: mine.filter((i) => i.withinTarget).length };
    return { key: k.key, section: k.section, name: k.name, ...tally, ...decide(tally, rules), topics: k.codes.map((code) => byCode.get(code)?.slug).filter(Boolean) };
  }).filter((k) => k.topics.length);

  const found = items.filter((i) => i.section === 'foundations');
  const foundWithin = found.filter((i) => i.withinTarget).length;
  const foundations = { withinPercent: pc(foundWithin, found.length), eligible: found.length > 0 && share(foundWithin, found.length) >= rules.foundationsSkip.accuracy };

  const areas = Object.entries(SECTIONS).map(([key, name]) => {
    const mine = items.filter((i) => i.section === key), done = mine.filter((i) => i.answered);
    const correct = mine.filter((i) => i.correct).length, within = mine.filter((i) => i.withinTarget).length;
    const times = done.map((i) => i.seconds).sort((a, b) => a - b), targets = mine.map((i) => i.targetSeconds).sort((a, b) => a - b);
    const mid = (l) => (l.length ? l[Math.floor((l.length - 1) / 2)] : null);
    return { key, name, total: mine.length, answered: done.length, percent: pc(correct, mine.length), withinPercent: pc(within, mine.length),
      slow: times.length > 0 && mid(times) > mid(targets) };
  });
  return { clusters, areas, foundations };
}

/** What each topic gets: { slug: mode }. Topics in no cluster (added later by an administrator) are learnt in full. */
function topicModes(placement, topics, { skipFoundations = false } = {}) {
  const modes = Object.fromEntries(topics.map((t) => [t.slug, 'full']));
  for (const k of placement.clusters) for (const slug of k.topics) modes[slug] = k.mode;
  if (skipFoundations && placement.foundations.eligible) for (const k of placement.clusters) if (k.section === 'foundations') for (const slug of k.topics) modes[slug] = 'test_out';
  return modes;
}

/** One word for an area: what most of its topics get. On a tie the more careful one (learn, then review) is shown. */
function areaModes(placement, modes) {
  return placement.areas.map((a) => {
    const mine = placement.clusters.filter((k) => k.section === a.key).flatMap((k) => k.topics).map((s) => modes[s]);
    const counts = Object.fromEntries(MODES.map((m) => [m, mine.filter((x) => x === m).length]));
    const most = Math.max(...Object.values(counts));
    const mode = ['full', 'quick_review', 'test_out'].find((m) => counts[m] === most);
    return { ...a, mode, counts };
  });
}

module.exports = { CLUSTERS, SECTIONS, MODES, decide, place, topicModes, areaModes };
