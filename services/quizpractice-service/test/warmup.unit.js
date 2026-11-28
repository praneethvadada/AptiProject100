// Choosing warm-up questions (FD-02), no database:  node test/warmup.unit.js
const { pickWarmup } = require('../src/lib/warmup');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x)}`); };
const ids = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i}`);
const pools = new Map([['weak', ids('w', 30)], ['strong', ids('s', 30)], ['tiny', ['t0']]]);
const skills = [{ slug: 'strong', weight: 1 }, { slug: 'weak', weight: 5 }, { slug: 'tiny', weight: 3 }, { slug: 'none', weight: 9 }];
const count = (list, s) => list.filter((q) => q.topicSlug === s).length;
const tally = { weak: 0, strong: 0 };
for (let i = 0; i < 300; i++) { const p = pickWarmup(skills, pools, 11); tally.weak += count(p, 'weak'); tally.strong += count(p, 'strong'); }
const one = pickWarmup(skills, pools, 11);
check('the number asked for, none twice', one.length === 11 && new Set(one.map((q) => q.id)).size === 11, one);
check('every skill with questions gets at least one', ['weak', 'strong', 'tiny'].every((s) => count(one, s) >= 1) && count(one, 'tiny') === 1, one);
check('weak skills get most of them', tally.weak > tally.strong * 2, tally);
check('questions not answered today come first', pickWarmup([{ slug: 'weak', weight: 1 }], pools, 3).map((q) => q.id).join() === 'w0,w1,w2');
check('a small bank gives what it has', pickWarmup(skills, new Map([['tiny', ['t0']]]), 11).length === 1);
check('nothing to choose from', pickWarmup(skills, new Map(), 11).length === 0);
console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
