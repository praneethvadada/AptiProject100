// R-03: the mastery rules from the spec as pure functions. Every number comes from `settings` (see config.js).
//   Practised: accuracy >= 70% over at least 15 questions.
//   Mastered:  accuracy >= 80% at test pace or faster, in two sessions on different days, with at least 5 medium/hard answers.
//   Retained:  pass a review on day 7 and on day 21 after mastering.
const { STAGES, stageIndex } = require('./config');

const RANK = { not_started: 0, learning: 1, practised: 2, mastered: 3, retained: 4 };
const rank = (s) => RANK[s] ?? 0;

// recent: { n, correct } over the last `practised.window` answers.
function isPractised(recent, s) {
  const r = s.mastery.practised;
  return recent.n >= r.minAnswers && recent.correct / recent.n >= r.accuracy;
}

// sessions: one row per practice session at test pace or faster: { day, n, correct, hardMedium } (day = IST date string).
function masteredEvidence(sessions, s) {
  const r = s.mastery.mastered;
  const good = sessions.filter((x) => x.n >= r.minQuestionsPerSession && x.correct / x.n >= r.accuracy);
  const days = new Set(good.map((x) => String(x.day))).size;
  const hardMedium = good.reduce((n, x) => n + x.hardMedium, 0);
  return { sessions: good.length, days, hardMedium, ok: good.length >= r.minSessions && days >= r.minDistinctDays && hardMedium >= r.minHardMedium };
}

// Pace stages that count as "test pace" for mastery.
const stagesFrom = (minPace) => STAGES.slice(stageIndex(minPace)).map((x) => x.key);

// Status after a practice session. Never goes down here (a failed review dropping a level belongs to spaced review, R-13).
function nextStatus({ prev, recent, sessions }, s) {
  let status = prev === 'not_started' ? 'learning' : prev;
  if (rank(status) < RANK.practised && isPractised(recent, s)) status = 'practised';
  if (rank(status) < RANK.mastered && isPractised(recent, s) && masteredEvidence(sessions, s).ok) status = 'mastered';
  return status;
}

// Retention reviews for a mastered topic. `passed` = review days already passed, `daysSince` = days since mastering,
// `session` = this session's { n, correct }. A review counts when it is due and the session is good enough.
// Reviews pass in order: day 21 cannot pass before day 7.
function nextRetention({ passed, daysSince, session }, s) {
  const r = s.mastery.retained;
  const days = [...r.reviewDays].sort((a, b) => a - b);
  const due = days.find((d) => !passed.includes(d));
  if (due === undefined) return { passDay: null, retained: true };
  const ok = daysSince >= due && session.n >= r.minQuestions && session.correct / session.n >= r.accuracy;
  return { passDay: ok ? due : null, retained: ok && days.every((d) => d === due || passed.includes(d)) };
}

const pc = (x) => Math.round(x * 100);
// The web apps show `requirement` after "Practised" locks, so it keeps its "Practised: ..." form.
const requirementText = (s) => `Practised: ${pc(s.mastery.practised.accuracy)}% over ${s.mastery.practised.minAnswers} or more questions`;
function masteredText(s) {
  const m = s.mastery.mastered;
  return `Mastered: ${pc(m.accuracy)}% at ${STAGES[stageIndex(m.minPace)].label} or faster in ${m.minSessions} sessions on different days, including ${m.minHardMedium} or more medium or hard questions`;
}

module.exports = { RANK, rank, isPractised, masteredEvidence, stagesFrom, nextStatus, nextRetention, requirementText, masteredText };
