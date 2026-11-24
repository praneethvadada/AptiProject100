const { callInternal } = require('./common');

const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date"; // streaks and "today" follow India time

// Status ladder and the rules to climb it (placeholders until the real mastery model is agreed).
const RANK = { not_started: 0, learning: 1, practised: 2, mastered: 3, retained: 4 };
const RULES = {
  practised: { minAnswers: 15, accuracy: 0.7, window: 20 },
  mastered: { minAnswers: 25, accuracy: 0.85, window: 25 },
};
const rank = (s) => RANK[s] ?? 0;

// Topic list from content-service, cached for 30 s.
let cache = { at: 0, topics: [] };
async function getTopics() {
  if (Date.now() - cache.at > 30_000) {
    const { topics } = await callInternal(CONTENT_URL, '/internal/topics');
    cache = { at: Date.now(), topics };
  }
  return cache.topics;
}

async function loadStates(db, userId) {
  const rows = (await db.query('SELECT * FROM topic_progress WHERE user_id = $1', [userId])).rows;
  return new Map(rows.map((r) => [r.topic_slug, r]));
}

// status + locked flag for every topic. A topic is locked until its prerequisites are Practised or better.
function computeStates(topics, progress) {
  const status = (slug) => progress.get(slug)?.status ?? 'not_started';
  return new Map(topics.map((t) => {
    const st = status(t.slug);
    const open = t.prerequisites.every((p) => rank(status(p)) >= RANK.practised);
    return [t.slug, { status: st, locked: st === 'not_started' && !open, p: progress.get(t.slug) }];
  }));
}

// Statuses reachable from the answers: accuracy over a recent window.
async function windowStats(db, userId, slug, size) {
  const rows = (await db.query('SELECT correct FROM answer_log WHERE user_id = $1 AND topic_slug = $2 ORDER BY id DESC LIMIT $3', [userId, slug, size])).rows;
  const n = rows.length;
  return { n, correct: rows.filter((r) => r.correct).length, accuracy: n ? rows.filter((r) => r.correct).length / n : 0 };
}

async function touchStreak(db, userId) {
  await db.query(
    `INSERT INTO streaks (user_id, current, longest, last_day) VALUES ($1, 1, 1, ${TODAY})
     ON CONFLICT (user_id) DO UPDATE SET
       current  = CASE WHEN streaks.last_day = ${TODAY} THEN streaks.current
                       WHEN streaks.last_day = ${TODAY} - 1 THEN streaks.current + 1 ELSE 1 END,
       longest  = GREATEST(streaks.longest, CASE WHEN streaks.last_day = ${TODAY} THEN streaks.current
                       WHEN streaks.last_day = ${TODAY} - 1 THEN streaks.current + 1 ELSE 1 END),
       last_day = ${TODAY}`, [userId]);
}

async function addActivity(db, userId, kind, slug, delta) {
  await db.query(
    `INSERT INTO activity (user_id, day, kind, topic_slug, n) VALUES ($1, ${TODAY}, $2, $3, $4)
     ON CONFLICT (user_id, day, kind, topic_slug) DO UPDATE SET n = activity.n + $4`, [userId, kind, slug, delta]);
}

const requirementText = () => `Practised: ${Math.round(RULES.practised.accuracy * 100)}% over ${RULES.practised.minAnswers} or more questions`;

module.exports = { TODAY, RANK, RULES, rank, getTopics, loadStates, computeStates, windowStats, touchStreak, addActivity, requirementText };
