// Settings rules (A-11, spec 7.2 mastery, 7.7 review, 9 speed). Pure functions: no database, easy to test.
//
// Four levels, least to most specific: app -> company -> batch -> student. The most specific value wins.
// "company" is not a level a person belongs to: a batch or a student is given a target company (the `company` setting),
// and then that company's values sit between the app and the batch.

const LEVELS = ['app', 'company', 'batch', 'student'];
const STAGES = ['learning', 'steady', 'test', 'exam_ready'];
const COMPANIES = ['TCS', 'INFOSYS', 'WIPRO', 'ACCENTURE', 'COGNIZANT', 'CAPGEMINI'];
const PROGRAMME = ['app', 'batch'];      // rules of the programme: the app default, or a stricter/looser batch
const ALL = LEVELS;

// type: int | ratio (0.1 to 1, shown as a percentage) | number | enum | intArray | company
// "assumed" marks values the specification does not give; CCC should confirm them (Tasks.md D8).
const DEFS = [
  { key: 'mastery.practised.minAnswers', group: 'Practised', label: 'Questions needed', help: 'Practised needs at least this many practice questions.', type: 'int', min: 1, max: 200, def: 15, levels: PROGRAMME },
  { key: 'mastery.practised.accuracy', group: 'Practised', label: 'Accuracy needed', help: 'Share of those questions answered correctly, at any pace.', type: 'ratio', def: 0.7, levels: PROGRAMME },
  { key: 'mastery.practised.window', group: 'Practised', label: 'Look at the last', help: 'The accuracy is measured over this many recent questions.', type: 'int', min: 1, max: 500, def: 20, levels: PROGRAMME, assumed: true },

  { key: 'mastery.mastered.accuracy', group: 'Mastered', label: 'Accuracy needed', help: 'Accuracy at test pace or faster.', type: 'ratio', def: 0.8, levels: PROGRAMME },
  { key: 'mastery.mastered.minSessions', group: 'Mastered', label: 'Sessions needed', help: 'Good sessions at test pace.', type: 'int', min: 1, max: 10, def: 2, levels: PROGRAMME },
  { key: 'mastery.mastered.minDistinctDays', group: 'Mastered', label: 'On different days', help: 'The good sessions must fall on at least this many different days.', type: 'int', min: 1, max: 10, def: 2, levels: PROGRAMME },
  { key: 'mastery.mastered.minHardMedium', group: 'Mastered', label: 'Medium or hard questions', help: 'Across those sessions, at least this many medium or hard questions.', type: 'int', min: 0, max: 100, def: 5, levels: PROGRAMME },
  { key: 'mastery.mastered.minPace', group: 'Mastered', label: 'Slowest pace that counts', help: 'Sessions at this pace stage or faster count towards Mastered.', type: 'enum', options: STAGES, def: 'test', levels: PROGRAMME },
  { key: 'mastery.mastered.minQuestionsPerSession', group: 'Mastered', label: 'Questions in a session', help: 'A session shorter than this does not count.', type: 'int', min: 1, max: 100, def: 5, levels: PROGRAMME, assumed: true },

  { key: 'mastery.retained.reviewDays', group: 'Retained', label: 'Reviews to pass (days after mastery)', help: 'Retained means passing the spaced reviews on these days.', type: 'intArray', min: 1, max: 365, len: [1, 6], def: [7, 21], levels: PROGRAMME },
  { key: 'mastery.retained.accuracy', group: 'Retained', label: 'Accuracy to pass a review', type: 'ratio', def: 0.8, levels: PROGRAMME, assumed: true },
  { key: 'mastery.retained.minQuestions', group: 'Retained', label: 'Questions in a review', type: 'int', min: 1, max: 100, def: 5, levels: PROGRAMME, assumed: true },

  { key: 'review.gapsDays', group: 'Spaced review', label: 'Days between reviews', help: 'After learning a topic it comes back after these many days; correct answers stretch the gap.', type: 'intArray', min: 1, max: 365, len: [1, 8], def: [1, 3, 7, 14, 30], levels: PROGRAMME },
  { key: 'mistakes.repeatCount', group: 'Mistakes', label: 'Same mistake this many times', help: 'Making one mistake this often opens its remedial lesson and contrast questions.', type: 'int', min: 2, max: 10, def: 3, levels: PROGRAMME },
  { key: 'mistakes.windowDays', group: 'Mistakes', label: 'Within this many days', type: 'int', min: 1, max: 90, def: 14, levels: PROGRAMME },
  { key: 'mistakes.clearStreak', group: 'Mistakes', label: 'Right answers in a row to clear', help: 'On questions where that mistake is possible.', type: 'int', min: 1, max: 10, def: 3, levels: PROGRAMME },
  { key: 'placement.testOut.accuracy', group: 'Placement', label: 'Test out: right within target time', help: 'A topic group is skipped when this share of its baseline questions is right within the target time.', type: 'ratio', def: 0.8, levels: PROGRAMME, assumed: true },
  { key: 'placement.testOut.minQuestions', group: 'Placement', label: 'Test out: questions needed', help: 'A group asked fewer questions than this is never skipped.', type: 'int', min: 1, max: 10, def: 2, levels: PROGRAMME, assumed: true },
  { key: 'placement.quickReview.accuracy', group: 'Placement', label: 'Quick review: accuracy', help: 'Below test-out but at least this share right gets a quick review; below it, full learning.', type: 'ratio', def: 0.5, levels: PROGRAMME, assumed: true },
  { key: 'placement.foundationsSkip.accuracy', group: 'Placement', label: 'Offer to skip Foundations at', help: 'Share of the foundation questions right within the target time.', type: 'ratio', def: 0.8, levels: PROGRAMME, assumed: true },
  { key: 'plan.minutesPerTopic', group: 'Study plan', label: 'Minutes to learn a topic', help: 'Used to fit the plan to the batch\'s hours a week.', type: 'int', min: 5, max: 120, def: 15, levels: PROGRAMME, assumed: true },
  { key: 'plan.minutesQuickReview', group: 'Study plan', label: 'Minutes for a quick review', type: 'int', min: 1, max: 60, def: 6, levels: PROGRAMME, assumed: true },
  { key: 'plan.newLearningShare', group: 'Study plan', label: 'Share of study time for new topics', help: 'The rest is warm-up and review (about 25 of 50 minutes a day).', type: 'ratio', def: 0.5, levels: PROGRAMME, assumed: true },
  { key: 'speed.minAnswers', group: 'Speed report', label: 'Answers needed to flag a topic', type: 'int', min: 3, max: 30, def: 8, levels: PROGRAMME, assumed: true },
  { key: 'speed.accurateAt', group: 'Speed report', label: 'Accurate: at least', type: 'ratio', def: 0.8, levels: PROGRAMME, assumed: true },
  { key: 'speed.slowAbove', group: 'Speed report', label: 'Slow: more than (× target time)', help: 'Accurate but slower than this is flagged for speed drills.', type: 'number', min: 0.5, max: 5, def: 1, levels: PROGRAMME, assumed: true },
  { key: 'speed.carelessBelow', group: 'Speed report', label: 'Careless: accuracy below', type: 'ratio', def: 0.6, levels: PROGRAMME, assumed: true },
  { key: 'speed.fastBelow', group: 'Speed report', label: 'Fast: less than (× target time)', help: 'Careless and faster than this is flagged for checking habits.', type: 'number', min: 0.1, max: 2, def: 0.8, levels: PROGRAMME, assumed: true },
  { key: 'unlock.requiredLevel', group: 'Unlocking', label: 'A topic opens when its prerequisites reach', help: 'Practised by default. Choose Mastered for a strict programme.', type: 'enum', options: ['practised', 'mastered'], def: 'practised', levels: PROGRAMME },

  { key: 'pace.multipliers.learning', group: 'Pace stages', label: 'Learning (× target time)', help: 'The spec gives no figure for Learning; it has no timer in practice.', type: 'number', min: 0.1, max: 10, def: 2, levels: ALL, assumed: true },
  { key: 'pace.multipliers.steady', group: 'Pace stages', label: 'Steady (× target time)', type: 'number', min: 0.1, max: 10, def: 1.5, levels: ALL },
  { key: 'pace.multipliers.test', group: 'Pace stages', label: 'Test pace (× target time)', type: 'number', min: 0.1, max: 10, def: 1, levels: ALL },
  { key: 'pace.multipliers.exam_ready', group: 'Pace stages', label: 'Exam ready (× target time)', type: 'number', min: 0.1, max: 10, def: 0.8, levels: ALL },
  { key: 'pace.advance.accuracy', group: 'Pace stages', label: 'Move up at accuracy', help: 'A student moves to the next stage at this accuracy over the questions below.', type: 'ratio', def: 0.8, levels: ALL },
  { key: 'pace.advance.window', group: 'Pace stages', label: 'Over this many questions', type: 'int', min: 1, max: 200, def: 20, levels: ALL },

  { key: 'company', group: 'Target company', label: 'Target company', help: 'Uses that company\'s target times for this batch or student.', type: 'company', def: null, levels: ['batch', 'student'] },
];
const BY_KEY = new Map(DEFS.map((d) => [d.key, d]));

// Target seconds per question for one topic: target.<topic id>. The app level is the roadmap itself (edit it there).
const TARGET = /^target\.([a-z0-9]+(-[a-z0-9]+)*)$/;
const targetDef = (key) => ({ key, group: 'Target times', label: 'Seconds per question', type: 'int', min: 5, max: 900, def: null, levels: ['company', 'batch', 'student'] });
const defFor = (key) => BY_KEY.get(key) ?? (TARGET.test(key) ? targetDef(key) : null);

// Returns the value to store, or throws an Error whose message is meant for the administrator.
function checkValue(def, v, ctx = {}) {
  const companies = ctx.companies ?? COMPANIES;
  const bad = (m) => { throw new Error(`${def.label}: ${m}`); };
  switch (def.type) {
    case 'int': if (!Number.isInteger(v) || v < def.min || v > def.max) bad(`enter a whole number from ${def.min} to ${def.max}.`); return v;
    case 'number': if (typeof v !== 'number' || !Number.isFinite(v) || v < def.min || v > def.max) bad(`enter a number from ${def.min} to ${def.max}.`); return Math.round(v * 100) / 100;
    case 'ratio': if (typeof v !== 'number' || !(v >= 0.1 && v <= 1)) bad('enter a percentage from 10 to 100.'); return Math.round(v * 1000) / 1000;
    case 'enum': if (!def.options.includes(v)) bad(`choose one of ${def.options.join(', ')}.`); return v;
    case 'company': if (!companies.includes(v)) bad(`choose one of ${companies.join(', ')}.`); return v;
    case 'intArray': {
      if (!Array.isArray(v) || v.length < def.len[0] || v.length > def.len[1] || !v.every((n) => Number.isInteger(n) && n >= def.min && n <= def.max)) bad(`list ${def.len[0]} to ${def.len[1]} whole numbers from ${def.min} to ${def.max}.`);
      if (!v.every((n, i) => i === 0 || n > v[i - 1])) bad('write the days in increasing order, each larger than the one before.');
      return v;
    }
    default: throw new Error(`Unknown setting type for ${def.key}`);
  }
}

// layers: [{ level, values: { key: value } }], least specific first. Returns { key: { value, source } } for the keys asked.
function resolve(layers, keys) {
  const out = {};
  for (const key of keys) {
    const def = defFor(key);
    let hit = { value: def?.def ?? null, source: 'default' };
    for (const l of layers) if (Object.prototype.hasOwnProperty.call(l.values, key)) hit = { value: l.values[key], source: l.level };
    out[key] = hit;
  }
  return out;
}

// The company that applies to a batch or student: the student's own choice, else the batch's.
const companyOf = (batchValues = {}, studentValues = {}) => studentValues.company ?? batchValues.company ?? null;

// Rules that tie several settings together. `eff` is { key: value }. Returns a list of messages (empty = fine).
function invariants(eff) {
  const problems = [];
  const m = (s) => eff[`pace.multipliers.${s}`];
  const order = STAGES.filter((s) => typeof m(s) === 'number');
  for (let i = 1; i < order.length; i++) {
    if (m(order[i]) > m(order[i - 1])) problems.push(`Each pace stage must allow less time than the one before: ${order[i].replace('_', ' ')} (× ${m(order[i])}) is longer than ${order[i - 1].replace('_', ' ')} (× ${m(order[i - 1])}).`);
  }
  if (eff['mastery.practised.window'] < eff['mastery.practised.minAnswers']) problems.push('Practised looks at the last N questions, and N cannot be smaller than the questions needed.');
  if (eff['mastery.mastered.minDistinctDays'] > eff['mastery.mastered.minSessions']) problems.push('Mastered needs sessions on more different days than the number of sessions required, which is impossible.');
  return problems;
}

// { 'pace.multipliers.steady': 1.5 } -> { pace: { multipliers: { steady: 1.5 } } }. Leaves out company and target times.
function nest(flat) {
  const out = {};
  for (const [key, value] of Object.entries(flat)) {
    if (key === 'company' || key.startsWith('target.')) continue;
    const parts = key.split('.');
    let o = out;
    parts.slice(0, -1).forEach((p) => { o = o[p] ??= {}; });
    o[parts[parts.length - 1]] = value;
  }
  return out;
}

const generalKeys = () => DEFS.map((d) => d.key);
const defaults = () => Object.fromEntries(DEFS.map((d) => [d.key, d.def]));

module.exports = { LEVELS, STAGES, COMPANIES, DEFS, defFor, checkValue, resolve, companyOf, invariants, nest, generalKeys, defaults, TARGET };
