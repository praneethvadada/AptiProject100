const express = require('express');
const { migrateWithRetry } = require('./migrate');
const { ApiError, asyncHandler, makePool, requireUser, requireInternal, errorHandler } = require('./lib/common');

const SERVICE_NAME = process.env.SERVICE_NAME || 'content-service';
const PORT = Number(process.env.PORT || 4002);
const pool = makePool('content_db');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => res.json({ service: SERVICE_NAME, status: 'UP', uptime: process.uptime(), timestamp: new Date().toISOString() }));
app.get('/health/ready', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ service: SERVICE_NAME, status: 'UP', database: 'UP', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ service: SERVICE_NAME, status: 'DOWN', database: 'DOWN', error: err.message, timestamp: new Date().toISOString() });
  }
});

// ---- Topics ----
async function loadTopics() {
  const topics = (await pool.query(
    `SELECT t.slug, t.name, t.subject, t.week, t.position, t.target_seconds AS "targetSeconds", t.status,
            (SELECT count(*)::int FROM lesson_chunks c WHERE c.topic_slug = t.slug) AS "chunkCount"
     FROM topics t ORDER BY t.week, t.position`)).rows;
  const pre = (await pool.query('SELECT topic_slug, prereq_slug FROM topic_prereqs')).rows;
  const by = new Map(topics.map((t) => [t.slug, { ...t, prerequisites: [], unlocks: [] }]));
  for (const { topic_slug, prereq_slug } of pre) {
    by.get(topic_slug)?.prerequisites.push(prereq_slug);
    by.get(prereq_slug)?.unlocks.push(topic_slug);
  }
  return [...by.values()];
}

// Whole roadmap: used by the Constellation, and by other services via /internal/topics.
app.get('/topics', requireUser, asyncHandler(async (_req, res) => res.json({ topics: await loadTopics() })));
app.get('/internal/topics', requireInternal, asyncHandler(async (_req, res) => {
  const topics = await loadTopics();
  const titles = (await pool.query('SELECT topic_slug, array_agg(title ORDER BY position) AS titles FROM lesson_chunks GROUP BY topic_slug')).rows;
  const map = new Map(titles.map((r) => [r.topic_slug, r.titles]));
  res.json({ topics: topics.map((t) => ({ ...t, chunkTitles: map.get(t.slug) || [] })) });
}));
app.get('/internal/topics/:slug', requireInternal, asyncHandler(async (req, res) => {
  const t = (await loadTopics()).find((x) => x.slug === req.params.slug);
  if (!t) throw new ApiError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
  res.json({ topic: t });
}));

app.get('/topics/:slug', requireUser, asyncHandler(async (req, res) => {
  const all = await loadTopics();
  const t = all.find((x) => x.slug === req.params.slug);
  if (!t) throw new ApiError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
  const pick = (slugs) => slugs.map((s) => all.find((x) => x.slug === s)).filter(Boolean).map(({ slug, name }) => ({ slug, name }));
  res.json({ topic: { ...t, prerequisites: pick(t.prerequisites), unlocks: pick(t.unlocks) } });
}));

// Lesson: full chunks when ready, otherwise the outline ("What the lesson will cover").
app.get('/topics/:slug/lesson', requireUser, asyncHandler(async (req, res) => {
  const t = (await pool.query('SELECT slug, name, subject, week, status, outline FROM topics WHERE slug = $1', [req.params.slug])).rows[0];
  if (!t) throw new ApiError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
  if (t.status !== 'ready') return res.json({ ready: false, topic: { slug: t.slug, name: t.name, subject: t.subject, week: t.week }, outline: t.outline });
  const chunks = (await pool.query('SELECT position, key, title, blocks FROM lesson_chunks WHERE topic_slug = $1 ORDER BY position', [t.slug])).rows;
  res.json({ ready: true, topic: { slug: t.slug, name: t.name, subject: t.subject, week: t.week }, chunks });
}));

app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));
app.use(errorHandler);

async function start() {
  if (process.env.RUN_MIGRATIONS !== 'false') await migrateWithRetry();
  app.listen(PORT, () => console.log(`[${SERVICE_NAME}] listening on :${PORT}`));
}
start().catch((err) => { console.error(`[${SERVICE_NAME}] failed to start:`, err); process.exit(1); });
