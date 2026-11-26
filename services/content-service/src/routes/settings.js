// Settings (A-11): mastery, review, unlock, pace and target times at four levels (app -> company -> batch -> student).
// Admin edits; other services read the effective values for a student from /internal/v1/settings?userId=.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser, requireInternal, callInternal } = require('../lib/common');
const S = require('../lib/settings');

const AUTH_URL = process.env.AUTH_URL || 'http://localhost:4001';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') return next(new ApiError(403, 'FORBIDDEN', 'Only an administrator can change settings'));
  next();
}

module.exports = (pool) => {
  const router = express.Router();

  // ---- reading overrides ----
  async function valuesAt(db, level, scopeId) {
    const rows = (await db.query('SELECT key, value FROM settings_overrides WHERE level = $1 AND scope_id = $2', [level, scopeId])).rows;
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  // A student's batch comes from the auth service. If it cannot be reached, the student is treated as having no batch (app and student values still apply).
  async function batchOfStudent(userId) {
    try {
      const s = await callInternal(AUTH_URL, `/internal/scope/${userId}`);
      return s.role === 'student' ? s.batchIds?.[0] ?? null : null;
    } catch (e) {
      if (e.status === 404) return null;
      console.warn(`[settings] could not read the batch of ${userId}: ${e.message}`);
      return null;
    }
  }

  // The layers that apply at a scope, least specific first, with the extra context the screens show.
  async function layersFor(db, level, scopeId) {
    const app = { level: 'app', scopeId: '', values: await valuesAt(db, 'app', '') };
    if (level === 'app') return { layers: [app], company: null, batchId: null };
    if (level === 'company') return { layers: [app, { level: 'company', scopeId, values: await valuesAt(db, 'company', scopeId) }], company: scopeId, batchId: null };
    let batchId = null, studentValues = {};
    if (level === 'student') { batchId = await batchOfStudent(scopeId); studentValues = await valuesAt(db, 'student', scopeId); }
    else batchId = scopeId;
    const batchValues = batchId ? await valuesAt(db, 'batch', batchId) : {};
    const company = S.companyOf(batchValues, studentValues);
    const layers = [app];
    if (company) layers.push({ level: 'company', scopeId: company, values: await valuesAt(db, 'company', company) });
    if (batchId) layers.push({ level: 'batch', scopeId: batchId, values: batchValues });
    if (level === 'student') layers.push({ level: 'student', scopeId, values: studentValues });
    return { layers, company, batchId };
  }

  const keysFor = async (db, level) => {
    const topics = (await db.query('SELECT slug FROM topics')).rows.map((r) => `target.${r.slug}`);
    return [...S.generalKeys(), ...topics].filter((k) => S.defFor(k).levels.includes(level));
  };

  // Companies are the ones defined under Company patterns (the administrator can add more).
  const companyCodes = async (db) => (await db.query('SELECT code FROM company_patterns ORDER BY position, code')).rows.map((r) => r.code);

  function checkScope(level, scopeId, companies) {
    if (!S.LEVELS.includes(level)) throw new ApiError(400, 'VALIDATION_ERROR', 'Level must be app, company, batch or student');
    if (level === 'app' && scopeId) throw new ApiError(400, 'VALIDATION_ERROR', 'The app level has no scope');
    if (level === 'company' && !companies.includes(scopeId)) throw new ApiError(400, 'VALIDATION_ERROR', `Company must be one of ${companies.join(', ')}`);
    if ((level === 'batch' || level === 'student') && !UUID.test(scopeId || '')) throw new ApiError(400, 'VALIDATION_ERROR', `A ${level} id is required`);
  }

  // What the admin sees for one scope: for each setting, the value in force, where it comes from, and what it would be without this scope's own change.
  async function view(db, level, scopeId) {
    const { layers, company, batchId } = await layersFor(db, level, scopeId);
    const keys = await keysFor(db, level);
    const mine = layers.find((l) => l.level === level && l.scopeId === scopeId);
    const own = mine ? mine.values : {};
    const parents = layers.filter((l) => l !== mine);
    const topicsRows = (await db.query('SELECT slug, code, name, target_seconds AS "appTarget", track_code AS "trackCode", week FROM topics ORDER BY week, position')).rows;
    const items = [];
    const eff = S.resolve(layers, keys);
    const inh = S.resolve(parents, keys);
    for (const key of keys) {
      const d = S.defFor(key);
      if (key.startsWith('target.')) continue;
      items.push({ key, group: d.group, label: d.label, help: d.help ?? null, type: d.type, min: d.min ?? null, max: d.max ?? null, options: d.options ?? null, assumed: !!d.assumed,
        value: eff[key].value, source: eff[key].source, overridden: Object.prototype.hasOwnProperty.call(own, key), inherited: inh[key].value, default: d.def });
    }
    const targets = topicsRows.filter((t) => keys.includes(`target.${t.slug}`)).map((t) => {
      const k = `target.${t.slug}`;
      const base = t.appTarget; // null for a drill
      const e = eff[k];
      return { slug: t.slug, code: t.code, name: t.name, trackCode: t.trackCode, week: t.week, drill: base === null, appTarget: base,
        value: e.source === 'default' ? base : e.value, source: e.source, overridden: Object.prototype.hasOwnProperty.call(own, k),
        inherited: inh[k].source === 'default' ? base : inh[k].value };
    });
    return { level, scopeId, company, batchId, items, targets };
  }

  // ---- admin ----
  router.get('/admin/settings', requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const level = String(req.query.level || 'app'), scopeId = String(req.query.scopeId || '');
    const companies = await companyCodes(pool);
    checkScope(level, scopeId, companies);
    res.json({ ...(await view(pool, level, scopeId)), levels: S.LEVELS, companies });
  }));

  const putSchema = z.object({ level: z.enum(['app', 'company', 'batch', 'student']), scopeId: z.string().default(''), values: z.record(z.any()) }).strict();
  router.put('/admin/settings', requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const b = putSchema.parse(req.body);
    const companies = await companyCodes(pool);
    checkScope(b.level, b.scopeId, companies);
    const entries = Object.entries(b.values);
    if (!entries.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Nothing to change');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const slugs = new Set((await client.query('SELECT slug FROM topics')).rows.map((r) => r.slug));
      const own = await valuesAt(client, b.level, b.scopeId);
      const next = { ...own };
      const problems = [];
      const changes = [];
      for (const [key, raw] of entries) {
        const d = S.defFor(key);
        if (!d || (key.startsWith('target.') && !slugs.has(key.slice(7)))) { problems.push({ field: key, code: 'UNKNOWN_SETTING', message: `Unknown setting "${key}"` }); continue; }
        if (!d.levels.includes(b.level)) { problems.push({ field: key, code: 'WRONG_LEVEL', message: `${d.label} cannot be set at the ${b.level} level${key.startsWith('target.') && b.level === 'app' ? ' (change the topic in the Roadmap instead)' : ''}` }); continue; }
        if (raw === null) { delete next[key]; changes.push({ key, old: own[key] ?? null, next: null }); continue; }
        try { next[key] = S.checkValue(d, raw, { companies }); changes.push({ key, old: own[key] ?? null, next: next[key] }); } catch (e) { problems.push({ field: key, code: 'INVALID', message: e.message }); }
      }
      if (problems.length) throw new ApiError(422, 'SETTINGS_INVALID', problems[0].message, problems);

      // The new values must still make sense together (for example pace stages must keep getting tighter).
      const ctx = await layersFor(client, b.level, b.scopeId);
      const layers = ctx.layers.map((l) => (l.level === b.level && l.scopeId === b.scopeId ? { ...l, values: next } : l));
      if (!layers.some((l) => l.level === b.level)) layers.push({ level: b.level, scopeId: b.scopeId, values: next });
      const eff = S.resolve(layers, S.generalKeys());
      const broken = S.invariants(Object.fromEntries(Object.entries(eff).map(([k, v]) => [k, v.value])));
      if (broken.length) throw new ApiError(422, 'SETTINGS_INVALID', broken[0], broken.map((m) => ({ field: '', code: 'CONFLICT', message: m })));

      for (const c of changes) {
        if (c.next === null) await client.query('DELETE FROM settings_overrides WHERE level = $1 AND scope_id = $2 AND key = $3', [b.level, b.scopeId, c.key]);
        else await client.query(`INSERT INTO settings_overrides (level, scope_id, key, value, updated_by) VALUES ($1, $2, $3, $4::jsonb, $5)
          ON CONFLICT (level, scope_id, key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [b.level, b.scopeId, c.key, JSON.stringify(c.next), req.user.id]);
        if (JSON.stringify(c.old) !== JSON.stringify(c.next)) await client.query('INSERT INTO settings_history (by_user, level, scope_id, key, old_value, new_value) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)',
          [req.user.id, b.level, b.scopeId, c.key, c.old === null ? null : JSON.stringify(c.old), c.next === null ? null : JSON.stringify(c.next)]);
      }
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
    res.json({ ...(await view(pool, b.level, b.scopeId)), levels: S.LEVELS, companies });
  }));

  router.get('/admin/settings/history', requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const rows = (await pool.query(`SELECT id, at, by_user AS "by", level, scope_id AS "scopeId", key, old_value AS "old", new_value AS "new"
      FROM settings_history ORDER BY id DESC LIMIT $1`, [limit])).rows;
    res.json({ entries: rows });
  }));

  // ---- for other services: the values in force for one student ----
  // { settings (nested, as the learning engine reads it), targets { topicId: seconds } (only topics with a change), company, batchId, sources { key: level } }
  router.get('/internal/v1/settings', requireInternal, asyncHandler(async (req, res) => {
    const userId = req.query.userId ? String(req.query.userId) : '';
    if (userId && !UUID.test(userId)) throw new ApiError(400, 'VALIDATION_ERROR', 'userId must be an id');
    const { layers, company, batchId } = userId ? await layersFor(pool, 'student', userId) : await layersFor(pool, 'app', '');
    const targetKeys = [...new Set(layers.flatMap((l) => Object.keys(l.values)).filter((k) => k.startsWith('target.')))];
    const eff = S.resolve(layers, [...S.generalKeys(), ...targetKeys]);
    const flat = Object.fromEntries(Object.entries(eff).map(([k, v]) => [k, v.value]));
    res.json({
      settings: S.nest(flat),
      targets: Object.fromEntries(targetKeys.map((k) => [k.slice(7), flat[k]])),
      company, batchId,
      sources: Object.fromEntries(Object.entries(eff).filter(([, v]) => v.source !== 'default').map(([k, v]) => [k, v.source])),
    });
  }));

  return router;
};
