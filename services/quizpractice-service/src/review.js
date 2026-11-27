// What a student should come back to: the mistake book (PC-06) and the remedial lessons waiting for them (MC-04).
const express = require('express');
const { ApiError, asyncHandler, requireUser, requireInternal } = require('./lib/common');
const { settingsFor } = require('./lib/studentSettings');

const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Book entries whose question is still in use (in some approved version).
const LIVE = 'EXISTS (SELECT 1 FROM questions n WHERE n.active AND (n.id = q.id OR (q.external_id IS NOT NULL AND n.external_id = q.external_id)))';

module.exports = (pool) => {
  const router = express.Router();

  const openRemedials = async (userId, cfg) => (await pool.query(
    `SELECT r.id, r.code, coalesce(m.title, r.code) AS title, r.topic_slug AS "topicSlug", r.streak, r.opened_at AS "openedAt"
     FROM remedials r LEFT JOIN mistake_codes m ON m.code = r.code WHERE r.user_id = $1 AND r.status = 'open' ORDER BY r.opened_at`, [userId])).rows
    .map((r) => ({ ...r, need: cfg.clearStreak }));

  async function summaryFor(userId) {
    const cfg = await settingsFor(userId);
    const m = (await pool.query(
      `SELECT count(*)::int AS open, count(*) FILTER (WHERE b.due_on <= ${TODAY})::int AS due, min(b.due_on) FILTER (WHERE b.due_on > ${TODAY})::text AS "nextDueOn"
       FROM mistake_book b JOIN questions q ON q.id = b.question_id WHERE b.user_id = $1 AND b.cleared_at IS NULL AND ${LIVE}`, [userId])).rows[0];
    return { mistakes: m, remedials: await openRemedials(userId, cfg) };
  }
  router.get('/practice/review-summary', requireUser, asyncHandler(async (req, res) => res.json(await summaryFor(req.user.id))));
  // For the daily plan (analytics-progress, R-08).
  router.get('/internal/practice/review-summary/:userId', requireInternal, asyncHandler(async (req, res) => res.json(await summaryFor(req.params.userId))));

  router.get('/practice/mistakes', requireUser, asyncHandler(async (req, res) => {
    const rows = (await pool.query(
      `SELECT b.question_id AS "questionId", q.stem, b.topic_slug AS "topicSlug", b.mistake_code AS "code", m.title AS "mistake", b.times_wrong AS "timesWrong",
              b.due_on::text AS "dueOn", (b.due_on <= ${TODAY}) AS due, b.step, b.last_wrong_at AS "lastWrongAt"
       FROM mistake_book b JOIN questions q ON q.id = b.question_id LEFT JOIN mistake_codes m ON m.code = b.mistake_code
       WHERE b.user_id = $1 AND b.cleared_at IS NULL AND ${LIVE} ORDER BY b.due_on, b.last_wrong_at DESC LIMIT 200`, [req.user.id])).rows;
    res.json({ mistakes: rows, steps: (await settingsFor(req.user.id)).gaps.length });
  }));

  // The remedial lesson: the library's lesson for the mistake, and the student's own recent questions where they made it.
  router.get('/practice/remedials/:id', requireUser, asyncHandler(async (req, res) => {
    const r = UUID.test(req.params.id) && (await pool.query('SELECT * FROM remedials WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id])).rows[0];
    if (!r) throw new ApiError(404, 'REMEDIAL_NOT_FOUND', 'That lesson was not found.');
    const m = (await pool.query('SELECT title, description, example, remedial FROM mistake_codes WHERE code = $1', [r.code])).rows[0] ?? {};
    const mine = (await pool.query(
      `SELECT DISTINCT ON (q.id) q.stem, q.options, q.correct_key, q.solution, q.shortcut, a.option_key, a.created_at
       FROM session_answers a JOIN practice_sessions s ON s.id = a.session_id JOIN questions q ON q.id = a.question_id
       WHERE s.user_id = $1 AND a.mistake_code = $2 ORDER BY q.id, a.created_at DESC`, [req.user.id, r.code])).rows
      .sort((a, b) => b.created_at - a.created_at).slice(0, 3)
      .map((q) => {
        const text = (key) => q.options.find((o) => o.key === key)?.text;
        return { stem: q.stem, yourAnswer: text(q.option_key), rightAnswer: text(q.correct_key), why: q.options.find((o) => o.key === q.option_key)?.why ?? null, solution: q.solution, shortcut: q.shortcut };
      });
    res.json({ id: r.id, code: r.code, title: m.title ?? r.code, description: m.description ?? null, example: m.example ?? null, lesson: m.remedial ?? null,
      topicSlug: r.topic_slug, status: r.status, streak: r.streak, need: (await settingsFor(req.user.id)).clearStreak, yourQuestions: mine });
  }));

  return router;
};
