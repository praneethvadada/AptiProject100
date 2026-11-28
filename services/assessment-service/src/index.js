const express = require('express');
const { migrateWithRetry } = require('./migrate');
const { makePool, errorHandler } = require('./lib/common');

const SERVICE_NAME = process.env.SERVICE_NAME || 'assessment-service';
const PORT = Number(process.env.PORT || 4005);
const SWEEP_SECONDS = Number(process.env.SWEEP_SECONDS || 30);
const pool = makePool('assessment_db'); // each service owns its own database

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));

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

app.use(require('./publish')(pool));          // assessment-pool questions from the content studio
const baseline = require('./baseline')(pool);  // the baseline test
app.use(baseline.router);
const tests = require('./tests')(pool);         // tests made by staff (R-17)
app.use(tests.router);
const exam = require('./exam')(pool, tests);   // students taking them (R-18)
app.use(exam.router);
app.use(require('./results')(pool));          // batch results for staff (R-21)

app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));
app.use(errorHandler);

async function start() {
  if (process.env.RUN_MIGRATIONS !== 'false') await migrateWithRetry();
  app.listen(PORT, () => console.log(`[${SERVICE_NAME}] listening on :${PORT}`));
  setInterval(() => Promise.all([baseline.sweep(), exam.sweep()]).catch((e) => console.error(`[${SERVICE_NAME}] ending overdue parts failed:`, e.message)), SWEEP_SECONDS * 1000);
}
start().catch((err) => { console.error(`[${SERVICE_NAME}] failed to start:`, err); process.exit(1); });
