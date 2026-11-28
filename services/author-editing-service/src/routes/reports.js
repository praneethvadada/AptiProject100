// Problems reported with questions (R-15, RA-04). Practice passes them on; three different people reporting one question
// take it away from students and put it in front of a reviewer. A reviewer can also say nothing is wrong, or switch a
// sample question off. Studio questions are fixed through the usual review (approve, send back, reject).
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireInternal } = require('../lib/common');
const U = require('../lib/upstream');

const REPORTS_TO_PULL = 3;
const REASONS = { wrong_answer: 'The answer marked correct is wrong', unclear: 'The question is unclear', missing_figure: 'A figure or table is missing', other: 'Something else' };
const REVIEWERS = ['content_reviewer', 'admin'];
const reportSchema = z.object({
  questionId: z.string().uuid(), externalId: z.string().uuid().nullable(), topicSlug: z.string().min(1).max(80), stem: z.string().min(1).max(8000),
  options: z.array(z.object({ key: z.string(), text: z.string() })).max(5), correctKey: z.string().max(1),
  reporterId: z.string().min(1).max(64), reason: z.enum(Object.keys(REASONS)), note: z.string().trim().max(500).nullable().optional(),
});
const resolveSchema = z.object({ action: z.enum(['dismiss', 'switch_off']) }).strict();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function inTransaction(pool, questionId, fn) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`report:${questionId}`]);
    const out = await fn(db);
    await db.query('COMMIT');
    return out;
  } catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; } finally { db.release(); }
}
const openFor = async (db, questionId) => (await db.query("SELECT count(DISTINCT reporter_id)::int AS n, bool_or(pulled) AS pulled FROM question_reports WHERE question_id = $1 AND status = 'open'", [questionId])).rows[0];

// Takes the question away from students. A studio item that is shown goes back into the review queue, flagged.
async function pull(db, r, count) {
  if (r.externalId) {
    const item = (await db.query('SELECT id, status, version, published_version, published_data FROM content_items WHERE id = $1 FOR UPDATE', [r.externalId])).rows[0];
    if (item?.published_version) {
      const flag = JSON.stringify([{ code: 'REPORTED', message: `Reported by ${count} students. It is hidden from them until you approve it again.` }]);
      await db.query(
        `UPDATE content_items SET published_version = NULL, published_data = NULL, published_at = NULL, updated_at = now(),
           flags = CASE WHEN status = 'approved' THEN $2::jsonb ELSE flags END,
           submitted_by = CASE WHEN status = 'approved' THEN 'system' ELSE submitted_by END,
           submitted_at = CASE WHEN status = 'approved' THEN now() ELSE submitted_at END,
           status = CASE WHEN status = 'approved' THEN 'in_review' ELSE status END
         WHERE id = $1`, [item.id, flag]);
      await db.query("INSERT INTO item_history (item_id, by_user, by_role, action, version, note) VALUES ($1,'system','system','reported',$2,$3)", [item.id, item.published_version, `${count} students reported a problem`]);
      await U.unpublishQuestion(item.id, { wasAssessment: item.published_data?.pool === 'assessment' });
    }
  } else await U.setQuestionActive(r.questionId, false);
  await db.query("UPDATE question_reports SET pulled = true WHERE question_id = $1 AND status = 'open'", [r.questionId]);
}

// Practice sends reports here; no sign-in headers, the internal key instead.
function internalRoutes(pool) {
  const router = express.Router();
  router.post('/internal/reports', requireInternal, asyncHandler(async (req, res) => {
    const r = reportSchema.parse(req.body);
    // The report is kept first, so it is never lost if taking the question down fails (the next report tries again).
    await inTransaction(pool, r.questionId, (db) => db.query(
      `INSERT INTO question_reports (question_id, external_id, topic_slug, stem, options, correct_key, reporter_id, reason, note, pulled)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9, EXISTS (SELECT 1 FROM question_reports WHERE question_id = $1 AND status = 'open' AND pulled))
       ON CONFLICT (question_id, reporter_id) WHERE status = 'open' DO UPDATE SET reason = $8, note = $9`,
      [r.questionId, r.externalId, r.topicSlug, r.stem, JSON.stringify(r.options), r.correctKey, r.reporterId, r.reason, r.note || null]));
    let pulled = false;
    try {
      pulled = await inTransaction(pool, r.questionId, async (db) => {
        const now = await openFor(db, r.questionId);
        if (now.pulled) return true;
        if (now.n < REPORTS_TO_PULL) return false;
        await pull(db, r, now.n);
        return true;
      });
    } catch (e) { console.error(`[studio] could not take a reported question down: ${e.message}`); }
    res.status(201).json({ received: true, pulled });
  }));
  return router;
}

function reviewRoutes(pool) {
  const router = express.Router();
  const reviewer = (req, _res, next) => (REVIEWERS.includes(req.user.role) ? next() : next(new ApiError(403, 'FORBIDDEN', 'Only a reviewer sees reported problems')));

  router.get('/reports', reviewer, asyncHandler(async (_req, res) => {
    const rows = (await pool.query(
      `SELECT r.*, i.status AS item_status FROM question_reports r LEFT JOIN content_items i ON i.id = r.external_id WHERE r.status = 'open' ORDER BY r.created_at`)).rows;
    const by = new Map();
    for (const r of rows) {
      const g = by.get(r.question_id) ?? { questionId: r.question_id, itemId: r.external_id, itemStatus: r.item_status, topicSlug: r.topic_slug, stem: r.stem, options: r.options,
        correctKey: r.correct_key, pulled: false, reports: [] };
      g.pulled ||= r.pulled;
      g.reports.push({ reason: r.reason, text: REASONS[r.reason], note: r.note, at: r.created_at });
      by.set(r.question_id, g);
    }
    // Hidden from students first, then the most reported, then the oldest.
    res.json({ toPull: REPORTS_TO_PULL, questions: [...by.values()].map((g) => ({ ...g, count: g.reports.length })).sort((a, b) => Number(b.pulled) - Number(a.pulled) || b.count - a.count) });
  }));

  router.post('/reports/:questionId/resolve', reviewer, asyncHandler(async (req, res) => {
    const { action } = resolveSchema.parse(req.body);
    const id = req.params.questionId;
    if (!UUID.test(id)) throw new ApiError(404, 'REPORT_NOT_FOUND', 'No open report for that question');
    await inTransaction(pool, id, async (db) => {
      const r = (await db.query("SELECT external_id, pulled FROM question_reports WHERE question_id = $1 AND status = 'open' ORDER BY pulled DESC LIMIT 1", [id])).rows[0];
      if (!r) throw new ApiError(404, 'REPORT_NOT_FOUND', 'No open report for that question');
      if (r.external_id && r.pulled) throw new ApiError(409, 'DECIDE_ON_ITEM', 'This question is hidden from students. Open it and approve, send back or reject it.');
      if (r.external_id && action === 'switch_off') throw new ApiError(409, 'DECIDE_ON_ITEM', 'Open the item to withdraw a studio question.');
      await db.query("UPDATE question_reports SET status = 'resolved', resolution = $2, resolved_by = $3, resolved_at = now() WHERE question_id = $1 AND status = 'open'",
        [id, action === 'dismiss' ? 'dismissed' : 'switched_off', req.user.id]);
      // A sample question comes back when nothing is wrong, and goes for good when it is switched off.
      if (!r.external_id && (r.pulled || action === 'switch_off')) await U.setQuestionActive(id, action === 'dismiss');
    });
    res.json({ resolved: true });
  }));
  return router;
}

// A studio decision on a reported item settles its reports.
const settle = (db, itemId, resolution, userId) => db.query(
  "UPDATE question_reports SET status = 'resolved', resolution = $2, resolved_by = $3, resolved_at = now() WHERE external_id = $1 AND status = 'open'", [itemId, resolution, userId]);

module.exports = { internalRoutes, reviewRoutes, settle, REPORTS_TO_PULL };
