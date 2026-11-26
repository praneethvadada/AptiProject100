// Baseline blueprint, sample questions and engine rules, no database:  node test/engine.unit.js
const B = require('../src/lib/blueprint');
const E = require('../src/lib/engine');
const { questions, SLUGS } = require('../src/seed/baseline-questions');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 600)}`); };

// ---- the design (spec 8.1) ----
const s = B.summary();
check('55 questions in 58 minutes, as the specification sets out', s.questions === 55 && s.minutes === 58, s);
check('by section: 15, 15, 10, 10, 5 questions in 12, 18, 12, 8, 8 minutes', s.sections.map((x) => `${x.questions}/${x.minutes}`).join(' ') === '15/12 15/18 10/12 10/8 5/8', s.sections);
check('the two parts add up: 26 questions in 26 minutes, then 29 in 32', s.parts.map((p) => `${p.questions}/${p.minutes}`).join(' ') === '26/26 29/32', s.parts);
check('each section gets its blueprint number across the two parts', Object.entries(B.SECTIONS).every(([k, v]) => B.STAGES.reduce((n, st) => n + B.countIn(st, k), 0) === v.count));

// ---- the sample questions ----
const bank = questions().map((q) => ({ ...q, id: q.ref, section: B.sectionOf(q.topicCode), source: 'sample' }));
check('no two samples share a reference', new Set(bank.map((q) => q.ref)).size === bank.length);
const bad = bank.filter((q) => !q.topicSlug || !q.section || q.options.length !== 4 || new Set(q.options.map((o) => o.text)).size !== 4 || !q.options.some((o) => o.key === q.correctKey) || !q.solution);
check('every sample has a topic, four different options, one right answer and a solution', bad.length === 0, bad.map((q) => q.ref));
const wrong = bank.filter((q) => q.check && String(q.check()).replace(/,/g, '') !== q.options.find((o) => o.key === q.correctKey).text.replace(/,/g, ''));
check(`recomputed answers agree (${bank.filter((q) => q.check).length} numeric questions)`, wrong.length === 0, wrong.map((q) => [q.ref, String(q.check()), q.options.find((o) => o.key === q.correctKey).text]));
const spread = ['A', 'B', 'C', 'D'].map((k) => bank.filter((q) => q.correctKey === k).length);
check('right answers are spread over A to D', Math.min(...spread) > bank.length / 6, spread);
check('every sample topic is a roadmap topic with an id', Object.values(SLUGS).every((v) => /^[a-z0-9-]+$/.test(v)));
check('the samples can fill a whole test either way', E.bankGaps(bank).length === 0, E.bankGaps(bank));

// ---- choosing questions ----
const byId = new Map(bank.map((q) => [q.id, q]));
const one = E.pickStage(1, bank);
check('part 1: 26 different questions, all medium, the passage questions together and in order', one.ids.length === 26 && new Set(one.ids).size === 26 && one.ids.every((i) => byId.get(i).level === 2)
  && one.ids.indexOf('B-V10b') === one.ids.indexOf('B-V10a') + 1, one);
const two = E.pickStage(2, bank, { strong: ['quant'], used: one.ids });
check('part 2: 29 new questions; hard ones only in the section done well', two.ids.length === 29 && two.ids.every((i) => !one.ids.includes(i))
  && two.ids.every((i) => { const q = byId.get(i); return q.level === (q.section === 'quant' ? 3 : 2); }), two.ids.map((i) => [i, byId.get(i).level]));
check('part 2 ends with the data set, five questions in order', two.ids.slice(-5).join() === 'B-D1a,B-D1b,B-D1c,B-D1d,B-D1e', two.ids.slice(-5));
const authored = { ...byId.get('B-F2a'), id: 'authored-1', source: 'authored', level: 2 };
check('an authored question is used before a sample', E.pickStage(1, [...bank, authored]).ids.includes('authored-1') && !E.pickStage(1, [...bank, authored]).ids.includes('B-F2a'));
check('a missing topic is filled from the same section', E.pickStage(1, bank.filter((q) => q.id !== 'B-Q1a')).ids.length === 26);
check('a bank with no data set says what is missing', E.bankGaps(bank.filter((q) => q.section !== 'di')).some((m) => m.section === 'di'));
const stageOneQs = one.ids.map((i) => byId.get(i));
const right = new Set(stageOneQs.filter((q) => q.section === 'quant' || (q.section === 'verbal' && q.id < 'B-V3')).map((q) => q.id));
check('doing well means 70% or more right in that section', E.strongSections(stageOneQs, right).join() === 'quant', E.strongSections(stageOneQs, right));

// ---- saving answers ----
const part = { deadlineAt: 1_000_000, submittedHow: null };
check('in time: kept', E.judgeSave(part, { at: 999_000 }, 999_000) === 'ok');
check('a few seconds late in transit: kept', E.judgeSave(part, { at: 1_002_000 }, 1_002_500) === 'ok');
check('answered in time, sent two minutes later (connection lost): kept', E.judgeSave(part, { at: 990_000 }, 1_120_000) === 'ok' && E.judgeSave({ ...part, submittedHow: 'time' }, { at: 990_000 }, 1_120_000) === 'ok');
check('answered after the time ended: refused', E.judgeSave(part, { at: 1_020_000 }, 1_030_000) === 'time_up');
check('sent more than ten minutes late: refused', E.judgeSave(part, { at: 990_000 }, 1_000_000 + 11 * 60_000) === 'time_up');
check('late after the next part began: refused', E.judgeSave({ ...part, submittedHow: 'time' }, { at: 990_000 }, 1_060_000, true) === 'time_up');
check('after the student submitted: refused', E.judgeSave({ ...part, submittedHow: 'student' }, { at: 900_000 }, 900_500) === 'submitted');
check('one device at a time, until the first has gone quiet', E.deviceMayWrite({ deviceId: 'a', deviceSeenAt: 100_000 }, 'a', 110_000) && !E.deviceMayWrite({ deviceId: 'a', deviceSeenAt: 100_000 }, 'b', 110_000)
  && E.deviceMayWrite({ deviceId: 'a', deviceSeenAt: 100_000 }, 'b', 200_000) && E.deviceMayWrite({ deviceId: null }, 'b', 1));

// ---- scoring (BT-04) ----
const qs = [
  { id: '1', stage: 1, section: 'quant', topicCode: 'Q1', topicSlug: 'q1', level: 2, correctKey: 'A' },
  { id: '2', stage: 1, section: 'quant', topicCode: 'Q2', topicSlug: 'q2', level: 2, correctKey: 'B' },
  { id: '3', stage: 1, section: 'foundations', topicCode: 'F1', topicSlug: 'f1', level: 2, correctKey: 'C' },
  { id: '4', stage: 2, section: 'foundations', topicCode: 'F2', topicSlug: 'f2', level: 2, correctKey: 'D' },
];
const ans = new Map([['1', { optionKey: 'A', seconds: 40 }], ['2', { optionKey: 'B', seconds: 90 }], ['3', { optionKey: 'A', seconds: 20 }]]);
const r = E.score(qs, ans, { q1: 45, q2: 45 }, [{ stage: 1, startedAt: 0, submittedAt: 600_000, secondsAllowed: 1560, submittedHow: 'student' }, { stage: 2, startedAt: 700_000, submittedAt: 9_000_000, secondsAllowed: 1920, submittedHow: 'time' }]);
const quant = r.sections.find((x) => x.key === 'quant'), found = r.sections.find((x) => x.key === 'foundations');
check('score counts every question asked, answered or not', r.score.correct === 2 && r.score.total === 4 && r.score.answered === 3 && r.score.percent === 50, r.score);
check('speed: right answers within the topic target, and the typical time', quant.percent === 100 && quant.withinTarget === 1 && quant.withinTargetPercent === 50 && quant.medianSeconds === 65 && quant.slow === true, quant);
check('a drill without its own time is measured against the section average (48 s)', found.targetSeconds === 48 && found.slow === false, found);
check('time used never counts beyond a part’s limit', r.minutes === 42 && r.allowedMinutes === 58 && r.timedOutParts.join() === '2', r);

console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
