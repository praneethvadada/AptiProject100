const { getRoadmap } = require('./config');
const { RANK, rank } = require('./mastery');
const pace = require('./pace');

const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date"; // streaks and "today" follow India time

// Topic list (roadmap) from content-service via the config client (cached, last good copy if it is down).
const getTopics = getRoadmap;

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

// ---- pace stage (R-04) ----
async function getPace(db, userId, slug) {
  const r = (await db.query('SELECT stage, stage_since FROM topic_pace WHERE user_id = $1 AND topic_slug = $2', [userId, slug])).rows[0];
  return { stage: r?.stage ?? pace.FIRST, since: r?.stage_since ?? null };
}

// Correctness of the answers given at the current stage since the student entered it, newest first.
async function answersAtStage(db, userId, slug, { stage, since }, limit) {
  const rows = (await db.query(
    'SELECT correct FROM answer_log WHERE user_id = $1 AND topic_slug = $2 AND pace = $3 AND ($4::timestamptz IS NULL OR created_at >= $4) ORDER BY id DESC LIMIT $5',
    [userId, slug, stage, since, limit])).rows;
  return rows.map((r) => r.correct);
}

module.exports = { TODAY, RANK, rank, getTopics, loadStates, computeStates, windowStats, touchStreak, addActivity, getPace, answersAtStage };
