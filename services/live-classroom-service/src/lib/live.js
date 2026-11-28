// R-22 rules of a live session (LC-01, LC-02). Pure functions.
const crypto = require('crypto');

const CAPACITY = Number(process.env.LIVE_CAPACITY) || 150;   // phones in one session (spec 13.2, LC-07)
const MAX_QUESTIONS = 30;
const MAX_OPEN = 5;                                          // open sessions one trainer may have at once
const GRACE_MS = 2000;                                       // a vote sent as the timer ends still counts
const TRAINER_AWAY_MS = 90_000;                              // background tabs may be heard from only once a minute
const EXPIRE_MS = 6 * 3600_000;                              // a session nobody ended
const REMEMBER_MS = 24 * 3600_000;                           // how long a code still says "this class has ended"

const ms = (d) => (d ? new Date(d).getTime() : null);
const newCode = (random = crypto.randomInt) => String(random(0, 1_000_000)).padStart(6, '0');

/** The stage as it is now: a timer that has run out closes voting without anyone having to say so. */
function stageNow(s, now) {
  if (s.status === 'ended') return 'ended';
  return s.stage === 'voting' && s.closes_at && now >= ms(s.closes_at) ? 'closed' : s.stage;
}

/** Why a vote for question `no` cannot be taken now, or null if it can. */
function voteRefusal(s, no, now) {
  if (s.status === 'ended') return 'SESSION_ENDED';
  if (s.current_no !== no || s.stage !== 'voting') return 'VOTING_CLOSED';
  return s.closes_at && now > ms(s.closes_at) + GRACE_MS ? 'VOTING_CLOSED' : null;
}

/** Where one question of the session stands: waiting, voting, closed or revealed. */
function questionState(q, s, now) {
  if (s.status === 'open' && s.current_no === q.no && s.stage !== 'lobby') return stageNow(s, now);
  return q.revealed_at ? 'revealed' : q.shown_at ? 'closed' : 'waiting';
}

/** The result chart: how many chose each option, as a share of those who answered. */
function chart(options, keys) {
  const answered = keys.length;
  return { answered, options: options.map((o) => { const count = keys.filter((k) => k === o.key).length; return { key: o.key, count, percent: answered ? Math.round((count / answered) * 100) : 0 }; }) };
}

/** For someone joining now: how many questions are already over, and the one running (wireframe L18-S4). */
function lateness(questions, s, now) {
  const missed = questions.filter((q) => ['closed', 'revealed'].includes(questionState(q, s, now))).length;
  return { missed, during: stageNow(s, now) === 'voting' ? s.current_no : null };
}

const trainerAway = (s, now) => s.status === 'open' && now - ms(s.trainer_seen_at) > TRAINER_AWAY_MS;
/** Options as students may see them: no mistake notes, which would give the answer away. */
const plain = (options) => options.map((o) => ({ key: o.key, text: o.text }));
const timeIST = (d) => new Date(d).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });

module.exports = { CAPACITY, MAX_QUESTIONS, MAX_OPEN, GRACE_MS, TRAINER_AWAY_MS, EXPIRE_MS, REMEMBER_MS, ms, newCode, stageNow, voteRefusal, questionState, chart, lateness, trainerAway, plain, timeIST };
