const express = require('express');
const { migrateWithRetry } = require('./migrate');
const { ApiError, makePool, requireUser, errorHandler } = require('./lib/common');
const { syncMistakes } = require('./lib/upstream');

const SERVICE_NAME = process.env.SERVICE_NAME || 'author-editing-service';
const PORT = Number(process.env.PORT || 4003);
const pool = makePool('author_editing_db'); // each service owns its own database

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Liveness: process is up (no dependencies checked).
app.get('/health', (_req, res) => res.json({ service: SERVICE_NAME, status: 'UP', uptime: process.uptime(), timestamp: new Date().toISOString() }));
// Readiness: process is up AND its database is reachable.
app.get('/health/ready', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ service: SERVICE_NAME, status: 'UP', database: 'UP', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ service: SERVICE_NAME, status: 'DOWN', database: 'DOWN', error: err.message, timestamp: new Date().toISOString() });
  }
});

const reports = require('./routes/reports');
app.use(reports.internalRoutes(pool));   // problems passed on by practice (internal)

// Everything below is for the content team only (the gateway checks this too).
const CONTENT_ROLES = ['content_author', 'content_reviewer', 'admin'];
app.use(requireUser, (req, _res, next) => (CONTENT_ROLES.includes(req.user.role) ? next() : next(new ApiError(403, 'FORBIDDEN', 'Only the content team can use the content studio'))));
app.use(require('./routes/import')(pool));
app.use(require('./routes/items')(pool));
app.use(reports.reviewRoutes(pool));      // reported problems, for reviewers

app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));
app.use(errorHandler);

async function start() {
  if (process.env.RUN_MIGRATIONS !== 'false') await migrateWithRetry();
  app.listen(PORT, () => console.log(`[${SERVICE_NAME}] listening on :${PORT}`));
  syncMistakes(pool).then((n) => console.log(`[${SERVICE_NAME}] practice has the ${n} approved mistakes`))
    .catch((e) => console.error(`[${SERVICE_NAME}] could not send the mistake library to practice:`, e.message));
}
start().catch((err) => { console.error(`[${SERVICE_NAME}] failed to start:`, err); process.exit(1); });
