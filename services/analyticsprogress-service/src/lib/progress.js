const { getRoadmap, getSettings } = require('./config');
const { batchOfStudent } = require('./scope');
const { RANK, rank } = require('./mastery');
const pace = require('./pace');

const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date"; // streaks and "today" follow India time

// Topic list (roadmap) from content-service via the config client (cached, last good copy if it is down).
const getTopics = getRoadmap;

async function loadStates(db, userId) {
  const rows = (await db.query('SELECT * FROM topic_progress WHERE user_id = $1', [userId])).rows;
  return new Map(rows.map((r) => [r.topic_slug, r]));
}

// status + lock for every topic (LP-02). A topic that has not been started is locked until all its prerequisites have reached the
// required level (Practised by default; the settings can raise it to Mastered for a strict programme), unless a trainer opened it early.
// A topic the student has already started never locks again, and neither does one that was passed or tested out.
//   ctx: { requiredLevel: 'practised' | 'mastered', grants: Map(topicSlug -> { id, reason, scope, openedAt }) }
function computeStates(topics, progress, ctx = {}) {
  const need = RANK[ctx.requiredLevel] ?? RANK.practised;
  const grants = ctx.grants ?? new Map();
  const status = (slug) => progress.get(slug)?.status ?? 'not_started';
  return new Map(topics.map((t) => {
    const st = status(t.slug);
    const missing = t.prerequisites.filter((p) => rank(status(p)) < need);
    const grant = grants.get(t.slug) ?? null;
    const notOpen = st === 'not_started' && missing.length > 0;
    return [t.slug, { status: st, locked: notOpen && !grant, needs: missing, openedEarly: notOpen && grant ? grant : null, p: progress.get(t.slug) }];
  }));
}

// A person's states with their settings and early opens applied. Pass cfg / progress when the caller already has them.
async function statesFor(db, userId, topics, { cfg, progress } = {}) {
  cfg ??= await getSettings(userId);
  progress ??= await loadStates(db, userId);
  return computeStates(topics, await withReading(db, userId, progress), { requiredLevel: cfg.unlock?.requiredLevel, grants: await loadGrants(db, userId) });
}

// A lesson opened in the student app counts as Learning (spec 7.2: "has started the reading"), so it can be practised and never locks again.
async function withReading(db, userId, progress) {
  const rows = (await db.query('SELECT topic_id FROM v1_topic_starts WHERE user_id = $1', [userId])).rows;
  const out = new Map(progress);
  for (const { topic_id: slug } of rows) {
    const p = out.get(slug);
    if (!p || p.status === 'not_started') out.set(slug, { ...p, status: 'learning' });
  }
  return out;
}

// The live early opens that apply to a student: their own, and their batch's (their own wins).
async function loadGrants(db, userId) {
  const batchId = await batchOfStudent(userId);
  const rows = (await db.query(
    `SELECT id, topic_slug AS "topicSlug", scope, reason, opened_at AS "openedAt" FROM topic_openings
     WHERE revoked_at IS NULL AND ((scope = 'student' AND scope_id = $1) OR ($2::text IS NOT NULL AND scope = 'batch' AND scope_id = $2))
     ORDER BY (scope = 'student') DESC, id DESC`, [userId, batchId])).rows;
  const out = new Map();
  for (const r of rows) if (!out.has(r.topicSlug)) out.set(r.topicSlug, r);
  return out;
}

// What a student is told about a topic that is locked or was opened early: what it needs, and how far along each is.
function lockView(topics, states, slug, requiredLevel = 'practised') {
  const s = states.get(slug);
  if (!s || (!s.locked && !s.openedEarly)) return null;
  const by = new Map(topics.map((t) => [t.slug, t]));
  return {
    requiredLevel,
    needs: s.needs.map((p) => ({ slug: p, name: by.get(p)?.name ?? p, code: by.get(p)?.code ?? null, status: states.get(p)?.status ?? 'not_started' })),
    openedEarly: s.openedEarly ? { reason: s.openedEarly.reason, by: s.openedEarly.scope === 'batch' ? 'your batch' : 'you', openedAt: s.openedEarly.openedAt } : null,
  };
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

module.exports = { TODAY, RANK, rank, getTopics, loadStates, computeStates, statesFor, loadGrants, lockView, windowStats, touchStreak, addActivity, getPace, answersAtStage };
