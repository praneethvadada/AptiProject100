// Results and analysis rules (R-19): node test/analysis.unit.js
const A = require('../src/lib/analysis');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x)}`); };

const item = (topicSlug, section, correct, seconds, answered = true, targetSeconds = 60) => ({ topicSlug, section, answered, correct: answered && correct, seconds, targetSeconds });
const items = [
  item('percentages', 0, true, 40), item('percentages', 0, false, 50), item('percentages', 0, false, 0, false),   // 1 of 3
  item('averages', 0, true, 90), item('averages', 0, true, 100),                                                  // all right, slow
  item('blood', 1, false, 20),                                                                                   // 0 of 1
  item('series', 1, true, 30), item('series', 1, true, 45),                                                       // fine
];
const r = A.analyse(items, [{ name: 'Quant' }, { name: 'Reasoning' }]);
check('accuracy is of the questions answered', r.total === 8 && r.answered === 7 && r.correct === 5 && r.accuracyPercent === 71, r);
check('speed: the typical time against the target, and right answers within it', r.medianSeconds === 45 && r.targetSeconds === 60 && r.withinTarget === 3 && r.slow === false, r);
check('sections keep their marks and gain accuracy and speed', r.sections.map((s) => `${s.name}:${s.accuracyPercent}:${s.medianSeconds}:${s.slow}`).join() === 'Quant:75:70:true,Reasoning:67:30:false', r.sections);
check('topics come weakest first', r.topics.map((t) => t.slug).join() === 'blood,percentages,averages,series', r.topics.map((t) => t.slug));
check('work on: the least right first, then the slow ones', r.workOn.map((w) => `${w.slug}:${w.why}`).join() === 'blood:accuracy,percentages:accuracy,averages:speed', r.workOn);
check('at most three', A.analyse(['a', 'b', 'c', 'd', 'e'].map((s) => item(s, 0, false, 5)), [{ name: 'x' }]).workOn.length === 3);
check('nothing to work on when all is right and quick', A.analyse([item('a', 0, true, 5)], [{ name: 'x' }]).workOn.length === 0);
const none = A.analyse([item('a', 0, false, 0, false)], [{ name: 'x' }]);
check('with nothing answered there is no accuracy or speed to show', none.accuracyPercent === null && none.medianSeconds === null && none.slow === false, none);

const M = 60_000, now = 1_000 * M;
const s = (over) => A.solutionsState({ type: 'company_mock', openings: [], running: false, lastTimedEnd: null, now, ...over });
check('while a window is open: not yet, and when', JSON.stringify(s({ openings: [{ closesAt: now + 30 * M }] })) === JSON.stringify({ open: false, opensAt: now + 40 * M, reason: 'window' }));
check('ten minutes after it closes, for answers still on their way', s({ openings: [{ closesAt: now - 9 * M }] }).reason === 'window' && s({ openings: [{ closesAt: now - 10 * M }] }).open === true);
check('every window counts, whichever batch it is for', s({ openings: [{ closesAt: now - 60 * M }, { closesAt: now + 5 * M }] }).open === false);
check('a window with no end keeps them shut', s({ openings: [{ closesAt: now - 60 * M }, { closesAt: null }] }).reason === 'no_closing_time');
check('someone still writing keeps them shut', s({ running: true }).reason === 'still_writing' && s({ openings: [{ closesAt: now - 60 * M }], running: true }).reason === 'still_writing');
check('the end of a timed part is waited for too', s({ lastTimedEnd: now - 3 * M }).opensAt === now + 7 * M && s({ lastTimedEnd: now - 11 * M }).open === true);
check('closed for everyone by withdrawing the openings, everyone having submitted: open', s({}).open === true);
check('a topic test never shows them', s({ type: 'topic' }).reason === 'topic_test' && s({ type: 'topic' }).open === false);

if (fails) process.exit(1);
console.log('All passed');
