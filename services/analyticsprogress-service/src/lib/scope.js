// Who may see what: asks auth-service for a person's role and batches (GET /internal/scope/:userId), cached for a short while.
// Used to find a student's batch, and to keep trainers inside their own batches.
const { ApiError, callInternal } = require('./common');

const AUTH_URL = process.env.AUTH_URL || 'http://localhost:4001';
const TTL_MS = 30_000;
const cache = new Map();

// Returns { role, all, batchIds, collegeIds }, or null when auth-service does not know the person.
// If auth-service cannot be reached this throws 503: callers that grant access must fail closed.
// The short cache is only for finding a student's batch. Anything that decides what a person may do passes { fresh: true },
// so a trainer who was just removed from a batch (or just added) is judged on the current answer, not a 30-second-old one.
async function scopeOf(userId, { fresh = false } = {}) {
  const hit = cache.get(userId);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.value;
  try {
    const value = await callInternal(AUTH_URL, `/internal/scope/${encodeURIComponent(userId)}`);
    cache.set(userId, { at: Date.now(), value });
    if (cache.size > 5000) cache.delete(cache.keys().next().value);
    return value;
  } catch (e) {
    if (e.status === 404) return null;
    if (e instanceof ApiError) throw e;
    throw new ApiError(503, 'UPSTREAM_UNAVAILABLE', 'Could not check who this person is. Try again shortly.');
  }
}

// A student's batch, or null. Never throws: a student whose batch cannot be read simply gets no batch-wide early opens until it can.
async function batchOfStudent(userId) {
  try { const s = await scopeOf(userId); return s?.role === 'student' ? s.batchIds?.[0] ?? null : null; }
  catch (e) { console.warn(`[scope] could not read the batch of ${userId}: ${e.message}`); return null; }
}

// One batch (name, college), or null if it does not exist.
async function getBatch(batchId) {
  try { return (await callInternal(AUTH_URL, `/internal/batches/${encodeURIComponent(batchId)}`)).batch; }
  catch (e) {
    if (e.status === 404 || e.status === 400) return null;
    if (e instanceof ApiError) throw e;
    throw new ApiError(503, 'UPSTREAM_UNAVAILABLE', 'Could not check the batch. Try again shortly.');
  }
}

const clearScopeCache = () => cache.clear();

module.exports = { scopeOf, batchOfStudent, getBatch, clearScopeCache };
