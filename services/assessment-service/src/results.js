// R-21 batch results (AS-07, AS-08): for trainers, their own batches; for administrators, any batch or every student.
const express = require('express');
const { ApiError, asyncHandler, requireUser, callInternal } = require('./lib/common');
const R = require('./lib/batch');
const { workbook } = require('./lib/workbook');

const AUTH_URL = process.env.AUTH_URL || 'http://localhost:4001';
const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVERYONE = 'all';
const unavailable = (what) => (e) => { console.warn(`[assessment] ${what} unavailable: ${e.message}`); throw new ApiError(503, 'UPSTREAM_UNAVAILABLE', `The ${what} cannot be read just now. Try again shortly.`); };

module.exports = (pool) => {
  const router = express.Router();
  const auth = (path, options) => callInternal(AUTH_URL, path, { timeoutMs: 8000, ...options });

  // The group asked about, once this person may see it: { id, name, students: [...] | null for "every student" }.
  async function groupFor(req) {
    const { batchId } = req.params;
    const { role, id: userId } = req.user;
    if (!['trainer', 'admin'].includes(role)) throw new ApiError(403, 'FORBIDDEN', 'Only a trainer or an administrator sees batch results');
    if (batchId === EVERYONE) {
      if (role !== 'admin') throw new ApiError(403, 'FORBIDDEN', 'Only an administrator sees every student’s results.');
      return { id: EVERYONE, name: 'Every student', students: null };
    }
    if (!UUID.test(batchId)) throw new ApiError(404, 'BATCH_NOT_FOUND', 'That batch was not found.');
    if (role === 'trainer') {
      const scope = await auth(`/internal/scope/${encodeURIComponent(userId)}`).catch(unavailable('list of your batches'));
      if (!scope.batchIds.includes(batchId)) throw new ApiError(403, 'NOT_YOUR_BATCH', 'You see the results of your own batches only.');
    }
    const missing = (e) => (e.status === 404 ? Promise.reject(new ApiError(404, 'BATCH_NOT_FOUND', 'That batch was not found.')) : unavailable('batch')(e));
    const [{ batch }, { students }] = await Promise.all([auth(`/internal/batches/${batchId}`).catch(missing), auth(`/internal/batches/${batchId}/students`).catch(missing)]);
    return { id: batchId, name: `${batch.collegeName} · ${batch.name}`, students };
  }

  // The tests this group has been given, or has taken.
  router.get('/batch-results/:batchId', requireUser, asyncHandler(async (req, res) => {
    const group = await groupFor(req);
    const ids = group.students?.map((s) => s.userId) ?? null;
    const rows = (await pool.query(
      `SELECT t.id, t.title, t.type, t.status,
              count(DISTINCT a.user_id) FILTER (WHERE a.status = 'finished')::int AS taken,
              count(DISTINCT a.user_id) FILTER (WHERE a.status = 'in_progress')::int AS writing, max(a.finished_at) AS "lastFinishedAt"
       FROM tests t LEFT JOIN attempts a ON a.test_id = t.id AND ($2::uuid[] IS NULL OR a.user_id = ANY($2))
       WHERE t.status <> 'draft' AND (a.id IS NOT NULL OR EXISTS (SELECT 1 FROM test_openings o WHERE o.test_id = t.id AND ($1::uuid IS NULL OR o.batch_id = $1 OR o.batch_id IS NULL)))
       GROUP BY t.id ORDER BY max(a.finished_at) DESC NULLS LAST, t.title`, [group.id === EVERYONE ? null : group.id, ids])).rows;
    res.json({ batch: { id: group.id, name: group.name }, students: ids?.length ?? null, tests: rows });
  }));

  async function report(req) {
    const group = await groupFor(req);
    const { testId } = req.params;
    const test = UUID.test(testId) && (await pool.query("SELECT * FROM tests WHERE id = $1 AND status <> 'draft'", [testId])).rows[0];
    if (!test) throw new ApiError(404, 'TEST_NOT_FOUND', 'That test was not found.');
    const ids = group.students?.map((s) => s.userId) ?? null;
    const attempts = (await pool.query('SELECT * FROM attempts WHERE test_id = $1 AND ($2::uuid[] IS NULL OR user_id = ANY($2)) ORDER BY attempt_no', [test.id, ids])).rows;
    const people = group.students ?? (await auth('/internal/students', { method: 'POST', body: { ids: [...new Set(attempts.map((a) => a.user_id))] } }).catch(unavailable('list of students'))).students;

    // Each student's latest finished attempt is the one reported, as the student sees it.
    const shown = new Map(), count = new Map(), writing = new Set();
    for (const a of attempts) {
      count.set(a.user_id, a.attempt_no);
      if (a.status === 'finished') shown.set(a.user_id, a); else writing.add(a.user_id);
    }
    const chosen = [...shown.values()].map((a) => a.id);
    const [answerRows, eventRows] = await Promise.all([
      pool.query('SELECT attempt_id, question_id, option_key FROM attempt_answers WHERE attempt_id = ANY($1::uuid[])', [chosen]),
      pool.query(`SELECT attempt_id, count(*) FILTER (WHERE kind = 'left')::int AS leaves, coalesce(sum(seconds) FILTER (WHERE kind = 'left'), 0)::int AS "awaySeconds",
                         count(*) FILTER (WHERE kind = 'fullscreen_exit')::int AS "fullscreenExits" FROM attempt_events WHERE attempt_id = ANY($1::uuid[]) GROUP BY attempt_id`, [chosen]),
    ]);
    const chose = new Map(answerRows.rows.map((r) => [`${r.attempt_id}:${r.question_id}`, r.option_key]));
    const events = new Map(eventRows.rows.map((r) => [r.attempt_id, r]));
    const answers = [...shown.values()].flatMap((a) => a.result.items.map((i) => ({ userId: a.user_id, questionId: i.questionId, topicSlug: i.topicSlug, correct: i.correct, seconds: i.seconds, optionKey: chose.get(`${a.id}:${i.questionId}`) ?? null })));

    const [questions, roadmap] = await Promise.all([
      pool.query('SELECT id, stem, context, topic_slug AS "topicSlug", level, correct_key AS "correctKey", options FROM questions WHERE id = ANY($1::uuid[])', [[...new Set(answers.map((a) => a.questionId))]]),
      callInternal(CONTENT_URL, '/internal/v1/roadmap').catch((e) => { console.warn(`[assessment] roadmap unavailable: ${e.message}`); return { topics: [] }; }),
    ]);
    const names = new Map(roadmap.topics.map((t) => [t.slug, t.name]));
    const map = R.heatMap(answers);
    const asked = new Map(questions.rows.map((q) => [q.id, q]));
    const students = R.rank(people.map((p) => {
      const a = shown.get(p.userId);
      const base = { userId: p.userId, name: p.name, rollNumber: p.rollNumber, status: a ? 'finished' : writing.has(p.userId) ? 'running' : 'not_taken', attempts: count.get(p.userId) ?? 0, topics: map.byStudent.get(p.userId) ?? {} };
      if (!a) return base;
      const r = a.result, e = events.get(a.id);
      return { ...base, ...r.score, minutes: r.minutes, attempt: a.attempt_no, timedOut: r.timedOut.length > 0, finishedAt: a.finished_at,
        leaves: e?.leaves ?? 0, awaySeconds: e?.awaySeconds ?? 0, fullscreenExits: e?.fullscreenExits ?? 0 };
    }));
    return {
      test: { id: test.id, title: test.title, type: test.type, negative: Number(test.negative) }, batch: { id: group.id, name: group.name }, generatedAt: new Date().toISOString(),
      summary: R.summary(students), students,
      topics: map.topics.map((t) => ({ ...t, name: names.get(t.slug) ?? t.slug })),
      questions: R.questionStats(answers, asked).map(({ topicSlug, ...q }) => ({ ...q, context: asked.get(q.id).context, topic: names.get(topicSlug) ?? topicSlug })),
    };
  }

  router.get('/batch-results/:batchId/tests/:testId', requireUser, asyncHandler(async (req, res) => res.json(await report(req))));
  router.get('/batch-results/:batchId/tests/:testId/export', requireUser, asyncHandler(async (req, res) => {
    const r = await report(req);
    const plain = (s) => s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'results';
    const file = await workbook(r);
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${plain(r.test.title)}-${plain(r.batch.name)}.xlsx"`, 'Cache-Control': 'no-store' });
    res.send(file);
  }));

  return router;
};
