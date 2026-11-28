// Practice sessions: one topic (PC-01..05), mixed spaced review (R-13, LP-08/09), my mistakes (PC-06), contrast sets (MC-04)
// and the daily warm-up from foundation skills (R-08, FD-02).
// Every answer also updates the mistake book and remedial lessons; finishing tells analytics-progress, topic by topic.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser, callInternal } = require('./lib/common');
const M = require('./lib/mistakes');
const { pickWarmup } = require('./lib/warmup');
const { answeredWhen } = require('./lib/answered');
const { recentMisses } = require('./drills');
const { settingsFor } = require('./lib/studentSettings');

const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const ANALYTICS_URL = process.env.ANALYTICS_URL || 'http://localhost:4007';
const AUTHOR_URL = process.env.AUTHOR_URL || 'http://localhost:4003';
const reportSchema = z.object({ reason: z.enum(['wrong_answer', 'unclear', 'missing_figure', 'other']), note: z.string().trim().max(500).nullable().optional() });
// The student's pace stage for a topic comes from analyticsprogress-service (R-04). If it cannot be reached, practise at Steady.
const FALLBACK_PACE = { stage: 'steady', multiplier: 1.5 };
const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date";
const dayOf = (param) => `(${param}::timestamptz AT TIME ZONE 'Asia/Kolkata')::date`;
const REVIEW_TOPICS = 3, MIX_QUESTIONS = 5, MISTAKE_QUESTIONS = 10, CONTRAST_QUESTIONS = 5;

// level: 1 easy, 2 medium, 3 hard; leave it out for a mix (PC-01).
const startSchema = z.preprocess((v) => (v && typeof v === 'object' && !v.kind ? { ...v, kind: 'topic' } : v), z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('topic'), topicSlug: z.string().min(1), count: z.coerce.number().int().min(1).max(30).default(10), level: z.coerce.number().int().min(1).max(3).nullable().optional() }),
  z.object({ kind: z.literal('review') }),
  z.object({ kind: z.literal('mistakes') }),
  z.object({ kind: z.literal('warmup') }),
  z.object({ kind: z.literal('contrast'), remedialId: z.string().uuid() }),
]));
// answeredAt: only for an answer given without a connection and sent later (R-16).
const answerSchema = z.object({ questionId: z.string().uuid(), optionKey: z.enum(['A', 'B', 'C', 'D', 'E']), sure: z.boolean(), seconds: z.coerce.number().int().min(0).max(3600), answeredAt: z.string().datetime().optional() });

const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length ? (a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2)) : 0; };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

module.exports = (pool) => {
  const router = express.Router();

  const topicOf = (slug) => callInternal(CONTENT_URL, `/internal/topics/${encodeURIComponent(slug)}`).then((r) => r.topic)
    .catch((e) => { throw e.status === 404 ? new ApiError(404, 'TOPIC_NOT_FOUND', 'Topic not found') : e; });
  const paceOf = (userId, slug) => callInternal(ANALYTICS_URL, `/internal/v1/pace/${userId}/${encodeURIComponent(slug)}`)
    .catch((e) => { console.error('[quizpractice] pace stage unavailable, using Steady:', e.message); return FALLBACK_PACE; });
  const activeIn = async (slugs, limit, level = null) => (await pool.query(
    'SELECT id, topic_slug AS "topicSlug" FROM questions WHERE topic_slug = ANY($1) AND active AND ($3::int IS NULL OR level = $3) ORDER BY random() LIMIT $2', [slugs, limit, level])).rows;

  // ---- what goes into each kind of session ----
  async function topicSession(userId, b) {
    const topic = await topicOf(b.topicSlug);
    const gate = await callInternal(ANALYTICS_URL, `/internal/unlock?userId=${userId}&topic=${encodeURIComponent(b.topicSlug)}`);
    if (!gate.unlocked) throw new ApiError(423, 'TOPIC_LOCKED', 'This topic opens after you practise the topics it needs.');
    const qs = await activeIn([b.topicSlug], b.count, b.level ?? null);
    if (!qs.length) throw new ApiError(409, 'NO_QUESTIONS', b.level ? 'There are no practice questions at this level yet.' : 'There are no practice questions for this topic yet.');
    const pace = await paceOf(userId, b.topicSlug);
    return { topicSlug: b.topicSlug, ids: qs.map((q) => q.id), pace: pace.stage, target: topic.targetSeconds, limit: Math.round(topic.targetSeconds * pace.multiplier), plan: {} };
  }

  // Timed at each topic's own pace stage (no timer on Learning).
  async function timedPlan(userId, questions) {
    const limits = {}, stages = {};
    for (const slug of new Set(questions.map((q) => q.topicSlug))) {
      const [topic, pace] = await Promise.all([topicOf(slug), paceOf(userId, slug)]);
      stages[slug] = pace.stage;
      for (const q of questions.filter((x) => x.topicSlug === slug)) limits[q.id] = pace.stage === 'learning' ? null : Math.round(topic.targetSeconds * pace.multiplier);
    }
    return { limits, stages };
  }

  async function reviewSession(userId, cfg) {
    const data = await callInternal(ANALYTICS_URL, `/internal/v1/reviews/${userId}`);
    const picked = [], reviewTopics = [];
    for (const r of data.due) {
      if (reviewTopics.length >= REVIEW_TOPICS) break;
      const qs = await activeIn([r.topicSlug], cfg.reviewSize);
      if (qs.length) { picked.push(...qs); reviewTopics.push(r.topicSlug); }
    }
    // LP-09: with three mastered topics in a track, mix in questions from them so the student has to recognise the method.
    const mix = data.mix.filter((s) => !reviewTopics.includes(s));
    if (mix.length) picked.push(...await activeIn(mix, MIX_QUESTIONS));
    if (!picked.length) throw new ApiError(409, 'NOTHING_DUE', 'Nothing is due for review today.');
    shuffle(picked);
    return { topicSlug: 'mixed', ids: picked.map((q) => q.id), pace: 'steady', target: 0, limit: 0, plan: { ...await timedPlan(userId, picked), reviewTopics } };
  }

  // Mostly the weak foundation skills (analytics weighs them), questions not answered today first; timed at each topic's pace.
  async function warmupSession(userId) {
    const w = await callInternal(ANALYTICS_URL, `/internal/v1/warmup/${userId}`, { timeoutMs: 6000 });
    const rows = (await pool.query(
      `SELECT q.id, q.topic_slug AS "topicSlug" FROM questions q WHERE q.active AND q.topic_slug = ANY($2)
       ORDER BY EXISTS (SELECT 1 FROM session_answers a JOIN practice_sessions s ON s.id = a.session_id
                        WHERE s.user_id = $1 AND a.question_id = q.id AND (a.created_at AT TIME ZONE 'Asia/Kolkata')::date = ${TODAY}), random()`,
      [userId, w.topics.map((t) => t.slug)])).rows;
    const pools = new Map();
    for (const q of rows) pools.set(q.topicSlug, [...(pools.get(q.topicSlug) ?? []), q.id]);
    // A skill missed in a recent sprint gets more room (up to double).
    const missed = await recentMisses(pool, userId);
    const skills = w.topics.map((t) => ({ ...t, weight: t.weight * (1 + Math.min(1, (missed.get(t.slug) ?? 0) / 5)) }));
    const picked = pickWarmup(skills, pools, w.count);
    if (!picked.length) throw new ApiError(409, 'NO_QUESTIONS', 'There are no warm-up questions yet.');
    shuffle(picked);
    return { topicSlug: 'mixed', ids: picked.map((q) => q.id), pace: 'steady', target: 0, limit: 0, plan: await timedPlan(userId, picked) };
  }

  async function mistakeSession(userId) {
    // A question replaced by a newer approved version comes back in its new wording; a withdrawn one is skipped.
    const rows = (await pool.query(
      `SELECT x.id, x.topic_slug AS "topicSlug" FROM mistake_book b JOIN questions q ON q.id = b.question_id
       JOIN LATERAL (SELECT id, topic_slug FROM questions n WHERE n.active AND (n.id = q.id OR (q.external_id IS NOT NULL AND n.external_id = q.external_id)) LIMIT 1) x ON true
       WHERE b.user_id = $1 AND b.cleared_at IS NULL AND b.due_on <= ${TODAY} ORDER BY b.due_on, b.last_wrong_at LIMIT $2`, [userId, MISTAKE_QUESTIONS])).rows;
    if (!rows.length) throw new ApiError(409, 'NOTHING_DUE', 'No mistakes are due today.');
    shuffle(rows);
    // No timer: the point is to get these right.
    return { topicSlug: 'mixed', ids: rows.map((q) => q.id), pace: 'learning', target: 0, limit: 0, plan: { limits: {}, stages: {} } };
  }

  async function contrastSession(userId, remedialId) {
    const r = (await pool.query("SELECT code, topic_slug FROM remedials WHERE id = $1 AND user_id = $2 AND status = 'open'", [remedialId, userId])).rows[0];
    if (!r) throw new ApiError(404, 'REMEDIAL_NOT_FOUND', 'That lesson is no longer waiting for you.');
    // Questions where this mistake is possible, those not answered in the last day first. Only from topics the student has
    // already practised, so a contrast set never leads into a topic that is still closed to them.
    const rows = (await pool.query(
      `SELECT q.id, q.topic_slug AS "topicSlug" FROM questions q
       WHERE q.active AND EXISTS (SELECT 1 FROM jsonb_array_elements(q.options) o WHERE o->>'mistake' = $2)
         AND (q.topic_slug = $4 OR q.topic_slug IN (SELECT q2.topic_slug FROM session_answers a2 JOIN practice_sessions s2 ON s2.id = a2.session_id JOIN questions q2 ON q2.id = a2.question_id WHERE s2.user_id = $1))
       ORDER BY EXISTS (SELECT 1 FROM session_answers a JOIN practice_sessions s ON s.id = a.session_id WHERE s.user_id = $1 AND a.question_id = q.id AND a.created_at > now() - interval '1 day'), random()
       LIMIT $3`, [userId, r.code, CONTRAST_QUESTIONS, r.topic_slug])).rows;
    if (!rows.length) throw new ApiError(409, 'NO_QUESTIONS', 'There are no contrast questions for this mistake yet.');
    return { topicSlug: 'mixed', ids: rows.map((q) => q.id), pace: 'learning', target: 0, limit: 0, plan: { limits: {}, stages: {}, code: r.code } };
  }

  router.post('/practice/sessions', requireUser, asyncHandler(async (req, res) => {
    const b = startSchema.parse(req.body);
    const uid = req.user.id;
    const s = b.kind === 'topic' ? await topicSession(uid, b)
      : b.kind === 'review' ? await reviewSession(uid, await settingsFor(uid))
        : b.kind === 'mistakes' ? await mistakeSession(uid)
          : b.kind === 'warmup' ? await warmupSession(uid)
          : await contrastSession(uid, b.remedialId);
    const { rows } = await pool.query(
      `INSERT INTO practice_sessions (user_id, topic_slug, pace, target_seconds, limit_seconds, question_ids, kind, plan)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [uid, s.topicSlug, s.pace, s.target, s.limit, s.ids, b.kind, JSON.stringify(s.plan)]);
    res.status(201).json(await sessionView(rows[0].id, uid));
  }));

  async function ownSession(id, userId, db = pool, lock = false) {
    const s = (await db.query(`SELECT * FROM practice_sessions WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
    if (!s || s.user_id !== userId) throw new ApiError(404, 'SESSION_NOT_FOUND', 'Practice session not found');
    return s;
  }
  // Seconds allowed for a question in this session; null means no timer (the Learning stage, mistakes and contrast sets).
  const limitFor = (s, qid) => (s.kind === 'topic' ? (s.pace === 'learning' ? null : s.limit_seconds) : s.plan.limits?.[qid] ?? null);

  // Questions without the answers, plus whatever has been answered so far (so a refresh can resume).
  async function sessionView(id, userId) {
    const s = await ownSession(id, userId);
    const qs = (await pool.query('SELECT id, topic_slug AS "topicSlug", stem, options, level, hint FROM questions WHERE id = ANY($1)', [s.question_ids])).rows;
    const byId = new Map(qs.map((x) => [x.id, x]));
    const answers = (await pool.query('SELECT question_id, option_key, correct, sure, seconds, mistake_code FROM session_answers WHERE session_id = $1', [id])).rows;
    return {
      session: { id: s.id, kind: s.kind, topicSlug: s.topic_slug, pace: s.pace, targetSeconds: s.target_seconds, limitSeconds: s.limit_seconds, total: s.question_ids.length, completed: !!s.completed_at },
      questions: s.question_ids.map((qid, i) => {
        const q = byId.get(qid);
        return { id: qid, no: i + 1, topicSlug: q.topicSlug, stem: q.stem, level: q.level, hint: q.hint, limitSeconds: limitFor(s, qid), options: q.options.map(({ key, text }) => ({ key, text })) };
      }),
      answers: answers.map((a) => ({ questionId: a.question_id, optionKey: a.option_key, correct: a.correct, sure: a.sure, seconds: a.seconds })),
    };
  }
  router.get('/practice/sessions/:id', requireUser, asyncHandler(async (req, res) => res.json(await sessionView(req.params.id, req.user.id))));

  // A session with its answer key, kept on the phone so practice goes on without a connection (R-16; wireframes L7-S3, L5-S1).
  // The server still marks every answer itself when it arrives.
  router.get('/practice/sessions/:id/pack', requireUser, asyncHandler(async (req, res) => {
    const view = await sessionView(req.params.id, req.user.id);
    const rows = (await pool.query('SELECT id, correct_key, options, solution, shortcut FROM questions WHERE id = ANY($1)', [view.questions.map((q) => q.id)])).rows;
    const codes = [...new Set(rows.flatMap((q) => q.options.map((o) => o.mistake)).filter(Boolean))];
    const titles = new Map((await pool.query('SELECT code, title FROM mistake_codes WHERE code = ANY($1)', [codes])).rows.map((r) => [r.code, r.title]));
    const key = Object.fromEntries(rows.map((q) => [q.id, {
      correctKey: q.correct_key, solution: q.solution, shortcut: q.shortcut,
      mistakes: Object.fromEntries(q.options.filter((o) => o.key !== q.correct_key && o.mistake).map((o) => [o.key, { code: o.mistake, title: titles.get(o.mistake) ?? null, why: o.why ?? null }])),
    }]));
    res.json({ ...view, key });
  }));

  // The mistake book and remedial lessons after one answer. Returns what changed for the student to be told, or null.
  async function learnFrom(db, userId, q, chosenCode, correct, cfg, at) {
    // The day the answer was given, which for an answer held on the phone may be earlier than today.
    const today = (await db.query(`SELECT ${dayOf('$1')}::text AS d`, [at])).rows[0].d;
    // The same question in another approved version shares its place in the book.
    const entry = (await db.query(
      `SELECT question_id, times_wrong AS "timesWrong", step, due_on::text AS "dueOn", (cleared_at IS NOT NULL) AS cleared FROM mistake_book
       WHERE user_id = $1 AND question_id IN (SELECT n.id FROM questions n WHERE n.id = $2 OR ($3::text IS NOT NULL AND n.external_id = $3))
       ORDER BY (question_id = $2) DESC LIMIT 1 FOR UPDATE`, [userId, q.id, q.external_id])).rows[0];
    const next = M.bookAfter(entry, correct, cfg.gaps, today);
    if (next && entry) {
      await db.query(`UPDATE mistake_book SET times_wrong = $3, step = $4, due_on = $5, cleared_at = CASE WHEN $6 THEN now() END,
        mistake_code = CASE WHEN $7 THEN mistake_code ELSE $8 END, last_wrong_at = CASE WHEN $7 THEN last_wrong_at ELSE now() END WHERE user_id = $1 AND question_id = $2`,
      [userId, entry.question_id, next.timesWrong, next.step, next.dueOn, next.cleared, correct, chosenCode]);
    } else if (next) {
      await db.query('INSERT INTO mistake_book (user_id, question_id, topic_slug, mistake_code, due_on) VALUES ($1,$2,$3,$4,$5)', [userId, q.id, q.topic_slug, chosenCode, next.dueOn]);
    }

    const events = [];
    const titleOf = async (code) => (await db.query('SELECT title FROM mistake_codes WHERE code = $1', [code])).rows[0]?.title ?? code;
    const possible = new Set(q.options.map((o) => o.mistake).filter(Boolean));
    const open = (await db.query("SELECT id, code, streak FROM remedials WHERE user_id = $1 AND status = 'open' FOR UPDATE", [userId])).rows;
    for (const r of open) {
      const after = M.remedialAfter(r, { correct, possible: possible.has(r.code) }, cfg.clearStreak);
      if (!after) continue;
      await db.query(`UPDATE remedials SET streak = $2, status = CASE WHEN $3 THEN 'cleared' ELSE 'open' END, cleared_at = CASE WHEN $3 THEN now() END WHERE id = $1`, [r.id, after.streak, after.cleared]);
      if (after.cleared) events.push({ type: 'cleared', id: r.id, code: r.code, title: await titleOf(r.code) });
    }
    // MC-04: the same mistake several times within the window opens its remedial lesson (counting only since it was last cleared).
    if (chosenCode && !open.some((r) => r.code === chosenCode)) {
      const n = (await db.query(
        `SELECT count(*)::int AS n FROM session_answers a JOIN practice_sessions s ON s.id = a.session_id
         WHERE s.user_id = $1 AND a.mistake_code = $2 AND a.created_at > now() - make_interval(days => $3)
           AND a.created_at > coalesce((SELECT max(cleared_at) FROM remedials WHERE user_id = $1 AND code = $2), '-infinity')`, [userId, chosenCode, cfg.windowDays])).rows[0].n;
      if (M.shouldOpen(n, cfg.repeatCount)) {
        const r = (await db.query("INSERT INTO remedials (user_id, code, topic_slug) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id", [userId, chosenCode, q.topic_slug])).rows[0];
        if (r) events.push({ type: 'opened', id: r.id, code: chosenCode, title: await titleOf(chosenCode) });
      }
    }
    return events;
  }

  // ---- Answer one question; the reply shows the right answer and the mistake behind the chosen one ----
  router.post('/practice/sessions/:id/answer', requireUser, asyncHandler(async (req, res) => {
    const b = answerSchema.parse(req.body);
    const cfg = await settingsFor(req.user.id);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`answers:${req.user.id}`]); // one at a time per student
      const s = await ownSession(req.params.id, req.user.id, client, true);
      if (s.completed_at) throw new ApiError(409, 'SESSION_COMPLETED', 'This practice session is finished.');
      const no = s.question_ids.indexOf(b.questionId) + 1;
      if (!no) throw new ApiError(400, 'NOT_IN_SESSION', 'That question is not part of this session.');
      const q = (await client.query('SELECT * FROM questions WHERE id = $1', [b.questionId])).rows[0];
      const chosen = q.options.find((o) => o.key === b.optionKey);
      if (!chosen) throw new ApiError(400, 'NOT_AN_OPTION', 'That is not one of the options.');
      const correct = b.optionKey === q.correct_key;
      const code = correct ? null : chosen.mistake;
      const at = answeredWhen(b.answeredAt, s.started_at);
      const ins = await client.query(
        `INSERT INTO session_answers (session_id, question_id, question_no, option_key, correct, sure, seconds, mistake_code, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`, [s.id, q.id, no, b.optionKey, correct, b.sure, b.seconds, code, at]);
      if (!ins.rowCount) throw new ApiError(409, 'ALREADY_ANSWERED', 'You already answered this question.');

      const events = await learnFrom(client, req.user.id, q, code, correct, cfg, at);
      if (events.length) await client.query("UPDATE practice_sessions SET plan = jsonb_set(plan, '{events}', coalesce(plan->'events', '[]') || $2::jsonb) WHERE id = $1", [s.id, JSON.stringify(events)]);

      let mistake = null;
      if (code) {
        const m = (await client.query('SELECT title FROM mistake_codes WHERE code = $1', [code])).rows[0];
        mistake = { code, title: m?.title, why: chosen.why };
      }
      const answered = (await client.query('SELECT count(*)::int AS n FROM session_answers WHERE session_id = $1', [s.id])).rows[0].n;
      await client.query('COMMIT');
      const limit = limitFor(s, q.id);
      // Without a timer (Learning stage, mistakes, contrast) nothing is ever "over time" (spec 9).
      res.json({ correct, correctKey: q.correct_key, chosenKey: b.optionKey, mistake, solution: q.solution, shortcut: q.shortcut, answered, total: s.question_ids.length,
        overTime: limit !== null && b.seconds > limit, remedials: events });
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
  }));

  // ---- Finish: summary for the results screen, and tell analyticsprogress so topic status and reviews can move ----
  router.post('/practice/sessions/:id/complete', requireUser, asyncHandler(async (req, res) => {
    const s = await ownSession(req.params.id, req.user.id);
    if (s.result) return res.json(s.result); // already finished: same answer again

    const answers = (await pool.query(
      `SELECT a.question_no, a.correct, a.sure, a.seconds, a.mistake_code, a.created_at, m.title AS mistake_title, q.level, q.topic_slug
       FROM session_answers a JOIN questions q ON q.id = a.question_id LEFT JOIN mistake_codes m ON m.code = a.mistake_code
       WHERE a.session_id = $1 ORDER BY a.question_no`, [s.id])).rows;
    if (!answers.length) throw new ApiError(409, 'NOTHING_ANSWERED', 'Answer at least one question first.');

    const correct = answers.filter((a) => a.correct).length;
    const totalSeconds = answers.reduce((n, a) => n + a.seconds, 0);
    const sureWrong = answers.filter((a) => a.sure && !a.correct).map((a) => ({ questionNo: a.question_no, mistake: a.mistake_title || 'a wrong answer you were sure about' }));
    const slugs = s.kind === 'topic' ? [s.topic_slug] : [...new Set(answers.map((a) => a.topic_slug))];
    const counts = new Map((await pool.query('SELECT topic_slug, count(*)::int AS n FROM questions WHERE active AND topic_slug = ANY($1) GROUP BY topic_slug', [slugs])).rows.map((r) => [r.topic_slug, r.n]));

    // The session is only marked finished once progress is recorded: if the progress service is unavailable the student can finish again,
    // instead of losing the answers from their mastery record. Recording is safe to repeat (one row per session and question).
    const topics = [];
    for (const slug of slugs) {
      const mine = s.kind === 'topic' ? answers : answers.filter((a) => a.topic_slug === slug);
      try {
        const progress = await callInternal(ANALYTICS_URL, '/internal/practice-completed', {
          method: 'POST', timeoutMs: 8000,
          body: {
            userId: req.user.id, topicSlug: slug, sessionId: s.id, kind: s.kind, pace: s.kind === 'topic' ? s.pace : s.plan.stages?.[slug] ?? 'learning', topicQuestions: counts.get(slug) ?? 0,
            // Only topic practice and review sessions can count as a topic's spaced review: working through old mistakes does not.
            reviewable: s.kind === 'topic' || (s.kind === 'review' && (s.plan.reviewTopics ?? []).includes(slug)),
            answers: mine.map((a) => ({ questionNo: a.question_no, correct: a.correct, sure: a.sure, seconds: a.seconds, level: a.level, mistakeCode: a.mistake_code, mistakeTitle: a.mistake_title, answeredAt: a.created_at.toISOString() })),
          },
        });
        topics.push({ slug, correct: mine.filter((a) => a.correct).length, answered: mine.length, progress });
      } catch (e) {
        console.error('[quizpractice] could not record progress:', e.message);
        throw new ApiError(503, 'PROGRESS_UNAVAILABLE', 'Your answers are saved, but your progress could not be updated. Try finishing again in a moment.');
      }
    }

    const result = {
      sessionId: s.id, kind: s.kind, topicSlug: s.topic_slug, pace: s.pace, correct, total: s.question_ids.length, answered: answers.length,
      minutes: Math.max(1, Math.round(totalSeconds / 60)), medianSeconds: median(answers.map((a) => a.seconds)),
      limitSeconds: s.limit_seconds, targetSeconds: s.target_seconds, sureWrong,
      progress: s.kind === 'topic' ? topics[0].progress : null, topics,
      remedials: s.plan.events ?? [],   // lessons opened or cleared while answering
    };
    await pool.query('UPDATE practice_sessions SET completed_at = now(), result = $2 WHERE id = $1', [s.id, result]);
    res.json(result);
  }));

  // ---- Report a problem with a question (RA-04): only one the student was actually asked ----
  router.post('/practice/sessions/:id/questions/:questionId/report', requireUser, asyncHandler(async (req, res) => {
    const b = reportSchema.parse(req.body);
    const s = await ownSession(req.params.id, req.user.id);
    if (!s.question_ids.includes(req.params.questionId)) throw new ApiError(400, 'NOT_IN_SESSION', 'That question is not part of this session.');
    const q = (await pool.query('SELECT * FROM questions WHERE id = $1', [req.params.questionId])).rows[0];
    try {
      await callInternal(AUTHOR_URL, '/internal/reports', { method: 'POST', timeoutMs: 8000, body: {
        questionId: q.id, externalId: q.external_id, topicSlug: q.topic_slug, stem: q.stem, options: q.options.map(({ key, text }) => ({ key, text })), correctKey: q.correct_key,
        reporterId: req.user.id, reason: b.reason, note: b.note || null } });
    } catch (e) {
      console.error('[quizpractice] could not send a report:', e.message);
      throw new ApiError(503, 'REPORT_FAILED', 'Your report could not be sent just now. Please try again in a moment.');
    }
    res.status(201).json({ received: true });
  }));

  router.get('/practice/sessions/:id/results', requireUser, asyncHandler(async (req, res) => {
    const s = await ownSession(req.params.id, req.user.id);
    if (!s.result) throw new ApiError(409, 'NOT_FINISHED', 'This session is not finished yet.');
    res.json(s.result);
  }));

  return router;
};
