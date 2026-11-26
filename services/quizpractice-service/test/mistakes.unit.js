// Mistake book and remedial rules (PC-06, MC-04), no database:  node test/mistakes.unit.js
const M = require('../src/lib/mistakes');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x)}`); };
const gaps = [1, 3, 7, 14, 30], today = '2026-11-26';

let e = M.bookAfter(null, false, gaps, today);
check('a wrong answer puts the question in the book, due tomorrow', e.timesWrong === 1 && e.step === 0 && e.dueOn === '2026-11-27' && !e.cleared, e);
check('a right answer to a question not in the book changes nothing', M.bookAfter(null, true, gaps, today) === null);
check('right before it is due changes nothing: spacing is the point', M.bookAfter(e, true, gaps, today) === null);
let step = M.bookAfter(e, true, gaps, '2026-11-27');
check('right on the due day moves to the next gap (3 days)', step.step === 1 && step.dueOn === '2026-11-30' && !step.cleared, step);
check('right after it was due counts too, from the day answered', M.bookAfter(e, true, gaps, '2026-12-05').dueOn === '2026-12-08');
let cur = e, day = '2026-11-27', n = 0;
while (!cur.cleared && n++ < 10) { cur = M.bookAfter(cur, true, gaps, day); day = cur.dueOn; }
check('after passing every gap (1, 3, 7, 14, 30) it leaves the book', cur.cleared && n === 5, { cur, n });
check('wrong again later: back to the start, counted', (() => { const w = M.bookAfter(step, false, gaps, '2026-12-01'); return w.step === 0 && w.timesWrong === 2 && w.dueOn === '2026-12-02'; })());
check('wrong again after leaving the book: it comes back', M.bookAfter({ ...cur, cleared: true }, false, gaps, today).cleared === false);

check('three of the same mistake open a remedial lesson, two do not', M.shouldOpen(3, 3) && !M.shouldOpen(2, 3));
check('right answers where the mistake is possible build the streak', M.remedialAfter({ streak: 1 }, { correct: true, possible: true }, 3).streak === 2);
check('the third right answer in a row clears it', M.remedialAfter({ streak: 2 }, { correct: true, possible: true }, 3).cleared === true);
check('any wrong answer there starts the streak again', M.remedialAfter({ streak: 2 }, { correct: false, possible: true }, 3).streak === 0);
check('answers where the mistake cannot happen do not count', M.remedialAfter({ streak: 2 }, { correct: true, possible: false }, 3) === null);
console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
