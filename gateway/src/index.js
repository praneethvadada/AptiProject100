const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { createProxyMiddleware } = require('http-proxy-middleware');
const config = require('./config');
const auth = require('./middleware/auth');

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: config.corsOrigins.includes('*') ? true : config.corsOrigins }));
app.use(morgan('combined'));
app.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));
// Stricter limit on credential endpoints (brute force / signup abuse).
app.use(['/api/auth/login', '/api/auth/signup', '/api/auth/otp', '/api/auth/learners/register', '/api/auth/enquiries', /^\/api\/auth\/guardian\/consent\/[^/]+\/(otp|respond)$/], rateLimit({ windowMs: 15 * 60_000, limit: Number(process.env.AUTH_RATE_LIMIT || 50), standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts, try again later' } }));
// NOTE: no body parser here; request bodies are streamed straight to the services.

// ---- Gateway's own health ----
app.get('/health', (_req, res) =>
  res.json({ service: 'api-gateway', status: 'UP', timestamp: new Date().toISOString() }));

// Aggregated health of every downstream service (calls each /health/ready).
app.get('/health/services', async (_req, res) => {
  const results = await Promise.all(config.services.map(async (s) => {
    const started = Date.now();
    try {
      const r = await fetch(`${s.target}/health/ready`, { signal: AbortSignal.timeout(3000) });
      const body = await r.json().catch(() => ({}));
      return { service: s.name, status: r.ok ? 'UP' : 'DOWN', database: body.database, responseMs: Date.now() - started };
    } catch (err) {
      return { service: s.name, status: 'DOWN', error: err.cause?.code || err.message, responseMs: Date.now() - started };
    }
  }));
  const allUp = results.every((r) => r.status === 'UP');
  res.status(allUp ? 200 : 503).json({ gateway: 'UP', status: allUp ? 'UP' : 'DEGRADED', services: results });
});

// ---- The nebriqo web app's /v1 API (cookie sessions), translated to our services ----
app.use('/v1', require('./v1'));

// ---- Auth/authz first, then route to the right service ----
app.use('/api', auth);

for (const s of config.services) {
  app.use(createProxyMiddleware({
    target: s.target,
    changeOrigin: true,
    // Match on a whole path segment so /api/auth does not capture /api/author-editing.
    pathFilter: (pathname) => pathname === s.prefix || pathname.startsWith(`${s.prefix}/`),
    pathRewrite: { [`^${s.prefix}`]: '' },
    proxyTimeout: 30_000,
    on: {
      error: (err, _req, res) => {
        if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `${s.name} service unavailable` }));
      },
    },
  }));
}

app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));

app.listen(config.port, () => console.log(`[api-gateway] listening on :${config.port}`));
