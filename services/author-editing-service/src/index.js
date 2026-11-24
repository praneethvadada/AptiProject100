const express = require('express');
const { Pool } = require('pg');
const { migrateWithRetry } = require('./migrate');

const SERVICE_NAME = process.env.SERVICE_NAME || 'author-editing-service';
const PORT = Number(process.env.PORT || 4003);

// Each service owns its own PostgreSQL database.
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'author_editing_db',
  connectionTimeoutMillis: 2000,
});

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

// TODO: add this service's business routes here.

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

async function start() {
  if (process.env.RUN_MIGRATIONS !== 'false') await migrateWithRetry();
  app.listen(PORT, () => console.log(`[${SERVICE_NAME}] listening on :${PORT}`));
}

start().catch((err) => {
  console.error(`[${SERVICE_NAME}] failed to start:`, err);
  process.exit(1);
});
