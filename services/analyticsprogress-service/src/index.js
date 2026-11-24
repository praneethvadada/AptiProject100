const express = require('express');
const { z } = require('zod');
const { migrateWithRetry } = require('./migrate');
const { ApiError, asyncHandler, makePool, requireUser, requireInternal, errorHandler } = require('./lib/common');
const P = require('./lib/progress');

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
  const topics = await P.getTopics();
  const states = P.computeStates(topics, await P.loadStates(pool, req.user.id));
  const out = topics.map((t) => {
    const s = states.get(t.slug);
    const p = s.p;
    return { slug: t.slug, status: s.status, locked: s.locked, answered: p?.answers_total ?? 0, correct: p?.answers_correct ?? 0, lessonChunksViewed: p?.lesson_chunks_viewed ?? 0, lessonCompleted: p?.lesson_completed ?? false };
  });
  const current = pickCurrent(topics, states);
  res.json({
    topics: out, total: topics.length, mastered: out.filter((t) => P.rank(t.status) >= P.RANK.mastered).length,
    totalWeeks: Math.max(...topics.map((t) => t.week)), currentWeek: current?.week ?? null, currentTopic: current?.slug ?? null,
  });
}));

app.get('/progress/topics/:slug', requireUser, asyncHandler(async (req, res) => {
  const topics = await P.getTopics();
  const t = topicOr404(topics, req.params.slug);
  const s = P.computeStates(topics, await P.loadStates(pool, req.user.id)).get(t.slug);
  const w = await P.windowStats(pool, req.user.id, t.slug, P.RULES.practised.window);
  res.json({
    slug: t.slug, status: s.status, locked: s.locked, requirement: P.requirementText(),
    answered: s.p?.answers_total ?? 0, recentAccuracyPercent: Math.round(w.accuracy * 100), recentWindow: w.n,
    lessonChunksViewed: s.p?.lesson_chunks_viewed ?? 0, lessonCompleted: s.p?.lesson_completed ?? false,
  });
}));

// Learner has read lesson chunks (called as they move through the lesson).
const lessonSchema = z.object({ topicSlug: z.string().min(1), chunksViewed: z.coerce.number().int().min(1).max(50) });
app.post('/progress/lesson', requireUser, asyncHandler(async (req, res) => {
  const b = lessonSchema.parse(req.body);
  const topics = await P.getTopics();
  const t = topicOr404(topics, b.topicSlug);
  if (t.status !== 'ready') throw new ApiError(409, 'LESSON_NOT_READY', 'This lesson is still being prepared.');
  const out = await tx(async (db) => {
    const states = P.computeStates(topics, await P.loadStates(db, req.user.id));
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
  const progress = await P.loadStates(pool, uid);
  const states = P.computeStates(topics, progress);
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
        text: `${n === 1 ? 'One concept chunk' : 'Two concept chunks'}, then 10 questions at Steady pace. About 30 minutes.` };
    } else if (next) {
      mission = { type: 'practise', topicSlug: current.slug, link: next.link, title: `${current.name}: practice`, text: '10 questions at Steady pace. About 12 minutes.' };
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
  const s = P.computeStates(topics, await P.loadStates(pool, String(req.query.userId))).get(t.slug);
  res.json({ unlocked: !s.locked });
}));

const doneSchema = z.object({
  userId: z.string().uuid(), topicSlug: z.string(), sessionId: z.string().uuid(),
  answers: z.array(z.object({ questionNo: z.number().int(), correct: z.boolean(), sure: z.boolean(), seconds: z.number().int(), mistakeCode: z.string().nullable().optional(), mistakeTitle: z.string().nullable().optional() })).min(1),
});

app.post('/internal/practice-completed', requireInternal, asyncHandler(async (req, res) => {
  const b = doneSchema.parse(req.body);
  const topics = await P.getTopics();
  const t = topicOr404(topics, b.topicSlug);
  const result = await tx(async (db) => {
    const beforeStates = P.computeStates(topics, await P.loadStates(db, b.userId));
    const prev = beforeStates.get(t.slug).status;

    let added = 0, correct = 0;
    for (const a of b.answers) {
      const r = await db.query(
        `INSERT INTO answer_log (user_id, topic_slug, session_id, question_no, correct, sure, seconds, mistake_code, mistake_title)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (session_id, question_no) DO NOTHING`,
        [b.userId, t.slug, b.sessionId, a.questionNo, a.correct, a.sure, a.seconds, a.mistakeCode ?? null, a.mistakeTitle ?? null]);
      if (r.rowCount) { added++; if (a.correct) correct++; }
    }
    await db.query(
      `INSERT INTO topic_progress (user_id, topic_slug, status, answers_total, answers_correct) VALUES ($1,$2,'learning',$3,$4)
       ON CONFLICT (user_id, topic_slug) DO UPDATE SET answers_total = topic_progress.answers_total + $3,
         answers_correct = topic_progress.answers_correct + $4, updated_at = now(),
         status = CASE WHEN topic_progress.status = 'not_started' THEN 'learning' ELSE topic_progress.status END`,
      [b.userId, t.slug, added, correct]);

    const total = (await db.query('SELECT answers_total FROM topic_progress WHERE user_id = $1 AND topic_slug = $2', [b.userId, t.slug])).rows[0].answers_total;
    const w20 = await P.windowStats(db, b.userId, t.slug, P.RULES.practised.window);
    const w25 = await P.windowStats(db, b.userId, t.slug, P.RULES.mastered.window);
    let computed = 'learning';
    if (total >= P.RULES.mastered.minAnswers && w25.n >= P.RULES.mastered.minAnswers && w25.accuracy >= P.RULES.mastered.accuracy) computed = 'mastered';
    else if (total >= P.RULES.practised.minAnswers && w20.accuracy >= P.RULES.practised.accuracy) computed = 'practised';
    const after = P.rank(computed) > P.rank(prev) ? computed : prev;
    await db.query('UPDATE topic_progress SET status = $3 WHERE user_id = $1 AND topic_slug = $2', [b.userId, t.slug, after]);

    if (added) { await P.addActivity(db, b.userId, 'practice', t.slug, 1); await P.touchStreak(db, b.userId); }
    const afterStates = P.computeStates(topics, await P.loadStates(db, b.userId));
    const topicsOpened = topics.filter((x) => beforeStates.get(x.slug).locked && !afterStates.get(x.slug).locked).map(({ slug, name }) => ({ slug, name }));
    return {
      before: prev, after, newStatus: after !== prev ? after : null,
      accuracyPercent: Math.round(w20.accuracy * 100), window: w20.n, answeredTotal: total, requirement: P.requirementText(), topicsOpened,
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
