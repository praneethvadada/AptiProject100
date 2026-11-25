const express = require('express');
const { pool } = require('./db');
const { migrateWithRetry } = require('./migrate');
const { ensureAdmin } = require('./bootstrap');
const { errorHandler } = require('./lib/errors');

const SERVICE_NAME = process.env.SERVICE_NAME || 'auth-service';
const PORT = Number(process.env.PORT || 4001);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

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

// Routes (the gateway strips the /api/auth prefix before forwarding)
app.use(require('./routes/audit'));    // records admin changes (must come before the admin routers)
app.use(require('./routes/public'));   // signup, login, refresh, logout, public dropdown data
app.use(require('./routes/v1'));       // /internal/v1/* (called by the gateway for the nebriqo web app)
app.use(require('./routes/learner'));  // OTP, learner join, guardian consent, enquiries
app.use(require('./routes/account'));  // /me, /change-password
app.use(require('./routes/adminJoin')); // /admin/join-codes, /admin/enquiries
app.use(require('./routes/batches'));   // /admin/batches, /trainer/*, /internal/scope
app.use(require('./routes/admin'));    // /admin/*  (admin only)

app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));
app.use(errorHandler);

async function start() {
  if (process.env.RUN_MIGRATIONS !== 'false') await migrateWithRetry();
  await ensureAdmin();
  app.listen(PORT, () => console.log(`[${SERVICE_NAME}] listening on :${PORT}`));
}

start().catch((err) => {
  console.error(`[${SERVICE_NAME}] failed to start:`, err);
  process.exit(1);
});
