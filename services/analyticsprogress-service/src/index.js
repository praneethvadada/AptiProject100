const express = require('express');
const { z } = require('zod');
const { migrateWithRetry } = require('./migrate');
const { ApiError, asyncHandler, makePool, requireUser, requireInternal, errorHandler } = require('./lib/common');
const P = require('./lib/progress');
const M = require('./lib/mastery');
const R = require('./lib/reviews');
const PACE = require('./lib/pace');
const { getSettings } = require('./lib/config');
const { scopeOf } = require('./lib/scope');

const SERVICE_NAME = process.env.SERVICE_NAME || 'analyticsprogress-service';
const PORT = Number(process.env.PORT || 4007);
const pool = makePool('analyticsprogress_db');

async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
  finally { c.release(); }
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.use(require('./v1'));
app.use(require('./openings')(pool)); // R-05: trainers open topics early, with a reason
const plans = require('./plan')(pool);   // R-07: placement from the baseline, and the study plan
app.use(plans.router);
app.use(require('./today')(pool, plans)); // R-08: the daily plan
const speeds = require('./speed')(pool);  // R-14: the speed report
app.use(speeds.router);
app.use(require('./dashboard')(pool, plans, speeds)); // R-15: the student's progress page

app.get('/health', (_req, res) => res.json({ service: SERVICE_NAME, status: 'UP', uptime: process.uptime(), timestamp: new Date().toISOString() }));
app.get('/health/ready', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ service: SERVICE_NAME, status: 'UP', database: 'UP', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ service: SERVICE_NAME, status: 'DOWN', database: 'DOWN', error: err.message, timestamp: new Date().toISOString() });
  }
});

const topicOr404 = (topics, slug) => {
  const t = topics.find((x) => x.slug === slug);
  if (!t) throw new ApiError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
  return t;
};

// ---------- Progress for the Constellation ----------
app.get('/progress', requireUser, asyncHandler(async (req, res) => {
  const [topics, cfg] = await Promise.all([P.getTopics(), getSettings(req.user.id)]);
  const states = await P.statesFor(pool, req.user.id, topics, { cfg });
  const level = cfg.unlock.requiredLevel;
  const out = topics.map((t) => {
    const s = states.get(t.slug);
    const p = s.p;
    return { slug: t.slug, status: s.status, locked: s.locked, lock: P.lockView(topics, states, t.slug, level), answered: p?.answers_total ?? 0, correct: p?.answers_correct ?? 0, lessonChunksViewed: p?.lesson_chunks_viewed ?? 0, lessonCompleted: p?.lesson_completed ?? false };
  });
  const current = pickCurrent(topics, states);
  res.json({
    topics: out, total: topics.length, mastered: out.filter((t) => P.rank(t.status) >= P.RANK.mastered).length,
    totalWeeks: Math.max(...topics.map((t) => t.week)), currentWeek: current?.week ?? null, currentTopic: current?.slug ?? null,
  });
}));

app.get('/progress/topics/:slug', requireUser, asyncHandler(async (req, res) => {
  const [topics, cfg] = await Promise.all([P.getTopics(), getSettings(req.user.id)]);
  const t = topicOr404(topics, req.params.slug);
  const states = await P.statesFor(pool, req.user.id, topics, { cfg });
  const s = states.get(t.slug);
  const w = await P.windowStats(pool, req.user.id, t.slug, cfg.mastery.practised.window);
  res.json({
    slug: t.slug, status: s.status, locked: s.locked, lock: P.lockView(topics, states, t.slug, cfg.unlock.requiredLevel), requirement: M.requirementText(cfg), masteredRequirement: M.masteredText(cfg),
    answered: s.p?.answers_total ?? 0, recentAccuracyPercent: Math.round(w.accuracy * 100), recentWindow: w.n,
    lessonChunksViewed: s.p?.lesson_chunks_viewed ?? 0, lessonCompleted: s.p?.lesson_completed ?? false,
    pace: await paceView(pool, req.user.id, t, cfg),
  });
}));

// The student's pace stage for a topic: stage, time limit per question and how far from the next stage.
async function paceView(db, userId, topic, cfg) {
  const cur = await P.getPace(db, userId, topic.slug);
  const answers = await P.answersAtStage(db, userId, topic.slug, cur, cfg.pace.advance.window);
  return {
    stage: cur.stage, label: PACE.label(cur.stage), phrase: PACE.phrase(cur.stage), multiplier: PACE.multiplierOf(cur.stage, cfg), targetSeconds: topic.targetSeconds,
    limitSeconds: PACE.limitSeconds(topic.targetSeconds, cur.stage, cfg), toNext: PACE.progressToNext({ stage: cur.stage, answers }, cfg),
  };
}

// Trainer (or admin) sets a student's pace stage for a topic, with a reason. A trainer is limited to their own batches.
const overrideSchema = z.object({ stage: z.string().refine(PACE.isStage, 'Unknown pace stage'), reason: z.string().trim().min(3, 'Give a reason').max(300) });
app.put('/pace/:userId/:topicSlug', requireUser, asyncHandler(async (req, res) => {
  if (!['trainer', 'admin'].includes(req.user.role)) throw new ApiError(403, 'FORBIDDEN', 'Only a trainer can change a pace stage');
  if (req.user.role === 'trainer') {   // a trainer can only change the pace of a student in one of their own batches
    const [mine, student] = await Promise.all([scopeOf(req.user.id, { fresh: true }), scopeOf(req.params.userId, { fresh: true })]);
    const b = student?.role === 'student' ? student.batchIds?.[0] : null;
    if (!b || !mine?.batchIds?.includes(b)) throw new ApiError(403, 'NOT_YOUR_STUDENT', 'That student is not in one of your batches');
  }
  const b = overrideSchema.parse(req.body);
  const [topics, cfg] = await Promise.all([P.getTopics(), getSettings(req.params.userId)]);
  const t = topicOr404(topics, req.params.topicSlug);
  await tx(async (db) => {
    const cur = await P.getPace(db, req.params.userId, t.slug);
    await db.query(
      `INSERT INTO topic_pace (user_id, topic_slug, stage, stage_since) VALUES ($1,$2,$3, now())
       ON CONFLICT (user_id, topic_slug) DO UPDATE SET stage = $3, stage_since = now(), updated_at = now()`, [req.params.userId, t.slug, b.stage]);
    await db.query(
      "INSERT INTO pace_changes (user_id, topic_slug, from_stage, to_stage, kind, changed_by, reason) VALUES ($1,$2,$3,$4,'trainer',$5,$6)",
      [req.params.userId, t.slug, cur.stage, b.stage, req.user.id, b.reason]);
  });
  res.json(await paceView(pool, req.params.userId, t, cfg));
}));

// Learner has read lesson chunks (called as they move through the lesson).
const lessonSchema = z.object({ topicSlug: z.string().min(1), chunksViewed: z.coerce.number().int().min(1).max(50) });
app.post('/progress/lesson', requireUser, asyncHandler(async (req, res) => {
  const b = lessonSchema.parse(req.body);
  const topics = await P.getTopics();
  const t = topicOr404(topics, b.topicSlug);
  if (t.status !== 'ready') throw new ApiError(409, 'LESSON_NOT_READY', 'This lesson is still being prepared.');
  const out = await tx(async (db) => {
    const states = await P.statesFor(db, req.user.id, topics);
    if (states.get(t.slug).locked) throw new ApiError(423, 'TOPIC_LOCKED', 'This topic opens after you practise the topics it needs.');
    const prev = states.get(t.slug).p?.lesson_chunks_viewed ?? 0;
    const viewed = Math.min(Math.max(prev, b.chunksViewed), t.chunkCount);
    const completed = viewed >= t.chunkCount;
    await db.query(
      `INSERT INTO topic_progress (user_id, topic_slug, status, lesson_chunks_viewed, lesson_completed) VALUES ($1,$2,'learning',$3,$4)
       ON CONFLICT (user_id, topic_slug) DO UPDATE SET lesson_chunks_viewed = $3, lesson_completed = $4,
         status = CASE WHEN topic_progress.status = 'not_started' THEN 'learning' ELSE topic_progress.status END, updated_at = now()`,
      [req.user.id, t.slug, viewed, completed]);
    if (viewed > prev) { await P.addActivity(db, req.user.id, 'lesson', t.slug, viewed - prev); await P.touchStreak(db, req.user.id); }
    return { chunksViewed: viewed, lessonCompleted: completed };
  });
  res.json(out);
}));

// ---------- Home: today's plan, streak, next topics ----------
// What to work on now: a topic already being learnt, else the first open topic that has a lesson ready.
function pickCurrent(topics, states) {
  const open = (t) => !states.get(t.slug).locked && states.get(t.slug).status === 'not_started';
  return topics.find((t) => states.get(t.slug).status === 'learning')
    || topics.find((t) => open(t) && t.status === 'ready')
    || topics.find(open) || null;
}

app.get('/home', requireUser, asyncHandler(async (req, res) => {
  const uid = req.user.id;
  const topics = await P.getTopics();
  const cfg = await getSettings(uid);
  const progress = await P.loadStates(pool, uid);
  const states = await P.statesFor(pool, uid, topics, { cfg, progress });
  const current = pickCurrent(topics, states);
  const totalWeeks = Math.max(...topics.map((t) => t.week));
  const masteredCount = [...states.values()].filter((s) => P.rank(s.status) >= P.RANK.mastered).length;

  const act = (await pool.query(`SELECT kind, topic_slug, n FROM activity WHERE user_id = $1 AND day = ${P.TODAY}`, [uid])).rows;
  const did = (kind, slug) => act.find((a) => a.kind === kind && a.topic_slug === slug)?.n ?? 0;
  const streak = (await pool.query(`SELECT current, longest, (last_day >= ${P.TODAY} - 1) AS alive FROM streaks WHERE user_id = $1`, [uid])).rows[0];
  const lastMastered = (await pool.query("SELECT topic_slug FROM topic_progress WHERE user_id = $1 AND status IN ('mastered','retained') ORDER BY updated_at DESC LIMIT 1", [uid])).rows[0];
  const mistakeRow = (await pool.query('SELECT topic_slug, mistake_title FROM answer_log WHERE user_id = $1 AND NOT correct AND mistake_title IS NOT NULL ORDER BY id DESC LIMIT 1', [uid])).rows[0];

  const plan = [];
  let mission = null;
  if (current) {
    const pace = await paceView(pool, uid, current, cfg);
    const p = progress.get(current.slug);
    const viewed = p?.lesson_chunks_viewed ?? 0;
    const C = current.chunkCount;
    const lessonDone = did('lesson', current.slug) >= 2 || !!p?.lesson_completed;
    if (current.status === 'ready' && (!p?.lesson_completed || did('lesson', current.slug) > 0)) {
      const a = Math.min(viewed + 1, C), b = Math.min(viewed + 2, C);
      plan.push({ id: 'learn', type: 'learn', topicSlug: current.slug, minutes: 12, done: lessonDone, link: `/app/topic/${current.slug}/lesson`,
        label: lessonDone ? `Learn: ${current.name}` : `Learn: ${current.name}, ${a === b ? `chunk ${a}` : `chunks ${a} and ${b}`}` });
    }
    plan.push({ id: 'practise', type: 'practise', topicSlug: current.slug, minutes: 12, done: did('practice', current.slug) >= 1, link: `/app/practice/start/${current.slug}`, label: `Practise: ${current.name}, 10 questions` });
    const next = plan.find((i) => !i.done);
    if (next?.type === 'learn') {
      const n = Math.min(2, C - viewed);
      mission = { type: 'learn', topicSlug: current.slug, link: next.link, title: `${current.name}: ${(current.chunkTitles[viewed] || 'lesson').toLowerCase()}`,
        text: `${n === 1 ? 'One concept chunk' : 'Two concept chunks'}, then 10 questions at ${pace.phrase}. About 30 minutes.` };
    } else if (next) {
      mission = { type: 'practise', topicSlug: current.slug, link: next.link, title: `${current.name}: practice`, text: `10 questions at ${pace.phrase}. About 12 minutes.` };
    }
  }

  const weekTopics = topics.filter((t) => t.week === (current?.week ?? totalWeeks));
  const weekPractised = weekTopics.filter((t) => P.rank(states.get(t.slug).status) >= P.RANK.practised).length;
  const idx = current ? topics.indexOf(current) : -1;
  const upcoming = idx < 0 ? [] : [current, ...topics.slice(idx + 1).filter((t) => P.rank(states.get(t.slug).status) < P.RANK.mastered).slice(0, 2)];
  const name = (slug) => topics.find((t) => t.slug === slug)?.name;

  res.json({
    week: current?.week ?? totalWeeks, totalWeeks,
    currentTopic: current ? { slug: current.slug, name: current.name } : null,
    recentlyMastered: lastMastered ? name(lastMastered.topic_slug) : null,
    mission, plan, planDone: plan.filter((i) => i.done).length, planTotal: plan.length,
    streak: { current: streak?.alive ? streak.current : 0, longest: streak?.longest ?? 0 },
    mistake: mistakeRow ? { topicSlug: mistakeRow.topic_slug, topicName: name(mistakeRow.topic_slug), text: mistakeRow.mistake_title[0].toUpperCase() + mistakeRow.mistake_title.slice(1) } : null,
    thisWeek: { percent: Math.round((weekPractised / weekTopics.length) * 100), practised: weekPractised, topics: weekTopics.length, mastered: masteredCount, totalTopics: topics.length },
    next: upcoming.map((t) => ({ slug: t.slug, name: t.name, status: states.get(t.slug).status, locked: states.get(t.slug).locked })),
  });
}));

// ---------- Internal (service-to-service only; the gateway never forwards /internal) ----------
app.get('/internal/unlock', requireInternal, asyncHandler(async (req, res) => {
  const topics = await P.getTopics();
  const t = topicOr404(topics, String(req.query.topic));
  const s = (await P.statesFor(pool, String(req.query.userId), topics)).get(t.slug);
  res.json({ unlocked: !s.locked, openedEarly: !!s.openedEarly });
}));

// Internal: which topics are locked (or opened early) for a student, and why. The gateway adds this to the student app's lesson list.
app.get('/internal/v1/locks/:userId', requireInternal, asyncHandler(async (req, res) => {
  const [topics, cfg] = await Promise.all([P.getTopics(), getSettings(req.params.userId)]);
  const states = await P.statesFor(pool, req.params.userId, topics, { cfg });
  const level = cfg.unlock.requiredLevel;
  const out = {}, statuses = {};
  for (const t of topics) {
    statuses[t.slug] = states.get(t.slug).status;
    const v = P.lockView(topics, states, t.slug, level);
    if (v) out[t.slug] = { locked: states.get(t.slug).locked, ...v };
  }
  res.json({ requiredLevel: level, statuses, topics: out });
}));

// Internal: what is due for review (R-13), and the mastered topics mixed review may draw from (LP-09).
app.get('/internal/v1/reviews/:userId', requireInternal, asyncHandler(async (req, res) => {
  const [topics, cfg] = await Promise.all([P.getTopics(), getSettings(req.params.userId)]);
  const states = await P.statesFor(pool, req.params.userId, topics, { cfg });
  const rows = (await pool.query(`SELECT topic_slug AS "topicSlug", step, due_on::text AS "dueOn", last_passed AS "lastPassed", reviews_done AS "reviewsDone"
    FROM topic_reviews WHERE user_id = $1 ORDER BY due_on, topic_slug`, [req.params.userId])).rows;
  const today = (await pool.query(`SELECT ${P.TODAY}::text AS d`)).rows[0].d;
  const list = rows.filter((r) => topics.some((t) => t.slug === r.topicSlug)).map((r) => ({ ...r, status: states.get(r.topicSlug)?.status ?? 'not_started' }));
  res.json({ today, due: list.filter((r) => r.dueOn <= today), upcoming: list.filter((r) => r.dueOn > today), mix: R.mixTopics(topics, (s) => states.get(s)?.status ?? 'not_started') });
}));

// Internal: a student's pace stage for a topic. quizpractice-service asks this when it starts a session.
app.get('/internal/v1/pace/:userId/:topicSlug', requireInternal, asyncHandler(async (req, res) => {
  const [topics, cfg] = await Promise.all([P.getTopics(), getSettings(req.params.userId)]);
  res.json(await paceView(pool, req.params.userId, topicOr404(topics, req.params.topicSlug), cfg));
}));

const stageEnum = z.enum(['learning', 'steady', 'test', 'exam_ready']);
const doneSchema = z.object({
  userId: z.string().uuid(), topicSlug: z.string(), sessionId: z.string().uuid(),
  pace: stageEnum.default('steady'),
  topicQuestions: z.number().int().min(0).optional(),   // how many questions the topic has, so a small topic can still be reviewed
  kind: z.enum(['topic', 'review', 'mistakes', 'contrast', 'warmup']).default('topic'),   // the kind of session (daily plan, R-08)
  reviewable: z.boolean().default(true),                // false for work on old mistakes: it cannot count as the topic's spaced review
  answers: z.array(z.object({
    questionNo: z.number().int(), correct: z.boolean(), sure: z.boolean(), seconds: z.number().int(),
    level: z.number().int().min(1).max(3).default(1), mistakeCode: z.string().nullable().optional(), mistakeTitle: z.string().nullable().optional(),
    answeredAt: z.string().datetime().optional(),     // when it was given: earlier than now for answers held on the phone (R-16)
  })).min(1),
});

// Sessions at the pace the mastery rule asks for (test pace or faster): one row each, with the IST day and the hard/medium count.
async function sessionsAtTestPace(db, userId, slug, cfg) {
  const rows = (await db.query(
    `SELECT session_id, (min(created_at AT TIME ZONE 'Asia/Kolkata'))::date::text AS day, count(*)::int AS n,
            count(*) FILTER (WHERE correct)::int AS correct, count(*) FILTER (WHERE level >= 2)::int AS "hardMedium"
     FROM answer_log WHERE user_id = $1 AND topic_slug = $2 AND pace = ANY($3)
       AND created_at > coalesce((SELECT demoted_at FROM topic_progress WHERE user_id = $1 AND topic_slug = $2), '-infinity')
     GROUP BY session_id`,
    [userId, slug, M.stagesFrom(cfg.mastery.mastered.minPace)])).rows;
  return rows;
}

app.post('/internal/practice-completed', requireInternal, asyncHandler(async (req, res) => {
  const b = doneSchema.parse(req.body);
  const [topics, cfg] = await Promise.all([P.getTopics(), getSettings(b.userId)]);
  const t = topicOr404(topics, b.topicSlug);
  const result = await tx(async (db) => {
    // One completion at a time per student, so two tabs cannot both move a stage or both pass a review.
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`practice:${b.userId}`]);
    const beforeStates = await P.statesFor(db, b.userId, topics, { cfg });
    const prev = beforeStates.get(t.slug).status;

    let added = 0, correct = 0;
    for (const a of b.answers) {
      const r = await db.query(
        `INSERT INTO answer_log (user_id, topic_slug, session_id, question_no, correct, sure, seconds, mistake_code, mistake_title, pace, level, session_kind, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, LEAST(coalesce($13::timestamptz, now()), now())) ON CONFLICT (session_id, question_no) DO NOTHING`,
        [b.userId, t.slug, b.sessionId, a.questionNo, a.correct, a.sure, a.seconds, a.mistakeCode ?? null, a.mistakeTitle ?? null, b.pace, a.level, b.kind, a.answeredAt ?? null]);
      if (r.rowCount) { added++; if (a.correct) correct++; }
    }
    await db.query(
      `INSERT INTO topic_progress (user_id, topic_slug, status, answers_total, answers_correct) VALUES ($1,$2,'learning',$3,$4)
       ON CONFLICT (user_id, topic_slug) DO UPDATE SET answers_total = topic_progress.answers_total + $3,
         answers_correct = topic_progress.answers_correct + $4, updated_at = now(),
         status = CASE WHEN topic_progress.status = 'not_started' THEN 'learning' ELSE topic_progress.status END`,
      [b.userId, t.slug, added, correct]);

    const total = (await db.query('SELECT answers_total FROM topic_progress WHERE user_id = $1 AND topic_slug = $2', [b.userId, t.slug])).rows[0].answers_total;
    const recent = await P.windowStats(db, b.userId, t.slug, cfg.mastery.practised.window);

    // Spaced review (R-13): if this topic is due and the session has enough of its questions, it is the review.
    const today = (await db.query(`SELECT ${P.TODAY}::text AS d`)).rows[0].d;
    const due = (await db.query('SELECT step, due_on::text AS "dueOn" FROM topic_reviews WHERE user_id = $1 AND topic_slug = $2 FOR UPDATE', [b.userId, t.slug])).rows[0];
    let review = null;
    if (added && b.reviewable && R.isDue(due, today) && P.rank(prev) >= P.RANK.practised) {
      const verdict = R.judge({ n: added, correct }, cfg.mastery.retained, b.topicQuestions);
      if (verdict) {
        const next = R.afterReview(due.step, verdict.passed, cfg.review.gapsDays, today);
        await db.query('UPDATE topic_reviews SET step = $3, due_on = $4, last_review_on = $5, last_passed = $6, reviews_done = reviews_done + 1 WHERE user_id = $1 AND topic_slug = $2',
          [b.userId, t.slug, next.step, next.dueOn, today, verdict.passed]);
        review = { passed: verdict.passed, nextOn: next.dueOn, dropped: false };
      }
    }

    // A failed review moves the topic back to Practised (spec 7.2); it must be mastered again from new sessions.
    const dropped = review && !review.passed && P.rank(prev) >= P.RANK.mastered;
    if (dropped) {
      review.dropped = true;
      await db.query("UPDATE topic_progress SET status = 'practised', mastered_at = NULL, demoted_at = now() WHERE user_id = $1 AND topic_slug = $2", [b.userId, t.slug]);
      await db.query('DELETE FROM retention_checks WHERE user_id = $1 AND topic_slug = $2', [b.userId, t.slug]);
    }

    // Status: Practised, then Mastered (not in the same session that failed a review).
    const after = dropped ? 'practised' : M.nextStatus({ prev, recent, sessions: await sessionsAtTestPace(db, b.userId, t.slug, cfg) }, cfg);
    if (!dropped && after !== prev) {
      await db.query(
        `UPDATE topic_progress SET status = $3, mastered_at = CASE WHEN $3 = 'mastered' THEN now() ELSE mastered_at END WHERE user_id = $1 AND topic_slug = $2`,
        [b.userId, t.slug, after]);
    }

    // Retained: a good session on a mastered topic counts as the day-7 / day-21 review once that many days have passed.
    let retention = null;
    let finalStatus = after;
    if (added && b.reviewable && (after === 'mastered') && prev === 'mastered') {
      const m = (await db.query(`SELECT (${P.TODAY} - (mastered_at AT TIME ZONE 'Asia/Kolkata')::date)::int AS "daysSince" FROM topic_progress WHERE user_id = $1 AND topic_slug = $2`, [b.userId, t.slug])).rows[0];
      const passed = (await db.query('SELECT review_day FROM retention_checks WHERE user_id = $1 AND topic_slug = $2', [b.userId, t.slug])).rows.map((r) => r.review_day);
      const r = M.nextRetention({ passed, daysSince: m?.daysSince ?? 0, session: { n: added, correct } }, cfg);
      if (r.passDay !== null) {
        await db.query('INSERT INTO retention_checks (user_id, topic_slug, review_day, session_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [b.userId, t.slug, r.passDay, b.sessionId]);
        retention = { passedDay: r.passDay };
        if (r.retained) { finalStatus = 'retained'; await db.query("UPDATE topic_progress SET status = 'retained' WHERE user_id = $1 AND topic_slug = $2", [b.userId, t.slug]); }
      }
    }

    // A newly mastered topic enters spaced review from the first gap (also when it is mastered again after dropping).
    if (P.rank(finalStatus) >= P.RANK.mastered) {
      const first = R.firstReview(cfg.review.gapsDays, today);
      const again = P.rank(prev) < P.RANK.mastered;
      await db.query(`INSERT INTO topic_reviews (user_id, topic_slug, step, due_on) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, topic_slug)
        ${again ? 'DO UPDATE SET step = $3, due_on = $4' : 'DO NOTHING'}`, [b.userId, t.slug, first.step, first.dueOn]);
    }

    // Pace: move up one stage after 80% over 20 answers at this stage.
    let paceChange = null;
    const cur = await P.getPace(db, b.userId, t.slug);
    if (added && b.pace === cur.stage) {
      const next = PACE.nextStage({ stage: cur.stage, answers: await P.answersAtStage(db, b.userId, t.slug, cur, cfg.pace.advance.window) }, cfg);
      if (next.advance) {
        await db.query(
          `INSERT INTO topic_pace (user_id, topic_slug, stage, stage_since) VALUES ($1,$2,$3, now())
           ON CONFLICT (user_id, topic_slug) DO UPDATE SET stage = $3, stage_since = now(), updated_at = now()`, [b.userId, t.slug, next.to]);
        await db.query("INSERT INTO pace_changes (user_id, topic_slug, from_stage, to_stage, kind) VALUES ($1,$2,$3,$4,'auto')", [b.userId, t.slug, cur.stage, next.to]);
        paceChange = { from: cur.stage, to: next.to, label: PACE.label(next.to) };
      }
    }

    if (added) { await P.addActivity(db, b.userId, 'practice', t.slug, 1); await P.touchStreak(db, b.userId); }
    const afterStates = await P.statesFor(db, b.userId, topics, { cfg });
    const topicsOpened = topics.filter((x) => beforeStates.get(x.slug).locked && !afterStates.get(x.slug).locked).map(({ slug, name }) => ({ slug, name }));
    return {
      before: prev, after: finalStatus, newStatus: finalStatus !== prev ? finalStatus : null,
      accuracyPercent: Math.round(recent.accuracy * 100), window: recent.n, answeredTotal: total, requirement: M.requirementText(cfg), topicsOpened,
      retention, paceChange, review,
    };
  });
  res.json(result);
}));

app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));
app.use(errorHandler);

async function start() {
  if (process.env.RUN_MIGRATIONS !== 'false') await migrateWithRetry();
  app.listen(PORT, () => console.log(`[${SERVICE_NAME}] listening on :${PORT}`));
}
start().catch((err) => { console.error(`[${SERVICE_NAME}] failed to start:`, err); process.exit(1); });
