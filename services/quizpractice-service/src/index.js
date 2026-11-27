const express = require('express');
const { migrateWithRetry } = require('./migrate');
const { asyncHandler, makePool, requireUser, requireInternal, errorHandler } = require('./lib/common');

const SERVICE_NAME = process.env.SERVICE_NAME || 'quizpractice-service';
const PORT = Number(process.env.PORT || 4004);
const pool = makePool('quizpractice_db');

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

app.use(require('./publish')(pool)); // approved content from the content studio
app.use(require('./bank')(pool));    // questions a trainer may put to a live class

// ---- How many practice questions each topic has (shown on Practice and on "in preparation" topics) ----
const summary = async () => (await pool.query(
  `SELECT topic_slug AS "topicSlug", count(*)::int AS "questionCount", count(*) FILTER (WHERE level = 1)::int AS easy,
          count(*) FILTER (WHERE level = 2)::int AS medium, count(*) FILTER (WHERE level = 3)::int AS hard
   FROM questions WHERE active GROUP BY topic_slug`)).rows;
app.get('/practice/summary', requireUser, asyncHandler(async (_req, res) => res.json({ topics: await summary() })));
app.get('/internal/practice/summary', requireInternal, asyncHandler(async (_req, res) => res.json({ topics: await summary() })));

app.use(require('./sessions')(pool)); // practice sessions: topic, mixed review, my mistakes, contrast sets
app.use(require('./review')(pool));   // what is due, the mistake book and remedial lessons
app.use(require('./drills')(pool));   // speed drills

app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));
app.use(errorHandler);

async function start() {
  if (process.env.RUN_MIGRATIONS !== 'false') await migrateWithRetry();
  app.listen(PORT, () => console.log(`[${SERVICE_NAME}] listening on :${PORT}`));
}
start().catch((err) => { console.error(`[${SERVICE_NAME}] failed to start:`, err); process.exit(1); });
