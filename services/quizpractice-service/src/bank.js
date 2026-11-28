// Practice questions for a live class (R-22). Internal only: the live-classroom service takes its own copy of the ones a
// trainer chooses. Assessment questions are never given out this way.
const express = require('express');
const { z } = require('zod');
const { asyncHandler, requireInternal } = require('./lib/common');

const FIELDS = 'id, topic_slug AS "topicSlug", level, stem, options, correct_key AS "correctKey"';

module.exports = (pool) => {
  const router = express.Router();
  router.get('/internal/practice/bank', requireInternal, asyncHandler(async (req, res) => {
    const topic = z.string().min(1).max(80).parse(req.query.topic);
    res.json({ questions: (await pool.query(`SELECT ${FIELDS} FROM questions WHERE active AND topic_slug = $1 ORDER BY level, created_at, id LIMIT 500`, [topic])).rows });
  }));
  router.post('/internal/practice/bank', requireInternal, asyncHandler(async (req, res) => {
    const { ids } = z.object({ ids: z.array(z.string().uuid()).min(1).max(100) }).parse(req.body);
    res.json({ questions: (await pool.query(`SELECT ${FIELDS} FROM questions WHERE active AND id = ANY($1::uuid[])`, [ids])).rows });
  }));
  return router;
};
