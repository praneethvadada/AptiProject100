const express = require('express');
const { migrateWithRetry } = require('./migrate');
const { makePool, errorHandler } = require('./lib/common');

const SERVICE_NAME = process.env.SERVICE_NAME || 'live-classroom-service';
const PORT = Number(process.env.PORT || 4006);

// Each service owns its own PostgreSQL database.
const pool = makePool('live_classroom_db');
const store = require('./lib/store')(pool);

const app = express();
app.disable('x-powered-by');
app.use(express.json());

// Liveness: process is up (no dependencies checked).
app.get('/health', (_req, res) => {
  res.json({ service: SERVICE_NAME, status: 'UP', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// Readiness: process is up AND its database is reachable.
app.get('/health/ready', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ service: SERVICE_NAME, status: 'UP', database: 'UP', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ service: SERVICE_NAME, status: 'DOWN', database: 'DOWN', error: err.message, timestamp: new Date().toISOString() });
  }
});

app.use(require('./student')(store));  // join, read, vote, realtime channel (R-22)
app.use(require('./staff')(store));    // the trainer's session controls

app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));
app.use(errorHandler);

async function start() {
  if (process.env.RUN_MIGRATIONS !== 'false') await migrateWithRetry();
  app.listen(PORT, () => console.log(`[${SERVICE_NAME}] listening on :${PORT}`));
}

start().catch((err) => {
  console.error(`[${SERVICE_NAME}] failed to start:`, err);
  process.exit(1);
});
