// Audit log of admin changes. The middleware records every successful write under /admin without touching each handler.
const router = require('express').Router();
const { query } = require('../db');
const { asyncHandler } = require('../lib/errors');
const { requireAdmin } = require('../lib/helpers');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECRET_KEYS = /password|token|secret/i;
const scrub = (v, depth = 0) => {
  if (v === null || typeof v !== 'object' || depth > 3) return v;
  if (Array.isArray(v)) return v.length > 20 ? [`${v.length} items`] : v.map((x) => scrub(x, depth + 1));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET_KEYS.test(k) ? '[hidden]' : scrub(x, depth + 1)]));
};
const firstId = (payload) => {
  if (!payload || typeof payload !== 'object') return null;
  for (const val of Object.values(payload)) if (val && typeof val === 'object' && !Array.isArray(val) && val.id) return String(val.id);
  return payload.id ? String(payload.id) : null;
};
const NESTED = ['trainers', 'students', 'branches', 'batches'];

router.use('/admin', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.path.startsWith('/audit')) return next();
  let payload;
  const json = res.json.bind(res);
  res.json = (body) => { payload = body; return json(body); };
  res.on('finish', async () => {
    if (res.statusCode >= 400 || !req.user) return;      // only changes that actually happened, by a signed-in admin
    try {
      const segs = req.path.split('/').filter(Boolean);   // relative to /admin
      const names = segs.filter((s) => !UUID.test(s));
      const ids = segs.filter((s) => UUID.test(s));
      const last = names[names.length - 1] || 'admin';
      const isAction = ids.length > 0 && !UUID.test(segs[segs.length - 1]) && !NESTED.includes(last);
      const action = isAction ? last : req.method === 'POST' ? 'created' : req.method === 'DELETE' ? 'deleted' : 'updated';
      const entityType = isAction ? names[names.length - 2] : last;
      const entityId = firstId(payload) || ids[ids.length - 1] || null;
      const actor = (await query('SELECT full_name FROM users WHERE id = $1', [req.user.id])).rows[0];
      await query(
        `INSERT INTO audit_log (actor_id, actor_name, actor_role, action, entity_type, entity_id, method, path, status, details)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [req.user.id, actor?.full_name ?? null, req.user.role, action, entityType, entityId, req.method, `/admin${req.path}`, res.statusCode,
          JSON.stringify({ request: req.is('multipart/form-data') ? { upload: true } : scrub(req.body) })]);
    } catch (e) { console.error('[audit] could not write', e.message); }
  });
  next();
});

router.get('/admin/audit', requireAdmin, asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(100, Number(req.query.limit) || 25);
  const where = ['true']; const vals = [];
  for (const [q, col] of [['entityType', 'entity_type'], ['action', 'action'], ['actor', 'actor_id'], ['entityId', 'entity_id']]) {
    if (req.query[q]) { vals.push(req.query[q]); where.push(`${col} = $${vals.length}`); }
  }
  if (req.query.from) { vals.push(req.query.from); where.push(`at >= $${vals.length}::date`); }
  if (req.query.to) { vals.push(req.query.to); where.push(`at < ($${vals.length}::date + 1)`); }
  const whereSql = where.join(' AND ');
  const total = (await query(`SELECT count(*)::int AS n FROM audit_log WHERE ${whereSql}`, vals)).rows[0].n;
  const rows = (await query(
    `SELECT id, at, actor_id AS "actorId", actor_name AS "actorName", actor_role AS "actorRole", action, entity_type AS "entityType", entity_id AS "entityId", method, path, status, details
     FROM audit_log WHERE ${whereSql} ORDER BY id DESC LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`, [...vals, limit, (page - 1) * limit])).rows;
  const types = (await query('SELECT DISTINCT entity_type FROM audit_log WHERE entity_type IS NOT NULL ORDER BY 1')).rows.map((r) => r.entity_type);
  res.json({ entries: rows, page, limit, total, entityTypes: types });
}));

module.exports = router;
