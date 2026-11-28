// SP-06 speed report rules (spec 9.4).
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/lib/speed');
const { DEFAULT_SETTINGS } = require('../src/lib/config');
const rules = DEFAULT_SETTINGS.speed;
const answers = (n, right, seconds) => Array.from({ length: n }, (_, i) => ({ correct: i < right, seconds }));

test('median time against the target', () => {
  const r = S.topicSpeed([{ correct: true, seconds: 10 }, { correct: true, seconds: 90 }, { correct: false, seconds: 30 }], 60, rules);
  assert.equal(r.medianSeconds, 30);
  assert.equal(r.ratio, 0.5);
  assert.equal(r.accuracyPercent, 67);
});
test('accurate but slow, as on the wireframe: 1.4 times the target', () => {
  const r = S.topicSpeed(answers(10, 9, 63), 45, rules);
  assert.deepEqual([r.flag, r.ratio], ['accurate_slow', 1.4]);
});
test('fast but careless: well under the target with many wrong', () => {
  assert.equal(S.topicSpeed(answers(10, 4, 20), 40, rules).flag, 'fast_careless');
});
test('neither: on time and right, slow and wrong, or fast and right', () => {
  assert.equal(S.topicSpeed(answers(10, 9, 40), 45, rules).flag, null);
  assert.equal(S.topicSpeed(answers(10, 4, 90), 45, rules).flag, null);
  assert.equal(S.topicSpeed(answers(10, 10, 10), 45, rules).flag, null);
});
test('too few answers are never flagged', () => {
  const r = S.topicSpeed(answers(7, 7, 100), 45, rules);
  assert.deepEqual([r.flag, r.enough], [null, false]);
});
test('a topic without a target shows its time only', () => {
  const r = S.topicSpeed(answers(20, 20, 100), null, rules);
  assert.deepEqual([r.flag, r.ratio, r.medianSeconds], [null, null, 100]);
  assert.equal(S.topicSpeed([], 45, rules), null);
});
test('flagged topics come first', () => {
  const list = [{ flag: null, ratio: 3, accuracyPercent: 50 }, { flag: 'fast_careless', ratio: 0.4, accuracyPercent: 40 }, { flag: 'accurate_slow', ratio: 1.4, accuracyPercent: 90 }].sort(S.order);
  assert.deepEqual(list.map((x) => x.flag), ['accurate_slow', 'fast_careless', null]);
});
