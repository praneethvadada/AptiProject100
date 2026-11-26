// Approved assessment-pool questions from the content studio (IQ-06): used in tests, never in practice.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireInternal, callInternal } = require('./lib/common');
const { sectionOf } = require('./lib/blueprint');

const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const KEYS = ['A', 'B', 'C', 'D', 'E'];
const schema = z.object({
  version: z.number().int().min(1), topicSlug: z.string().min(1).max(80), stem: z.string().min(5).max(8000),
  options: z.array(z.object({ key: z.enum(KEYS), text: z.string().min(1).max(500) })).min(4).max(5),   // other option fields are dropped
  correctKey: z.enum(KEYS), solution: z.string().max(3000).nullable(), level: z.number().int().min(1).max(3), active: z.boolean(),
}).refine((q) => q.options.some((o) => o.key === q.correctKey), 'The correct key must be one of the options');

module.exports = (pool) => {
  const router = express.Router();

  // Publish (or republish) one approved version; every other version of the item stops being used. Safe to repeat.
  router.put('/internal/questions/:externalId', requireInternal, asyncHandler(async (req, res) => {
    const q = schema.parse(req.body);
    const topic = (await callInternal(CONTENT_URL, `/internal/topics/${encodeURIComponent(q.topicSlug)}`)).topic;
    const section = sectionOf(topic?.code);
    if (!section) throw new ApiError(422, 'UNKNOWN_TOPIC', 'This topic belongs to no section of the test.');
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('UPDATE questions SET active = false WHERE external_id = $1 AND external_version <> $2', [req.params.externalId, q.version]);
      await db.query(
        `INSERT INTO questions (external_id, external_version, section, topic_code, topic_slug, level, stem, options, correct_key, solution, active, source)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,'authored')
         ON CONFLICT (external_id, external_version) WHERE external_id IS NOT NULL DO UPDATE SET
           section = $3, topic_code = $4, topic_slug = $5, level = $6, stem = $7, options = $8::jsonb, correct_key = $9, solution = $10, active = $11`,
        [req.params.externalId, q.version, section, topic.code, q.topicSlug, q.level, q.stem, JSON.stringify(q.options), q.correctKey, q.solution, q.active]);
      await db.query('COMMIT');
    } catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; } finally { db.release(); }
    res.json({ published: true, version: q.version });
  }));

  router.delete('/internal/questions/:externalId', requireInternal, asyncHandler(async (req, res) => {
    const r = await pool.query('UPDATE questions SET active = false WHERE external_id = $1', [req.params.externalId]);
    res.json({ withdrawn: r.rowCount });
  }));

  return router;
};
