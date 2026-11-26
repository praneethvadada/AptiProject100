// Publishing from the content studio (A-19). Internal only: author-editing-service calls these after a reviewer approves.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireInternal } = require('../lib/common');

const schema = z.object({
  kind: z.enum(['concept_note', 'formula_card', 'solved_example']),
  topicSlug: z.string().min(1).max(80),
  version: z.number().int().min(1),
  position: z.number().int().min(1).max(99),
  data: z.record(z.any()),
});

module.exports = (pool) => {
  const router = express.Router();
  // Publish (or replace) one approved item. Safe to repeat.
  router.put('/internal/lesson-items/:id', requireInternal, asyncHandler(async (req, res) => {
    const b = schema.parse(req.body);
    if (!(await pool.query('SELECT 1 FROM topics WHERE slug = $1', [b.topicSlug])).rowCount) throw new ApiError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
    await pool.query(
      `INSERT INTO lesson_items (external_id, kind, topic_slug, version, position, data) VALUES ($1,$2,$3,$4,$5,$6::jsonb)
       ON CONFLICT (external_id) DO UPDATE SET kind = $2, topic_slug = $3, version = $4, position = $5, data = $6::jsonb, updated_at = now()`,
      [req.params.id, b.kind, b.topicSlug, b.version, b.position, JSON.stringify(b.data)]);
    res.json({ published: true, version: b.version });
  }));
  router.delete('/internal/lesson-items/:id', requireInternal, asyncHandler(async (req, res) => {
    const r = await pool.query('DELETE FROM lesson_items WHERE external_id = $1', [req.params.id]);
    res.json({ withdrawn: r.rowCount });
  }));
  return router;
};
