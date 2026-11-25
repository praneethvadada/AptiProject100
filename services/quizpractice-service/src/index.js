const express = require('express');
const { z } = require('zod');
const { migrateWithRetry } = require('./migrate');
const { ApiError, asyncHandler, makePool, requireUser, callInternal, errorHandler } = require('./lib/common');

const SERVICE_NAME = process.env.SERVICE_NAME || 'quizpractice-service';
const PORT = Number(process.env.PORT || 4004);
const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const ANALYTICS_URL = process.env.ANALYTICS_URL || 'http://localhost:4007';
const pool = makePool('quizpractice_db');

// The student's pace stage for a topic comes from analyticsprogress-service (R-04). If it cannot be reached, practise at Steady.
const FALLBACK_PACE = { stage: 'steady', multiplier: 1.5 };
const DEFAULT_COUNT = 10;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => res.json({ service: SERVICE_NAME, status: 'UP', uptime: process.uptime(), timestamp: new Date().toISOString() }));
app.get('/health/ready', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ service: SERVICE_NAME, status: 'UP', database: 'UP', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ service: SERVICE_NAME, status: 'DOWN', database: 'DOWN', error: err.message, timestamp: new Date().toISOString() });
  }
});

// ---- How many practice questions each topic has (shown on Practice and on "in preparation" topics) ----
app.get('/practice/summary', requireUser, asyncHandler(async (_req, res) => {
  const { rows } = await pool.query('SELECT topic_slug AS "topicSlug", count(*)::int AS "questionCount" FROM questions WHERE active GROUP BY topic_slug');
  res.json({ topics: rows });
}));

// ---- Start a session ----
const startSchema = z.object({ topicSlug: z.string().min(1), count: z.coerce.number().int().min(1).max(30).default(DEFAULT_COUNT) });

app.post('/practice/sessions', requireUser, asyncHandler(async (req, res) => {
  const b = startSchema.parse(req.body);
  const { topic } = await callInternal(CONTENT_URL, `/internal/topics/${encodeURIComponent(b.topicSlug)}`).catch((e) => { throw e.status === 404 ? new ApiError(404, 'TOPIC_NOT_FOUND', 'Topic not found') : e; });
  const gate = await callInternal(ANALYTICS_URL, `/internal/unlock?userId=${req.user.id}&topic=${encodeURIComponent(b.topicSlug)}`);
  if (!gate.unlocked) throw new ApiError(423, 'TOPIC_LOCKED', 'This topic opens after you practise the topics it needs.');

  const qs = (await pool.query('SELECT id FROM questions WHERE topic_slug = $1 AND active ORDER BY random() LIMIT $2', [b.topicSlug, b.count])).rows;
  if (!qs.length) throw new ApiError(409, 'NO_QUESTIONS', 'There are no practice questions for this topic yet.');

  const pace = await callInternal(ANALYTICS_URL, `/internal/v1/pace/${req.user.id}/${encodeURIComponent(b.topicSlug)}`).catch((e) => { console.error('[quizpractice] pace stage unavailable, using Steady:', e.message); return FALLBACK_PACE; });
  const limit = Math.round(topic.targetSeconds * pace.multiplier);
  const { rows } = await pool.query(
    `INSERT INTO practice_sessions (user_id, topic_slug, pace, target_seconds, limit_seconds, question_ids)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, [req.user.id, b.topicSlug, pace.stage, topic.targetSeconds, limit, qs.map((x) => x.id)]);
  res.status(201).json(await sessionView(rows[0].id, req.user.id));
}));

async function ownSession(id, userId) {
  const s = (await pool.query('SELECT * FROM practice_sessions WHERE id = $1', [id])).rows[0];
  if (!s || s.user_id !== userId) throw new ApiError(404, 'SESSION_NOT_FOUND', 'Practice session not found');
  return s;
}

// Questions without the answers, plus whatever has been answered so far (so a refresh can resume).
async function sessionView(id, userId) {
  const s = await ownSession(id, userId);
  const qs = (await pool.query('SELECT id, stem, options FROM questions WHERE id = ANY($1)', [s.question_ids])).rows;
  const byId = new Map(qs.map((x) => [x.id, x]));
  const answers = (await pool.query('SELECT question_id, option_key, correct, sure, seconds, mistake_code FROM session_answers WHERE session_id = $1', [id])).rows;
  return {
    session: { id: s.id, topicSlug: s.topic_slug, pace: s.pace, targetSeconds: s.target_seconds, limitSeconds: s.limit_seconds, total: s.question_ids.length, completed: !!s.completed_at },
    questions: s.question_ids.map((qid, i) => ({ id: qid, no: i + 1, stem: byId.get(qid).stem, options: byId.get(qid).options.map(({ key, text }) => ({ key, text })) })),
    answers: answers.map((a) => ({ questionId: a.question_id, optionKey: a.option_key, correct: a.correct, sure: a.sure, seconds: a.seconds })),
  };
}
app.get('/practice/sessions/:id', requireUser, asyncHandler(async (req, res) => res.json(await sessionView(req.params.id, req.user.id))));

// ---- Answer one question; the reply shows the right answer and the mistake behind the chosen one ----
const answerSchema = z.object({ questionId: z.string().uuid(), optionKey: z.enum(['A', 'B', 'C', 'D']), sure: z.boolean(), seconds: z.coerce.number().int().min(0).max(3600) });

app.post('/practice/sessions/:id/answer', requireUser, asyncHandler(async (req, res) => {
  const b = answerSchema.parse(req.body);
  const s = await ownSession(req.params.id, req.user.id);
  if (s.completed_at) throw new ApiError(409, 'SESSION_COMPLETED', 'This practice session is finished.');
  const no = s.question_ids.indexOf(b.questionId) + 1;
  if (!no) throw new ApiError(400, 'NOT_IN_SESSION', 'That question is not part of this session.');
  const q = (await pool.query('SELECT * FROM questions WHERE id = $1', [b.questionId])).rows[0];
  const chosen = q.options.find((o) => o.key === b.optionKey);
  const correct = b.optionKey === q.correct_key;

  const ins = await pool.query(
    `INSERT INTO session_answers (session_id, question_id, question_no, option_key, correct, sure, seconds, mistake_code)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`, [s.id, q.id, no, b.optionKey, correct, b.sure, b.seconds, correct ? null : chosen.mistake]);
  if (!ins.rowCount) throw new ApiError(409, 'ALREADY_ANSWERED', 'You already answered this question.');

  let mistake = null;
  if (!correct && chosen.mistake) {
    const m = (await pool.query('SELECT title FROM mistake_codes WHERE code = $1', [chosen.mistake])).rows[0];
    mistake = { code: chosen.mistake, title: m?.title, why: chosen.why };
  }
  const answered = (await pool.query('SELECT count(*)::int AS n FROM session_answers WHERE session_id = $1', [s.id])).rows[0].n;
  res.json({ correct, correctKey: q.correct_key, chosenKey: b.optionKey, mistake, shortcut: q.shortcut, answered, total: s.question_ids.length, overTime: b.seconds > s.limit_seconds });
}));

// ---- Finish: summary for the results screen, and tell analyticsprogress so topic status can move ----
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length ? (a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2)) : 0; };

app.post('/practice/sessions/:id/complete', requireUser, asyncHandler(async (req, res) => {
  const s = await ownSession(req.params.id, req.user.id);
  if (s.result) return res.json(s.result); // already finished: same answer again

  const answers = (await pool.query(
    `SELECT a.question_no, a.correct, a.sure, a.seconds, a.mistake_code, m.title AS mistake_title, q.level
     FROM session_answers a JOIN questions q ON q.id = a.question_id LEFT JOIN mistake_codes m ON m.code = a.mistake_code
     WHERE a.session_id = $1 ORDER BY a.question_no`, [s.id])).rows;
  if (!answers.length) throw new ApiError(409, 'NOTHING_ANSWERED', 'Answer at least one question first.');

  const correct = answers.filter((a) => a.correct).length;
  const totalSeconds = answers.reduce((n, a) => n + a.seconds, 0);
  const sureWrong = answers.filter((a) => a.sure && !a.correct).map((a) => ({ questionNo: a.question_no, mistake: a.mistake_title || 'a wrong answer you were sure about' }));

  let progress = null;
  try {
    progress = await callInternal(ANALYTICS_URL, '/internal/practice-completed', {
      method: 'POST',
      body: { userId: req.user.id, topicSlug: s.topic_slug, sessionId: s.id, pace: s.pace, answers: answers.map((a) => ({ questionNo: a.question_no, correct: a.correct, sure: a.sure, seconds: a.seconds, level: a.level, mistakeCode: a.mistake_code, mistakeTitle: a.mistake_title })) },
    });
  } catch (e) { console.error('[quizpractice] could not record progress:', e.message); }

  const result = {
    sessionId: s.id, topicSlug: s.topic_slug, pace: s.pace, correct, total: s.question_ids.length, answered: answers.length,
    minutes: Math.max(1, Math.round(totalSeconds / 60)), medianSeconds: median(answers.map((a) => a.seconds)),
    limitSeconds: s.limit_seconds, targetSeconds: s.target_seconds, sureWrong, progress,
  };
  await pool.query('UPDATE practice_sessions SET completed_at = now(), result = $2 WHERE id = $1', [s.id, result]);
  res.json(result);
}));

app.get('/practice/sessions/:id/results', requireUser, asyncHandler(async (req, res) => {
  const s = await ownSession(req.params.id, req.user.id);
  if (!s.result) throw new ApiError(409, 'NOT_FINISHED', 'This session is not finished yet.');
  res.json(s.result);
}));

app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));
app.use(errorHandler);

async function start() {
  if (process.env.RUN_MIGRATIONS !== 'false') await migrateWithRetry();
  app.listen(PORT, () => console.log(`[${SERVICE_NAME}] listening on :${PORT}`));
}
start().catch((err) => { console.error(`[${SERVICE_NAME}] failed to start:`, err); process.exit(1); });
