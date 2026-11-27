// Publishing from the content studio (A-19). Internal only: author-editing-service calls these after a reviewer approves.
const express = require('express');
const { z } = require('zod');
const { asyncHandler, requireInternal } = require('./lib/common');

const KEYS = ['A', 'B', 'C', 'D', 'E'];
const questionSchema = z.object({
  version: z.number().int().min(1),
  topicSlug: z.string().min(1).max(80),
  stem: z.string().min(5).max(8000),
  options: z.array(z.object({ key: z.enum(KEYS), text: z.string().min(1).max(500), mistake: z.string().max(32).nullable(), why: z.string().max(2000).nullable() })).min(4).max(5),
  correctKey: z.enum(KEYS),
  shortcut: z.string().max(500).nullable(), hint: z.string().max(500).nullable(), solution: z.string().max(3000).nullable(),
  level: z.number().int().min(1).max(3),
  active: z.boolean(),
}).refine((q) => q.options.some((o) => o.key === q.correctKey), 'The correct key must be one of the options');

module.exports = (pool) => {
  const router = express.Router();

  // Publish (or republish) one approved version; every other version of the item stops being used. Safe to repeat.
  router.put('/internal/questions/:externalId', requireInternal, asyncHandler(async (req, res) => {
    const q = questionSchema.parse(req.body);
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('UPDATE questions SET active = false WHERE external_id = $1 AND external_version <> $2', [req.params.externalId, q.version]);
      await c.query(
        `INSERT INTO questions (external_id, external_version, topic_slug, stem, options, correct_key, shortcut, hint, solution, level, active, source)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,'authored')
         ON CONFLICT (external_id, external_version) WHERE external_id IS NOT NULL DO UPDATE SET
           topic_slug = $3, stem = $4, options = $5::jsonb, correct_key = $6, shortcut = $7, hint = $8, solution = $9, level = $10, active = $11`,
        [req.params.externalId, q.version, q.topicSlug, q.stem, JSON.stringify(q.options), q.correctKey, q.shortcut, q.hint, q.solution, q.level, q.active]);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    res.json({ published: true, version: q.version });
  }));

  router.delete('/internal/questions/:externalId', requireInternal, asyncHandler(async (req, res) => {
    const r = await pool.query('UPDATE questions SET active = false WHERE external_id = $1', [req.params.externalId]);
    res.json({ withdrawn: r.rowCount });
  }));

  // A reported sample question is switched off, or back on, by a reviewer's decision (studio questions use publish above).
  router.put('/internal/question-state/:id', requireInternal, asyncHandler(async (req, res) => {
    const { active } = z.object({ active: z.boolean() }).parse(req.body);
    const r = await pool.query('UPDATE questions SET active = $2 WHERE id = $1 AND external_id IS NULL', [req.params.id, active]);
    res.json({ changed: r.rowCount });
  }));

  router.put('/internal/mistake-codes/:code', requireInternal, asyncHandler(async (req, res) => {
    const { title, description, example, remedialLesson } = z.object({ title: z.string().min(1).max(200), description: z.string().max(1000).optional(), example: z.string().max(1000).optional(), remedialLesson: z.string().max(4000).optional() }).parse(req.body);
    // "The mistake: ..." reads as part of a sentence, so the first letter is lower-cased unless it starts an acronym or code.
    const phrase = /^[A-Z][a-z]/.test(title) ? title[0].toLowerCase() + title.slice(1) : title;
    await pool.query(`INSERT INTO mistake_codes (code, title, description, example, remedial) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (code) DO UPDATE SET title = $2, description = $3, example = $4, remedial = $5`, [req.params.code, phrase, description || null, example || null, remedialLesson || null]);
    res.json({ published: true });
  }));

  return router;
};
