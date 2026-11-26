// Checks the sample Foundations questions, without a database:  node test/seed.unit.js
const { MISTAKES, QUESTIONS } = require('../src/seed/foundation-questions');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x).slice(0, 300)}`); };
const num = (s) => Number(String(s).replace(/,/g, ''));

const topics = Object.entries(QUESTIONS);
check('three topics: F1, F2, F3', topics.map(([s]) => s).join() === 'number-sense-and-place-value,squares-cubes,fast-multiplication-and-division', topics.map(([s]) => s));
for (const [slug, list] of topics) {
  check(`${slug}: 15 questions, five at each level`, list.length === 15 && [1, 2, 3].every((l) => list.filter((q) => q.level === l).length === 5), list.length);
  // The arithmetic behind each correct answer is recomputed here. `check` strings are written by us in the seed file, never from users.
  const wrongAnswers = list.filter((q) => num(q.correct) !== Function(`"use strict"; return (${q.check});`)());
  check(`${slug}: every correct answer matches its arithmetic`, wrongAnswers.length === 0, wrongAnswers.map((q) => [q.stem, q.correct, q.check]));
  const dupes = list.filter((q) => new Set([q.correct, ...q.wrong.map((w) => w.text)]).size !== 4);
  check(`${slug}: four different options on every question`, dupes.length === 0, dupes.map((q) => q.stem));
  const alsoRight = list.filter((q) => q.wrong.some((w) => num(w.text) === num(q.correct)));
  check(`${slug}: no wrong option equals the correct value`, alsoRight.length === 0, alsoRight.map((q) => q.stem));
  const bad = list.flatMap((q) => q.wrong.filter((w) => w.code && (!MISTAKES[w.code] || !w.why)).map((w) => [q.stem, w.code]));
  check(`${slug}: every named mistake exists and says why`, bad.length === 0, bad);
  check(`${slug}: every question has a hint, a solution and a shortcut`, list.every((q) => q.hint && q.solution && q.shortcut), list.filter((q) => !(q.hint && q.solution && q.shortcut)).map((q) => q.stem));
  check(`${slug}: no repeated question`, new Set(list.map((q) => q.stem)).size === list.length);
}
console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
