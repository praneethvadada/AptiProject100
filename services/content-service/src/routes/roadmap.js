// Roadmap (A-09): tracks, phases and topics with prerequisites. Every change is checked as a whole
// (loops, unknown prerequisites, topics scheduled before their prerequisites) and refused if it breaks the map.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser, requireInternal } = require('../lib/common');
const { validateRoadmap, resolveRef } = require('../lib/roadmap');
const { authoredLessons } = require('../lib/lessons');

const slugOf = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

const topicFields = {
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, digits and dashes').max(60),
  code: z.string().regex(/^[A-Z][0-9]{1,3}$/, 'A letter and a number, for example Q12').nullable(),
  name: z.string().trim().min(2).max(120),
  trackCode: z.string().regex(/^[A-Z]$/),
  week: z.number().int().min(1).max(16),
  position: z.number().int().min(1).max(500),
  targetSeconds: z.number().int().min(5).max(900).nullable(), // null = Drill (Foundations: a fluency target, no seconds per question)
  fluencyTarget: z.string().trim().min(1).max(300).nullable(),
  prerequisites: z.array(z.string().min(1)).max(20),
};
const createSchema = z.object({
  slug: topicFields.slug.optional(), code: topicFields.code.optional(), name: topicFields.name, trackCode: topicFields.trackCode,
  week: topicFields.week, position: topicFields.position.optional(), targetSeconds: topicFields.targetSeconds.optional(),
  fluencyTarget: topicFields.fluencyTarget.optional(), prerequisites: topicFields.prerequisites.default([]),
}).strict();
const patchSchema = z.object({
  code: topicFields.code, name: topicFields.name, trackCode: topicFields.trackCode, week: topicFields.week,
  position: topicFields.position, targetSeconds: topicFields.targetSeconds, fluencyTarget: topicFields.fluencyTarget,
  prerequisites: topicFields.prerequisites,
}).partial().strict();
const importSchema = z.object({
  dryRun: z.boolean().default(false),
  topics: z.array(createSchema.extend({ name: topicFields.name })).min(1).max(300),
}).strict();

function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') return next(new ApiError(403, 'FORBIDDEN', 'Only an administrator can change the roadmap'));
  next();
}

module.exports = (pool) => {
  const router = express.Router();

  async function loadGraph(db) {
    const topics = (await db.query(
      `SELECT t.slug, t.code, t.name, t.track_code AS "trackCode", t.week, t.position, t.target_seconds AS "targetSeconds", (t.target_seconds IS NULL) AS drill, t.fluency_target AS "fluencyTarget", t.status,
              (SELECT count(*)::int FROM lesson_chunks c WHERE c.topic_slug = t.slug) AS "chunkCount"
       FROM topics t ORDER BY t.week, t.position, t.slug`)).rows;
    const lessons = await authoredLessons(db);
    const by = new Map(topics.map((t) => [t.slug, { ...t, ...(lessons.has(t.slug) ? { status: 'ready', chunkCount: lessons.get(t.slug).length } : {}), prerequisites: [] }]));
    for (const r of (await db.query('SELECT topic_slug, prereq_slug FROM topic_prereqs ORDER BY prereq_slug')).rows) by.get(r.topic_slug)?.prerequisites.push(r.prereq_slug);
    return [...by.values()];
  }
  const trackCodesOf = async (db) => (await db.query('SELECT code FROM tracks ORDER BY position')).rows.map((r) => r.code);

  // Apply a change inside a transaction, check the whole map, and keep it only if the map is still valid.
  async function change(apply, { dryRun = false } = {}) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await apply(client);
      const topics = await loadGraph(client);
      const check = validateRoadmap(topics, { trackCodes: await trackCodesOf(client) });
      if (check.errors.length) {
        await client.query('ROLLBACK');
        throw new ApiError(422, 'ROADMAP_INVALID', check.errors[0].message, check.errors);
      }
      await client.query(dryRun ? 'ROLLBACK' : 'COMMIT');
      return { result, warnings: check.warnings, topics };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      if (e.code === '23505') throw new ApiError(409, 'DUPLICATE', e.constraint?.includes('code') ? 'That code is already used by another topic' : 'That topic id is already used');
      if (e.code === '23503') throw new ApiError(400, 'UNKNOWN_TRACK', 'That track does not exist');
      throw e;
    } finally { client.release(); }
  }

  // Replace the prerequisites of one topic. References may be ids or codes.
  async function setPrereqs(db, slug, refs) {
    const all = (await db.query('SELECT slug, code FROM topics')).rows;
    const slugs = refs.map((r) => {
      const s = resolveRef(r, all);
      if (!s) throw new ApiError(422, 'UNKNOWN_PREREQUISITE', `Prerequisite "${r}" is not in the roadmap`, [{ code: 'UNKNOWN_PREREQUISITE', message: `Prerequisite "${r}" is not in the roadmap`, prerequisite: r }]);
      return s;
    });
    await db.query('DELETE FROM topic_prereqs WHERE topic_slug = $1', [slug]);
    for (const p of new Set(slugs)) await db.query('INSERT INTO topic_prereqs (topic_slug, prereq_slug) VALUES ($1, $2)', [slug, p]);
    if (new Set(slugs).size !== slugs.length) throw new ApiError(422, 'DUPLICATE_PREREQUISITE', 'A prerequisite is listed twice');
  }

  // ---- Read (any signed-in user) ----
  router.get('/roadmap', requireUser, asyncHandler(async (_req, res) => {
    const topics = await loadGraph(pool);
    const tracks = (await pool.query('SELECT code, name, position FROM tracks ORDER BY position')).rows;
    const phases = (await pool.query('SELECT position, name, from_week AS "fromWeek", to_week AS "toWeek" FROM roadmap_phases ORDER BY position')).rows;
    const check = validateRoadmap(topics, { trackCodes: tracks.map((t) => t.code) });
    res.json({
      tracks: tracks.map((t) => ({ ...t, topicCount: topics.filter((x) => x.trackCode === t.code).length })),
      phases, topics, total: topics.length, valid: check.errors.length === 0, errors: check.errors, warnings: check.warnings,
    });
  }));

  // For the gateway (the student app's roadmap screen): the same data, without needing a signed-in person.
  router.get('/internal/v1/roadmap', requireInternal, asyncHandler(async (_req, res) => {
    const topics = await loadGraph(pool);
    const tracks = (await pool.query('SELECT code, name, position FROM tracks ORDER BY position')).rows;
    const phases = (await pool.query('SELECT position, name, from_week AS "fromWeek", to_week AS "toWeek" FROM roadmap_phases ORDER BY position')).rows;
    res.json({ tracks, phases, topics });
  }));

  // ---- Change (admin) ----
  router.post('/admin/roadmap/topics', requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const b = createSchema.parse(req.body);
    const slug = b.slug || slugOf(b.name);
    if (!slug) throw new ApiError(400, 'VALIDATION_ERROR', 'Give the topic a name');
    const out = await change(async (db) => {
      const position = b.position ?? ((await db.query('SELECT coalesce(max(position), 0) + 1 AS p FROM topics WHERE week = $1', [b.week])).rows[0].p);
      await db.query(
        `INSERT INTO topics (slug, code, name, subject, track_code, week, position, target_seconds, fluency_target, status, outline)
         VALUES ($1, $2, $3, (SELECT name FROM tracks WHERE code = $4), $4, $5, $6, $7, $8, 'in_preparation', '[]')`,
        [slug, b.code ?? null, b.name, b.trackCode, b.week, position, b.targetSeconds === undefined ? 45 : b.targetSeconds, b.fluencyTarget ?? null]);
      await setPrereqs(db, slug, b.prerequisites);
      return slug;
    });
    res.status(201).json({ topic: out.topics.find((t) => t.slug === slug), warnings: out.warnings });
  }));

  router.patch('/admin/roadmap/topics/:slug', requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const b = patchSchema.parse(req.body);
    const slug = req.params.slug;
    const out = await change(async (db) => {
      const cur = (await db.query('SELECT slug FROM topics WHERE slug = $1 FOR UPDATE', [slug])).rows[0];
      if (!cur) throw new ApiError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
      const cols = { code: 'code', name: 'name', trackCode: 'track_code', week: 'week', position: 'position', targetSeconds: 'target_seconds', fluencyTarget: 'fluency_target' };
      const sets = [], vals = [];
      for (const [k, col] of Object.entries(cols)) {
        if (!(k in b)) continue;
        vals.push(b[k]); sets.push(`${col} = $${vals.length}`);
        if (k === 'trackCode') sets.push(`subject = (SELECT name FROM tracks WHERE code = $${vals.length})`);
      }
      if (sets.length) { vals.push(slug); await db.query(`UPDATE topics SET ${sets.join(', ')}, updated_at = now() WHERE slug = $${vals.length}`, vals); }
      if (b.prerequisites) await setPrereqs(db, slug, b.prerequisites);
    });
    res.json({ topic: out.topics.find((t) => t.slug === slug), warnings: out.warnings });
  }));

  router.delete('/admin/roadmap/topics/:slug', requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const slug = req.params.slug;
    await change(async (db) => {
      const t = (await db.query('SELECT slug, name FROM topics WHERE slug = $1 FOR UPDATE', [slug])).rows[0];
      if (!t) throw new ApiError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
      const needs = (await db.query('SELECT t.name FROM topic_prereqs p JOIN topics t ON t.slug = p.topic_slug WHERE p.prereq_slug = $1', [slug])).rows;
      if (needs.length) throw new ApiError(409, 'TOPIC_IN_USE', `Other topics need "${t.name}" first (${needs.map((n) => n.name).join(', ')}). Remove it from their prerequisites first.`);
      const chunks = (await db.query('SELECT (SELECT count(*) FROM lesson_chunks WHERE topic_slug = $1)::int + (SELECT count(*) FROM lesson_items WHERE topic_slug = $1)::int AS n', [slug])).rows[0].n;
      if (chunks) throw new ApiError(409, 'TOPIC_HAS_LESSON', `"${t.name}" already has a lesson, so it cannot be deleted.`);
      await db.query('DELETE FROM topics WHERE slug = $1', [slug]);
    });
    res.status(204).end();
  }));

  // Load many topics at once (this is how the 78 topics of spec table 7.4 go in). Existing topics are matched by code,
  // then by id, and updated. Prerequisites may be written as codes (Q3) or ids. Use dryRun to check without saving.
  router.post('/admin/roadmap/import', requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const b = importSchema.parse(req.body);
    const out = await change(async (db) => {
      let created = 0, updated = 0;
      const incoming = [];
      for (const t of b.topics) {
        const slug = t.slug || slugOf(t.name);
        const existing = (t.code && (await db.query('SELECT slug FROM topics WHERE code = $1', [t.code])).rows[0])
          || (await db.query('SELECT slug FROM topics WHERE slug = $1', [slug])).rows[0];
        if (existing) {
          await db.query(
            // An explicit targetSeconds (including null = Drill) replaces the old value; leaving it out keeps it.
            `UPDATE topics SET code = $2, name = $3, track_code = $4, subject = (SELECT name FROM tracks WHERE code = $4), week = $5,
               position = coalesce($6, position),
               target_seconds = CASE WHEN $7::boolean THEN $8::int ELSE target_seconds END,
               fluency_target = CASE WHEN $9::boolean THEN $10::text ELSE fluency_target END, updated_at = now() WHERE slug = $1`,
            [existing.slug, t.code ?? null, t.name, t.trackCode, t.week, t.position ?? null,
              t.targetSeconds !== undefined, t.targetSeconds ?? null, t.fluencyTarget !== undefined, t.fluencyTarget ?? null]);
          incoming.push({ slug: existing.slug, prerequisites: t.prerequisites }); updated++;
        } else {
          const position = t.position ?? ((await db.query('SELECT coalesce(max(position), 0) + 1 AS p FROM topics WHERE week = $1', [t.week])).rows[0].p);
          await db.query(
            `INSERT INTO topics (slug, code, name, subject, track_code, week, position, target_seconds, fluency_target, status, outline)
             VALUES ($1, $2, $3, (SELECT name FROM tracks WHERE code = $4), $4, $5, $6, $7, $8, 'in_preparation', '[]')`,
            [slug, t.code ?? null, t.name, t.trackCode, t.week, position, t.targetSeconds === undefined ? 45 : t.targetSeconds, t.fluencyTarget ?? null]);
          incoming.push({ slug, prerequisites: t.prerequisites }); created++;
        }
      }
      // Prerequisites last, so a topic can refer to one that comes later in the file.
      for (const i of incoming) await setPrereqs(db, i.slug, i.prerequisites);
      return { created, updated };
    }, { dryRun: b.dryRun });
    res.status(b.dryRun ? 200 : 201).json({ dryRun: b.dryRun, ...out.result, total: out.topics.length, warnings: out.warnings });
  }));

  // Check the whole map without changing anything.
  router.get('/admin/roadmap/validate', requireUser, requireAdmin, asyncHandler(async (_req, res) => {
    const check = validateRoadmap(await loadGraph(pool), { trackCodes: await trackCodesOf(pool) });
    res.json({ valid: check.errors.length === 0, ...check });
  }));

  return router;
};
