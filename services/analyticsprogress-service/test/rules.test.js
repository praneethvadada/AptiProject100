// Tests for the mastery and pace rules (R-03, R-04) and the config client's fallback (R-02). Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SETTINGS: S, SettingsPatch, merge } = require('../src/lib/config');
const M = require('../src/lib/mastery');
const PACE = require('../src/lib/pace');

const rec = (n, correct) => ({ n, correct });
const session = (day, n, correct, hardMedium = 0) => ({ day, n, correct, hardMedium });

test('Practised needs 70% over at least 15 questions', () => {
  assert.equal(M.isPractised(rec(14, 14), S), false, 'fewer than 15 questions');
  assert.equal(M.isPractised(rec(15, 10), S), false, '67% is below 70%');
  assert.equal(M.isPractised(rec(15, 11), S), true, '73%');
  assert.equal(M.isPractised(rec(20, 14), S), true, 'exactly 70%');
});

test('Mastered needs two good sessions on different days with five medium/hard answers', () => {
  const day1 = session('2026-11-01', 10, 9, 3), day2 = session('2026-11-02', 10, 8, 2);
  assert.equal(M.masteredEvidence([day1, day2], S).ok, true);
  assert.equal(M.masteredEvidence([day1], S).ok, false, 'one session');
  assert.equal(M.masteredEvidence([day1, session('2026-11-01', 10, 9, 3)], S).ok, false, 'two sessions the same day');
  assert.equal(M.masteredEvidence([day1, session('2026-11-02', 10, 8, 1)], S).ok, false, 'only four medium/hard answers');
  assert.equal(M.masteredEvidence([day1, session('2026-11-02', 10, 7, 5)], S).ok, false, '70% in the second session is below 80%');
  assert.equal(M.masteredEvidence([day1, session('2026-11-02', 3, 3, 3)], S).ok, false, 'a 3-question session does not count');
});

test('status never goes down and Mastered needs Practised accuracy too', () => {
  const sessions = [session('2026-11-01', 10, 9, 3), session('2026-11-02', 10, 9, 3)];
  assert.equal(M.nextStatus({ prev: 'not_started', recent: rec(5, 5), sessions: [] }, S), 'learning');
  assert.equal(M.nextStatus({ prev: 'learning', recent: rec(20, 15), sessions: [] }, S), 'practised');
  assert.equal(M.nextStatus({ prev: 'practised', recent: rec(20, 18), sessions }, S), 'mastered');
  assert.equal(M.nextStatus({ prev: 'practised', recent: rec(20, 18), sessions: [sessions[0]] }, S), 'practised');
  assert.equal(M.nextStatus({ prev: 'mastered', recent: rec(20, 5), sessions: [] }, S), 'mastered', 'a bad day does not demote');
  assert.equal(M.nextStatus({ prev: 'retained', recent: rec(20, 5), sessions: [] }, S), 'retained');
});

test('Retained needs a good review on day 7 and on day 21, in that order', () => {
  const good = { n: 10, correct: 9 };
  assert.deepEqual(M.nextRetention({ passed: [], daysSince: 3, session: good }, S), { passDay: null, retained: false }, 'too early');
  assert.deepEqual(M.nextRetention({ passed: [], daysSince: 7, session: good }, S), { passDay: 7, retained: false });
  assert.deepEqual(M.nextRetention({ passed: [], daysSince: 7, session: { n: 10, correct: 6 } }, S), { passDay: null, retained: false }, 'a weak review does not count');
  assert.deepEqual(M.nextRetention({ passed: [], daysSince: 30, session: good }, S), { passDay: 7, retained: false }, 'day 21 cannot pass before day 7');
  assert.deepEqual(M.nextRetention({ passed: [7], daysSince: 14, session: good }, S), { passDay: null, retained: false });
  assert.deepEqual(M.nextRetention({ passed: [7], daysSince: 21, session: good }, S), { passDay: 21, retained: true });
});

test('every threshold comes from the settings, not from the code', () => {
  const strict = merge(S, { mastery: { practised: { minAnswers: 30, accuracy: 0.9 }, mastered: { minSessions: 3, minDistinctDays: 3 } }, pace: { advance: { window: 10 } } });
  assert.equal(M.isPractised(rec(20, 19), strict), false, 'needs 30 questions now');
  assert.equal(M.isPractised(rec(30, 27), strict), true);
  assert.equal(M.masteredEvidence([session('a', 10, 9, 5), session('b', 10, 9, 5)], strict).ok, false, 'needs three sessions');
  assert.match(M.requirementText(strict), /90% over 30/);
  assert.equal(PACE.nextStage({ stage: 'steady', answers: Array(10).fill(true) }, strict).advance, true, 'window is 10 now');
});

test('pace multipliers and limits', () => {
  assert.deepEqual(['steady', 'test', 'exam_ready'].map((k) => PACE.limitSeconds(60, k, S)), [90, 60, 48]);
  assert.equal(PACE.phrase('steady'), 'Steady pace');
  assert.equal(PACE.phrase('test'), 'Test pace');
});

test('a student moves up at 80% over 20 questions at the current stage', () => {
  const ans = (n, correct) => [...Array(correct).fill(true), ...Array(n - correct).fill(false)];
  assert.equal(PACE.nextStage({ stage: 'steady', answers: ans(19, 19) }, S).advance, false, 'only 19 answers');
  assert.equal(PACE.nextStage({ stage: 'steady', answers: ans(20, 15) }, S).advance, false, '75%');
  const up = PACE.nextStage({ stage: 'steady', answers: ans(20, 16) }, S);
  assert.deepEqual([up.advance, up.to], [true, 'test']);
  assert.equal(PACE.nextStage({ stage: 'learning', answers: ans(20, 20) }, S).to, 'steady');
  assert.equal(PACE.nextStage({ stage: 'exam_ready', answers: ans(20, 20) }, S).advance, false, 'no stage above Exam ready');
  assert.equal(PACE.nextStage({ stage: 'steady', answers: [...ans(20, 10), ...ans(20, 20)] }, S).advance, false, 'only the latest 20 count');
});

test('settings from content-service are checked and merged over the defaults', () => {
  assert.equal(SettingsPatch.safeParse({ mastery: { practised: { accuracy: 7 } } }).success, false, 'accuracy above 1 is refused');
  assert.equal(SettingsPatch.safeParse({ pace: { multipliers: { steady: -1 } } }).success, false);
  const m = merge(S, SettingsPatch.parse({ pace: { multipliers: { steady: 1.4 } } }));
  assert.equal(m.pace.multipliers.steady, 1.4);
  assert.equal(m.pace.multipliers.test, 1, 'the rest keep their defaults');
  assert.equal(S.pace.multipliers.steady, 1.5, 'defaults are not changed');
});

test('config client falls back to the defaults when content-service is unreachable', async () => {
  process.env.CONTENT_URL = 'http://127.0.0.1:1';
  delete require.cache[require.resolve('../src/lib/config')];
  const cfg = require('../src/lib/config');
  assert.deepEqual(await cfg.getSettings('u1'), cfg.DEFAULT_SETTINGS);
  assert.deepEqual(await cfg.getCompanyPatterns(), cfg.DEFAULT_COMPANY_PATTERNS);
  await assert.rejects(cfg.getRoadmap(), 'no roadmap and no copy: the caller must fail, not show an empty map');
});
