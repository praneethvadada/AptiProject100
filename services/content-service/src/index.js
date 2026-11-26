const express = require('express');
const { migrateWithRetry } = require('./migrate');
const { ApiError, asyncHandler, makePool, requireUser, requireInternal, errorHandler } = require('./lib/common');
const { authoredLessons, asBlocks } = require('./lib/lessons');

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

app.use(require('./routes/roadmap')(pool)); // roadmap: tracks, phases, topics, prerequisites (admin edits)
app.use(require('./routes/patterns')(pool)); // company-style patterns (admin edits)
app.use(require('./routes/lessons')(pool)); // lessons published from the content studio
app.use(require('./routes/settings')(pool)); // settings: mastery, review, pace, target times at four levels (admin edits)

// ---- Topics ----
async function loadTopics() {
  const topics = (await pool.query(
    `SELECT t.slug, t.code, t.track_code AS "trackCode", t.name, t.subject, t.week, t.position, coalesce(t.target_seconds, 45) AS "targetSeconds", (t.target_seconds IS NULL) AS drill, t.status,
            (SELECT count(*)::int FROM lesson_chunks c WHERE c.topic_slug = t.slug) AS "chunkCount"
     FROM topics t ORDER BY t.week, t.position`)).rows;
  const pre = (await pool.query('SELECT topic_slug, prereq_slug FROM topic_prereqs')).rows;
  const lessons = await authoredLessons(pool);
  const by = new Map(topics.map((t) => [t.slug, { ...t, ...(lessons.has(t.slug) ? { status: 'ready', chunkCount: lessons.get(t.slug).length } : {}), prerequisites: [], unlocks: [] }]));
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
  for (const [slug, parts] of await authoredLessons(pool)) map.set(slug, parts.map((p) => p.title));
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
  const parts = (await authoredLessons(pool, t.slug)).get(t.slug);
  if (parts) return res.json({ ready: true, topic: { slug: t.slug, name: t.name, subject: t.subject, week: t.week }, chunks: parts.map((p) => ({ position: p.order + 1, key: p.id, title: p.title, blocks: asBlocks(p) })) });
  if (t.status !== 'ready') return res.json({ ready: false, topic: { slug: t.slug, name: t.name, subject: t.subject, week: t.week }, outline: t.outline });
  const chunks = (await pool.query('SELECT position, key, title, blocks FROM lesson_chunks WHERE topic_slug = $1 ORDER BY position', [t.slug])).rows;
  res.json({ ready: true, topic: { slug: t.slug, name: t.name, subject: t.subject, week: t.week }, chunks });
}));


// ---- Shape used by the nebriqo web app (/v1/content/*, served by the gateway) ----
// Each lesson chunk becomes one "part" with a kind, a plain-text body and, where needed, one blank to fill.
function toPart(slug, chunk, i) {
  const body = [];
  let kind = 'concept', blank = null;
  for (const b of chunk.blocks) {
    if (b.type === 'p') body.push(b.text);
    else if (b.type === 'callout') body.push(b.lines.map((l) => l.replace(/\*\*/g, '')).join('\n'));
    else if (b.type === 'formula') { body.push(b.items.map((x) => `- ${x}`).join('\n')); if (kind === 'concept') kind = 'formula'; }
    else if (b.type === 'worked') {
      kind = 'example';
      body.push([b.prompt, ...b.steps].join('\n'));
      blank = { prompt: `${b.blank.before} ___ ${b.blank.after}`.replace(/\s+/g, ' ').trim(), answer: b.blank.answer, after: `${b.blank.before} ${b.blank.answer} ${b.blank.after}`.replace(/\s+/g, ' ').trim(), why: b.why || null };
    } else if (b.type === 'quickcheck') {
      kind = 'check';
      body.push(b.question);
      body.push(b.options.map((o, n) => `- ${'ABCD'[n]}) ${o}`).join('\n'));
      const letter = 'ABCD'[b.options.indexOf(b.answer)];
      blank = { prompt: 'Type the answer or its letter', answer: `${b.answer}|${letter}`, after: null, why: null };
    }
  }
  return { id: `${slug}-${i}`, order: i, kind, title: chunk.title, body: body.join('\n\n'), formula: null, blank };
}

app.get('/internal/v1/topics', requireInternal, asyncHandler(async (_req, res) => {
  const topics = await loadTopics();
  res.json(topics.map((t) => ({ id: t.slug, name: t.name, track: t.subject, week: t.week, lessonStatus: t.status === 'ready' ? 'published' : 'in_preparation', chunksTotal: t.chunkCount })));
}));

app.get('/internal/v1/topics/:id', requireInternal, asyncHandler(async (req, res) => {
  const t = (await pool.query('SELECT slug, name, subject, week, status, outline FROM topics WHERE slug = $1', [req.params.id])).rows[0];
  if (!t) return res.status(404).json({ error: 'not_found', message: 'We could not find that topic. It may have moved.' });
  const parts = (await authoredLessons(pool, t.slug)).get(t.slug);
  if (parts) return res.json({ topicId: t.slug, topicName: t.name, track: t.subject, week: t.week, status: 'published', version: 1, expectedNote: null, outline: [], chunks: parts });
  const chunks = t.status === 'ready' ? (await pool.query('SELECT position, title, blocks FROM lesson_chunks WHERE topic_slug = $1 ORDER BY position', [t.slug])).rows : [];
  res.json({
    topicId: t.slug, topicName: t.name, track: t.subject, week: t.week, status: t.status === 'ready' ? 'published' : 'in_preparation', version: 1,
    expectedNote: null, outline: t.status === 'ready' ? [] : t.outline, chunks: chunks.map((c, i) => toPart(t.slug, c, i)),
  });
}));

app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));
app.use(errorHandler);

async function start() {
  if (process.env.RUN_MIGRATIONS !== 'false') await migrateWithRetry();
  app.listen(PORT, () => console.log(`[${SERVICE_NAME}] listening on :${PORT}`));
}
start().catch((err) => { console.error(`[${SERVICE_NAME}] failed to start:`, err); process.exit(1); });
