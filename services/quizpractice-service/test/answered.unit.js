// When a late answer counts as given (R-16): node test/answered.unit.js
const { answeredWhen } = require('../src/lib/answered');
let fails = 0;
const check = (n, c) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const start = '2026-11-20T10:00:00Z', now = new Date('2026-11-22T10:00:00Z');
const at = (claimed) => answeredWhen(claimed, start, now).toISOString();
check('no claim means now', at(undefined) === now.toISOString());
check('a time during the session is kept', at('2026-11-21T08:30:00Z') === '2026-11-21T08:30:00.000Z');
check('a time before the session started becomes its start', at('2026-11-01T00:00:00Z') === '2026-11-20T10:00:00.000Z');
check('a time in the future becomes now', at('2027-01-01T00:00:00Z') === now.toISOString());
check('nonsense means now', at('yesterday') === now.toISOString());
if (fails) process.exit(1);
console.log('All passed');
