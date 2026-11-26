// Small helpers shared (copied) by the content, quizpractice and analyticsprogress services.
const { Pool } = require('pg');
const { ZodError } = require('zod');

class ApiError extends Error {
  constructor(status, code, message, errors) { super(message); this.status = status; this.code = code; this.errors = errors; }
}
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function makePool(defaultDb) {
  return new Pool({
    host: process.env.DB_HOST || 'localhost', port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres', password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || defaultDb, connectionTimeoutMillis: 2000,
  });
}

// The gateway verifies the JWT and sets these headers; services are not reachable from outside.
function requireUser(req, _res, next) {
  const id = req.headers['x-user-id'];
  if (!id) return next(new ApiError(401, 'UNAUTHENTICATED', 'Authentication required'));
  req.user = { id, role: req.headers['x-user-role'] };
  next();
}

// Service-to-service calls carry a shared key. The gateway never forwards /internal paths.
const INTERNAL_KEY = process.env.INTERNAL_KEY || 'dev-internal-key';
function requireInternal(req, _res, next) {
  if (req.headers['x-internal-key'] !== INTERNAL_KEY) return next(new ApiError(403, 'FORBIDDEN', 'Internal endpoint'));
  next();
}
async function callInternal(baseUrl, path, { method = 'GET', body, timeoutMs = 3000 } = {}) {
  const res = await fetch(baseUrl + path, {
    method, signal: AbortSignal.timeout(timeoutMs),
    headers: { 'x-internal-key': INTERNAL_KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status === 404 ? 404 : 502, json.code || 'UPSTREAM_ERROR', json.error || 'Upstream service error');
  return json;
}

function errorHandler(err, _req, res, _next) {
  let status = 500, code = 'INTERNAL_ERROR', message = 'Something went wrong', errors;
  if (err instanceof ApiError) ({ status, code, message, errors } = err);
  else if (err instanceof ZodError) { status = 400; code = 'VALIDATION_ERROR'; message = 'Invalid request'; errors = err.issues.map((i) => ({ field: i.path.join('.'), code: 'INVALID', message: i.message })); }
  else if (err.code === '22P02') { status = 400; code = 'INVALID_ID'; message = 'Invalid id format'; }
  else if (err.type === 'entity.parse.failed') { status = 400; code = 'INVALID_JSON'; message = 'Request body is not valid JSON'; }
  else if (err.name === 'TimeoutError' || err.cause?.code === 'ECONNREFUSED') { status = 503; code = 'UPSTREAM_UNAVAILABLE'; message = 'A required service is not available. Try again shortly.'; }
  if (status === 500) console.error(err);
  res.status(status).json({ error: message, code, ...(errors ? { errors } : {}) });
}

module.exports = { ApiError, asyncHandler, makePool, requireUser, requireInternal, callInternal, errorHandler };
