// R-22 rules of a live session:  npm run test:unit
const assert = require('assert');
const L = require('../src/lib/live');
let n = 0;
const test = (name, fn) => { fn(); n++; console.log(`ok  ${name}`); };
const NOW = Date.parse('2026-12-07T04:00:00Z');
const at = (s) => new Date(NOW + s * 1000);
const s = (more) => ({ status: 'open', stage: 'voting', current_no: 2, closes_at: null, trainer_seen_at: at(0), ...more });

test('codes are always six digits', () => {
  assert.strictEqual(L.newCode(() => 7), '000007');
  for (let i = 0; i < 200; i++) assert.match(L.newCode(), /^\d{6}$/);
});
test('a timer that has run out closes voting by itself', () => {
  assert.strictEqual(L.stageNow(s(), NOW), 'voting');
  assert.strictEqual(L.stageNow(s({ closes_at: at(5) }), NOW), 'voting');
  assert.strictEqual(L.stageNow(s({ closes_at: at(0) }), NOW), 'closed');
  assert.strictEqual(L.stageNow(s({ stage: 'revealed' }), NOW), 'revealed');
  assert.strictEqual(L.stageNow(s({ status: 'ended' }), NOW), 'ended');
});
test('votes: only for the question on screen, while voting, with two seconds of grace', () => {
  assert.strictEqual(L.voteRefusal(s(), 2, NOW), null);
  assert.strictEqual(L.voteRefusal(s(), 1, NOW), 'VOTING_CLOSED');
  for (const stage of ['lobby', 'closed', 'revealed']) assert.strictEqual(L.voteRefusal(s({ stage }), 2, NOW), 'VOTING_CLOSED');
  assert.strictEqual(L.voteRefusal(s({ closes_at: at(-2) }), 2, NOW), null);
  assert.strictEqual(L.voteRefusal(s({ closes_at: at(-3) }), 2, NOW), 'VOTING_CLOSED');
  assert.strictEqual(L.voteRefusal(s({ status: 'ended' }), 2, NOW), 'SESSION_ENDED');
});
test('where each question stands', () => {
  const q = (no, more = {}) => ({ no, shown_at: null, revealed_at: null, ...more });
  assert.strictEqual(L.questionState(q(1), s(), NOW), 'waiting');
  assert.strictEqual(L.questionState(q(1, { shown_at: at(-60) }), s(), NOW), 'closed');
  assert.strictEqual(L.questionState(q(1, { shown_at: at(-60), revealed_at: at(-30) }), s(), NOW), 'revealed');
  assert.strictEqual(L.questionState(q(2, { shown_at: at(-5) }), s(), NOW), 'voting');
  assert.strictEqual(L.questionState(q(2, { shown_at: at(-5) }), s({ status: 'ended' }), NOW), 'closed');
});
test('the chart counts each option as a share of those who answered', () => {
  const options = [{ key: 'A' }, { key: 'B' }, { key: 'C' }];
  assert.deepStrictEqual(L.chart(options, ['A', 'B', 'B']), { answered: 3, options: [{ key: 'A', count: 1, percent: 33 }, { key: 'B', count: 2, percent: 67 }, { key: 'C', count: 0, percent: 0 }] });
  assert.deepStrictEqual(L.chart(options, []).options.map((o) => o.percent), [0, 0, 0]);
});
test('joining late: what is already over, and what is running', () => {
  const qs = [{ no: 1, shown_at: at(-300), revealed_at: at(-200) }, { no: 2, shown_at: at(-100), revealed_at: null }, { no: 3, shown_at: null, revealed_at: null }];
  assert.deepStrictEqual(L.lateness(qs, s(), NOW), { missed: 1, during: 2 });
  assert.deepStrictEqual(L.lateness(qs, s({ stage: 'closed' }), NOW), { missed: 2, during: null });
  assert.deepStrictEqual(L.lateness([qs[2]], s({ stage: 'lobby', current_no: null }), NOW), { missed: 0, during: null });
});
test('the trainer counts as away only after a minute and a half', () => {
  assert.strictEqual(L.trainerAway(s({ trainer_seen_at: at(-80) }), NOW), false);
  assert.strictEqual(L.trainerAway(s({ trainer_seen_at: at(-91) }), NOW), true);
  assert.strictEqual(L.trainerAway(s({ trainer_seen_at: at(-500), status: 'ended' }), NOW), false);
});
test('students are never sent the mistake notes', () => assert.deepStrictEqual(L.plain([{ key: 'A', text: 'x', mistake: 'PCT-01', why: 'y' }]), [{ key: 'A', text: 'x' }]));
console.log(`\n${n} checks passed`);
