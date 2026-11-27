// Speed drills (SP-05), no database:  node test/drills.unit.js
const D = require('../src/lib/drills');
const R = require('../src/seed/recognition');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 500)}`); };
// A seeded generator, so a failure can be repeated.
let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };

// Each answer worked out again from the question's own numbers, independently of the maker.
const again = {
  squares: (p) => p.a * p.a, cubes: (p) => p.a * p.a * p.a, tables: (p) => p.a * p.b, multiplication: (p) => p.a * p.b, division: (p) => p.a / p.b,
  percentages: (p) => (p.a / p.b) * 100, order: (p) => p.a - p.d + p.c * p.b, equations: (p) => p.x,
  place: (p) => { const s = String(p.number); return p.d * 10 ** (s.length - 1 - s.indexOf(String(p.d))); }, alphabet: (p) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(p.c) + 1,
};
const wrong = [];
for (const [skill, s] of Object.entries(D.SPRINTS)) for (let i = 0; i < 600; i++) {
  const it = s.make(rnd);
  if (!Number.isInteger(it.answer) || it.answer < 0 || Math.abs(again[skill](it.parts) - it.answer) > 1e-9) wrong.push([skill, it]);
  if (skill === 'equations' && it.parts.a * it.parts.x + it.parts.b !== Number(it.prompt.match(/= (\d+)/)[1])) wrong.push([skill, it]);
}
check(`${Object.keys(D.SPRINTS).length} sprint skills: every answer is a whole number and works out (6,000 questions)`, wrong.length === 0, wrong.slice(0, 3));

const bad = [];
for (const [method, s] of Object.entries(D.SHORTCUTS)) for (let i = 0; i < 600; i++) {
  const it = s.make(rnd), p = it.parts;
  const expect = method === 'square-ending-5' ? p.a * p.a : method === 'difference-of-squares' ? p.a * p.a - p.b * p.b : method === 'percent-swap' ? (p.a * p.b) / 100 : p.a * p.b;
  if (!Number.isInteger(it.answer) || it.answer !== expect || !it.method.replace(/,/g, '').includes(String(it.answer))) bad.push([method, it]);
}
check(`${Object.keys(D.SHORTCUTS).length} shortcut methods: right answers, and the method ends at the answer`, bad.length === 0, bad.slice(0, 3));

const sprint = D.generate(D.SPRINTS.squares.make, D.SPRINT_ITEMS, rnd);
check('a sprint has 90 questions, numbered, never the same one twice running', sprint.length === 90 && sprint.every((q, i) => q.n === i + 1 && q.prompt !== sprint[i - 1]?.prompt), sprint.length);
const missed = [{ prompt: '23²', answer: 529, key: '23²', parts: { a: 23 } }, { prompt: '27²', answer: 729, key: '27²', parts: { a: 27 } }];
const next = D.generate(D.SPRINTS.squares.make, 90, rnd, missed);
check('facts missed last time come first, then not again straight away', next[0].prompt === '23²' && next[1].prompt === '27²' && !next.slice(2, 20).some((q) => ['23²', '27²'].includes(q.prompt)), next.slice(0, 4));
const calc = D.calculationSet(rnd);
check('a calculation drill is 20 mixed foundation questions', calc.length === 20 && new Set(calc.map((q) => q.prompt)).size === 20, calc.map((q) => q.prompt));

const items = [1, 2, 3, 4, 5].map((n) => ({ n, prompt: `q${n}`, answer: n * 10 }));
const ans = (n, value, ms) => ({ n, value, ms });
let r = D.score(items, [ans(1, 10, 2000), ans(2, 99, 3000), ans(3, 30, 1000)], { limitMs: 60000, elapsedMs: 60000 });
check('marked: right, wrong with the answer, typical time', r.correct === 2 && r.answered === 3 && r.wrong[0].prompt === 'q2' && r.wrong[0].answer === 20 && r.medianSeconds === 2 && r.seconds === 6, r);
r = D.score(items, [ans(1, 10, 30000), ans(2, 20, 29000), ans(3, 30, 5000)], { limitMs: 60000, elapsedMs: 70000 });
check('answers after the 60 seconds do not count', r.answered === 2, r);
r = D.score(items, [ans(1, 10, 2000), ans(1, 10, 1000), ans(9, 90, 1000), ans(2, 20, 2000)]);
check('a question counts once, and only if it was asked', r.answered === 2 && r.correct === 2, r);
r = D.score(items, [ans(1, 10, 20000), ans(2, 20, 20000)], { elapsedMs: 21000 });
check('more time than has really passed cannot be claimed', r.answered === 1, r);
check('a better sprint has more right', D.beats({ correct: 26 }, { correct: 24 }, true) && !D.beats({ correct: 24, seconds: 1 }, { correct: 24, seconds: 60 }, true) && D.beats({ correct: 1 }, null, true) && !D.beats({ correct: 0 }, null, true));
check('a better fixed set has more right, or the same in less time', D.beats({ correct: 18, seconds: 90 }, { correct: 18, seconds: 100 }, false) && !D.beats({ correct: 17, seconds: 20 }, { correct: 18, seconds: 100 }, false));

const rec = R.recognitionSet(8, rnd);
check('recognition: 8 different questions, each with 4 topics and 4 first steps including the right ones', rec.length === 8 && new Set(rec.map((q) => q.question)).size === 8
  && rec.every((q) => q.topics.length === 4 && new Set(q.topics.map((t) => t.id)).size === 4 && q.topics.some((t) => t.id === q.topic) && q.steps.length === 4 && q.steps.includes(q.step)), rec[0]);
check('every recognition row names a known topic and three different wrong steps', R.ROWS.every(([t, , step, w]) => R.TOPICS[t] && new Set([step, ...w]).size === 4));
r = D.score([{ n: 1, kind: 'recognition', question: 'Q', topic: 'percentages', step: 's' }], [{ n: 1, topic: 'percentages', step: 'x', ms: 5 }]);
check('recognition needs both the topic and the step', r.correct === 0 && r.wrong[0].prompt === 'Q', r);
console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
