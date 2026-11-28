// R-15 progress page rules (RP-01).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../src/lib/dashboard');

const topics = [...Array.from({ length: 10 }, (_, i) => ({ slug: `f${i}`, trackCode: 'F' })), { slug: 'q1', trackCode: 'Q' }, { slug: 'q2', trackCode: 'Q' }, { slug: 'l1', trackCode: 'L' }, { slug: 'n1', trackCode: 'N' }];
const status = (m) => (s) => m[s] ?? 'not_started';

test('mastery by area, with non-verbal counted in logical', () => {
  const st = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`f${i}`, i ? 'mastered' : 'retained']));
  const a = Object.fromEntries(D.areas(topics, status({ ...st, q1: 'practised', q2: 'learning', n1: 'mastered' }), []).map((x) => [x.key, x]));
  assert.deepEqual([a.foundations.mastered, a.foundations.total, a.foundations.percent], [9, 10, 90]);
  assert.deepEqual([a.quant.mastered, a.quant.practised, a.quant.learning, a.quant.percent], [0, 1, 1, 0]);
  assert.deepEqual([a.logical.mastered, a.logical.total, a.logical.percent], [1, 2, 50]);
  assert.equal(a.verbal.total, 0);
});
test('the speed word for an area: slow first, then careless, then on target', () => {
  const s = (flag, extra = {}) => ({ flag, ratio: 1.4, accuracyPercent: 48, enough: true, targetSeconds: 45, ...extra });
  assert.deepEqual(D.areaSpeed([s(null), s('fast_careless'), s('accurate_slow')]), { state: 'slow', ratio: 1.4 });
  assert.deepEqual(D.areaSpeed([s(null), s('fast_careless')]), { state: 'careless', accuracyPercent: 48 });
  assert.deepEqual(D.areaSpeed([s(null)]), { state: 'on_target' });
  assert.deepEqual(D.areaSpeed([s(null, { enough: false })]), { state: 'too_early' });
  assert.deepEqual(D.areaSpeed([]), { state: 'not_started' });
});
test('trends wait for five days of answers', () => {
  const days = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23'];
  assert.equal(D.activity(days, '2026-11-26').early, true);
  assert.equal(D.activity([...days, '2026-11-26'], '2026-11-26').early, false);
  assert.equal(D.activity([], '2026-11-26').early, true);
});
test('days active out of the days since the plan started', () => {
  const r = D.activity(['2026-11-06', '2026-11-10', '2026-11-10', '2026-11-26'], '2026-11-26', '2026-11-06');
  assert.deepEqual([r.active, r.of], [3, 21]);
  assert.deepEqual([D.activity(['2026-11-25'], '2026-11-26').of], [2]);
  assert.equal(D.activity(['2026-11-20'], '2026-11-26', '2026-11-23').of, 7);        // answered before the plan began: counted from then
});
test('a week with no practice is noticed, but not before there was any', () => {
  assert.equal(D.activity(['2026-11-18'], '2026-11-26').quietWeek, true);
  assert.equal(D.activity(['2026-11-19'], '2026-11-26').quietWeek, false);
  assert.equal(D.activity([], '2026-11-26').quietWeek, false);
});
test('plan completion counts only the weeks reached', () => {
  const weeks = [{ week: 1, topics: [{ status: 'mastered' }, { status: 'practised' }] }, { week: 2, topics: [{ status: 'learning' }, { status: 'not_started' }] }, { week: 3, topics: [{ status: 'not_started' }] }];
  assert.deepEqual(D.planCompletion(weeks, 2), { percent: 50, done: 2, due: 4 });
  assert.equal(D.planCompletion([{ week: 1, topics: [] }], 1), null);
});

test('learning gain is the share of the possible gain from the baseline to the final test', () => {
  assert.deepStrictEqual(D.learningGain(52, 65), { baseline: 52, final: 65, change: 13, share: 27 });
  assert.deepStrictEqual(D.learningGain(60, 50), { baseline: 60, final: 50, change: -10, share: -25 });
  assert.deepStrictEqual(D.learningGain(100, 90), { baseline: 100, final: 90, change: -10, share: null });
  assert.strictEqual(D.learningGain(0, 0).share, 0);
  assert.strictEqual(D.learningGain(52, undefined), null);
  assert.strictEqual(D.learningGain(undefined, 65), null);
});
