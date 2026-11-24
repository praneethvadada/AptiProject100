// Internal endpoints behind the nebriqo web app's lessons (/v1/content/*). Called only by the gateway.
const router = require('express').Router();
const { makePool } = require('./lib/common');
const pool = makePool('analyticsprogress_db');
const INTERNAL_KEY = process.env.INTERNAL_KEY || 'dev-internal-key';

router.use('/internal/v1', (req, res, next) => (req.headers['x-internal-key'] === INTERNAL_KEY ? next() : res.status(403).json({ error: 'forbidden', message: 'Internal endpoint' })));
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const fail = (res, status, error, message, details) => res.status(status).json({ error, message, ...(details ? { details } : {}) });

// The free plan's week runs Monday to Sunday, India time.
function weekWindow(now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 3600e3);
  const dow = (ist.getUTCDay() + 6) % 7;
  const start = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - dow) - 5.5 * 3600e3);
  return { start, next: new Date(start.getTime() + 7 * 86400e3) };
}
const dayName = (d) => d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
const limitError = (res, topicName, started, next) => fail(res, 403, 'weekly_topic_limit',
  `You have started ${started} new topics this week. The free plan opens two new topics a week. ${topicName} opens on ${dayName(next)}. Topics you have already started stay open.`,
  { topicName, started, opensOn: next.toISOString() });

async function startedThisWeek(db, userId) {
  return (await db.query('SELECT count(*)::int AS n FROM v1_topic_starts WHERE user_id = $1 AND started_at >= $2', [userId, weekWindow().start])).rows[0].n;
}

// All lesson progress for the topics list.
router.get('/internal/v1/state/:userId', h(async (req, res) => {
  const { userId } = req.params;
  const [p, s] = await Promise.all([
    pool.query('SELECT topic_id AS "topicId", last_chunk_order AS "lastChunkOrder", (completed_at IS NOT NULL) AS completed FROM v1_lesson_progress WHERE user_id = $1', [userId]),
    pool.query('SELECT topic_id AS "topicId" FROM v1_topic_starts WHERE user_id = $1', [userId]),
  ]);
  res.json({ progress: p.rows, started: s.rows.map((r) => r.topicId), startedThisWeek: await startedThisWeek(pool, userId), weekResetsOn: weekWindow().next.toISOString() });
}));

// One lesson's state: progress, started?, watching?, bookmarks.
router.get('/internal/v1/state/:userId/:topicId', h(async (req, res) => {
  const { userId, topicId } = req.params;
  const [p, s, w, b] = await Promise.all([
    pool.query('SELECT last_chunk_order, completed_at FROM v1_lesson_progress WHERE user_id = $1 AND topic_id = $2', [userId, topicId]),
    pool.query('SELECT 1 FROM v1_topic_starts WHERE user_id = $1 AND topic_id = $2', [userId, topicId]),
    pool.query('SELECT 1 FROM v1_notify WHERE user_id = $1 AND topic_id = $2', [userId, topicId]),
    pool.query('SELECT part_order AS "partOrder", note FROM v1_bookmarks WHERE user_id = $1 AND topic_id = $2 ORDER BY part_order', [userId, topicId]),
  ]);
  res.json({
    progress: { lastChunkOrder: p.rows[0]?.last_chunk_order ?? 0, completed: !!p.rows[0]?.completed_at },
    started: s.rowCount > 0, watching: w.rowCount > 0, bookmarks: b.rows, startedThisWeek: await startedThisWeek(pool, userId), weekResetsOn: weekWindow().next.toISOString(),
  });
}));

// Opening a lesson on the free plan: refused when this week's allowance is used and the topic was not started before.
router.get('/internal/v1/limit/:userId/:topicId', h(async (req, res) => {
  const { userId, topicId } = req.params;
  const limit = req.query.limit === undefined || req.query.limit === 'null' ? null : Number(req.query.limit);
  if (limit === null) return res.json({ ok: true });
  const started = (await pool.query('SELECT 1 FROM v1_topic_starts WHERE user_id = $1 AND topic_id = $2', [userId, topicId])).rowCount > 0;
  if (started) return res.json({ ok: true });
  const n = await startedThisWeek(pool, userId);
  if (n >= limit) return limitError(res, String(req.query.topicName || 'This topic'), n, weekWindow().next);
  res.json({ ok: true });
}));

// Save the place in a lesson. A topic counts against the free allowance only once the learner moves past its first part.
router.post('/internal/v1/progress/:userId/:topicId', h(async (req, res) => {
  const { userId, topicId } = req.params;
  const { chunkOrder, completed, limit, topicName } = req.body;
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    if (chunkOrder >= 1 || completed) {
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [userId]);
      const exists = (await c.query('SELECT 1 FROM v1_topic_starts WHERE user_id = $1 AND topic_id = $2', [userId, topicId])).rowCount > 0;
      if (!exists) {
        if (limit !== null && limit !== undefined) {
          const n = await startedThisWeek(c, userId);
          if (n >= limit) { await c.query('ROLLBACK'); return limitError(res, topicName || 'This topic', n, weekWindow().next); }
        }
        await c.query('INSERT INTO v1_topic_starts (user_id, topic_id) VALUES ($1, $2)', [userId, topicId]);
      }
    }
    // Progress only moves forward, so re-reading an earlier part never loses your place.
    const r = await c.query(
      `INSERT INTO v1_lesson_progress (user_id, topic_id, last_chunk_order, completed_at) VALUES ($1, $2, $3, CASE WHEN $4 THEN now() END)
       ON CONFLICT (user_id, topic_id) DO UPDATE SET last_chunk_order = GREATEST(v1_lesson_progress.last_chunk_order, $3),
         completed_at = COALESCE(v1_lesson_progress.completed_at, CASE WHEN $4 THEN now() END)
       RETURNING last_chunk_order, completed_at`, [userId, topicId, chunkOrder, !!completed]);
    await c.query('COMMIT');
    res.json({ lastChunkOrder: r.rows[0].last_chunk_order, completed: !!r.rows[0].completed_at });
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
}));

// ---- bookmarks ----
router.get('/internal/v1/bookmarks/:userId', h(async (req, res) => {
  res.json((await pool.query('SELECT topic_id AS "topicId", part_order AS "partOrder", note, updated_at AS "updatedAt" FROM v1_bookmarks WHERE user_id = $1 ORDER BY updated_at DESC', [req.params.userId])).rows);
}));
router.put('/internal/v1/bookmarks/:userId/:topicId/:order', h(async (req, res) => {
  const { userId, topicId, order } = req.params;
  const r = await pool.query(
    `INSERT INTO v1_bookmarks (user_id, topic_id, part_order, note) VALUES ($1,$2,$3,$4)
     ON CONFLICT (user_id, topic_id, part_order) DO UPDATE SET note = $4, updated_at = now() RETURNING part_order AS "partOrder", note`,
    [userId, topicId, Number(order), req.body.note || null]);
  res.json(r.rows[0]);
}));
router.delete('/internal/v1/bookmarks/:userId/:topicId/:order', h(async (req, res) => {
  await pool.query('DELETE FROM v1_bookmarks WHERE user_id = $1 AND topic_id = $2 AND part_order = $3', [req.params.userId, req.params.topicId, Number(req.params.order)]);
  res.json({ removed: true });
}));

// ---- "Tell me when it is ready" ----
router.post('/internal/v1/notify/:userId/:topicId', h(async (req, res) => {
  await pool.query('INSERT INTO v1_notify (user_id, topic_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.params.userId, req.params.topicId]);
  res.json({ notifyRequested: true });
}));
router.delete('/internal/v1/notify/:userId/:topicId', h(async (req, res) => {
  await pool.query('DELETE FROM v1_notify WHERE user_id = $1 AND topic_id = $2', [req.params.userId, req.params.topicId]);
  res.json({ notifyRequested: false });
}));

module.exports = router;
