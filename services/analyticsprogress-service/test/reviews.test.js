// Spaced review (R-13, LP-08/09): the pure rules. Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/lib/reviews');
const { DEFAULT_SETTINGS: S } = require('../src/lib/config');

const gaps = [1, 3, 7, 14, 30];

test('the settings default to the spec gaps 1, 3, 7, 14, 30', () => assert.deepEqual(S.review.gapsDays, gaps));

test('dates move by whole days across months and years', () => {
  assert.equal(R.addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(R.addDays('2026-12-31', 30), '2027-01-30');
});

test('a newly mastered topic is reviewed after one day', () => assert.deepEqual(R.firstReview(gaps, '2026-11-26'), { step: 0, dueOn: '2026-11-27' }));

test('each passed review stretches the gap: 3, 7, 14, 30, then stays at 30', () => {
  let step = 0; const seen = [];
  for (let i = 0; i < 6; i++) { const n = R.afterReview(step, true, gaps, '2026-01-01'); step = n.step; seen.push(n.dueOn); }
  assert.deepEqual(seen, ['2026-01-04', '2026-01-08', '2026-01-15', '2026-01-31', '2026-01-31', '2026-01-31']);
});

test('a failed review goes back to the shortest gap', () => assert.deepEqual(R.afterReview(3, false, gaps, '2026-11-26'), { step: 0, dueOn: '2026-11-27' }));

test('a review needs enough questions, and 80% to pass', () => {
  const rules = S.mastery.retained;   // at least 5 questions, 80%
  assert.equal(R.judge({ n: 4, correct: 4 }, rules, 12), null, 'too few to judge');
  assert.deepEqual(R.judge({ n: 5, correct: 4 }, rules, 12), { passed: true });
  assert.deepEqual(R.judge({ n: 5, correct: 3 }, rules, 12), { passed: false });
});

test('a topic with fewer questions can still be reviewed with all of them', () => {
  assert.deepEqual(R.judge({ n: 3, correct: 3 }, S.mastery.retained, 3), { passed: true });
  assert.equal(R.judge({ n: 2, correct: 2 }, S.mastery.retained, 3), null);
  assert.equal(R.judge({ n: 0, correct: 0 }, S.mastery.retained, 0), null);
});

test('a review is due on its day and after', () => {
  assert.equal(R.isDue({ dueOn: '2026-11-26' }, '2026-11-26'), true);
  assert.equal(R.isDue({ dueOn: '2026-11-27' }, '2026-11-26'), false);
  assert.equal(R.isDue(undefined, '2026-11-26'), false);
});

test('mixed review draws from a track once three of its topics are mastered (LP-09)', () => {
  const topics = [['a', 'Q'], ['b', 'Q'], ['c', 'Q'], ['d', 'L'], ['e', 'L']].map(([slug, trackCode]) => ({ slug, trackCode }));
  const status = { a: 'mastered', b: 'retained', c: 'practised', d: 'mastered', e: 'mastered' };
  assert.deepEqual(R.mixTopics(topics, (s) => status[s]), []);
  assert.deepEqual(R.mixTopics(topics, (s) => ({ ...status, c: 'mastered' }[s])), ['a', 'b', 'c']);
});
