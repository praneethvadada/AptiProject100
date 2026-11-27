// R-08: the student's day (LP-06, FD-02). The new topic is chosen once a day, so it does not change under the student's feet;
// what is done is read from the work itself (finished sessions and lesson parts).
const express = require('express');
const { ApiError, asyncHandler, requireUser, requireInternal, callInternal } = require('./lib/common');
const P = require('./lib/progress');
const R = require('./lib/reviews');
const D = require('./lib/daily');
const PACE = require('./lib/pace');
const { getSettings } = require('./lib/config');

const QUIZ_URL = process.env.QUIZ_URL || 'http://localhost:4004';
const RECENT = 20; // answers per foundation skill that decide its weight

module.exports = (pool, { programmeOf, planView }) => {
  const router = express.Router();
  const todayOf = async () => (await pool.query(`SELECT ${P.TODAY}::text AS d`)).rows[0].d;

  // Practice may be unreachable: the day is then planned from what can be read.
  const quiz = (path) => callInternal(QUIZ_URL, path).catch((e) => { console.warn(`[analytics] practice unavailable: ${e.message}`); return null; });
  const questionCounts = async () => new Map(((await quiz('/internal/practice/summary'))?.topics ?? []).map((t) => [t.topicSlug, t.questionCount]));

  // Each open foundation skill with how much it needs the warm-up (FD-02), from the student's recent answers (FD-03).
  async function warmupSkills(userId, topics, states) {
    const rows = (await pool.query(
      `SELECT topic_slug AS slug, count(*)::int AS answers, count(*) FILTER (WHERE correct)::int AS correct, percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds) AS "medianSeconds"
       FROM (SELECT topic_slug, correct, seconds, row_number() OVER (PARTITION BY topic_slug ORDER BY id DESC) AS n FROM answer_log WHERE user_id = $1) a
       WHERE n <= $2 GROUP BY topic_slug`, [userId, RECENT])).rows;
    const stats = new Map(rows.map((r) => [r.slug, r]));
    return topics.filter((t) => t.trackCode === 'F' && !states.get(t.slug).locked)
      .map((t) => ({ slug: t.slug, weight: D.warmupWeight(stats.get(t.slug), t.targetSeconds) }));
  }

  // Internal: quizpractice builds the warm-up from this.
  router.get('/internal/v1/warmup/:userId', requireInternal, asyncHandler(async (req, res) => {
    const uid = req.params.userId;
    const [topics, cfg, programme] = await Promise.all([P.getTopics(), getSettings(uid), programmeOf(uid)]);
    const states = await P.statesFor(pool, uid, topics, { cfg });
    res.json({ topics: await warmupSkills(uid, topics, states), count: D.warmupCount(D.minutesFor(programme.hoursPerWeek).warmup) });
  }));

  // ?topicsPerWeek= is the free plan's limit on starting new lessons (the gateway knows the student's access); absent means none.
  router.get('/today', requireUser, asyncHandler(async (req, res) => {
    const uid = req.user.id;
    const limit = req.query.topicsPerWeek === undefined ? null : Number(req.query.topicsPerWeek);
    if (limit !== null && !(limit >= 0)) throw new ApiError(400, 'VALIDATION_ERROR', 'topicsPerWeek must be a number');
    const [topics, cfg, programme, plan, counts, today] = await Promise.all([P.getTopics(), getSettings(uid), programmeOf(uid), planView(uid), questionCounts(), todayOf()]);
    const states = await P.statesFor(pool, uid, topics, { cfg });
    const bySlug = new Map(topics.map((t) => [t.slug, t]));

    const [lessons, starts, work] = await Promise.all([
      pool.query('SELECT topic_id AS slug, last_chunk_order AS "last", (completed_at IS NOT NULL) AS done FROM v1_lesson_progress WHERE user_id = $1', [uid]),
      pool.query(`SELECT topic_id AS slug, (started_at >= date_trunc('week', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata') AS "thisWeek" FROM v1_topic_starts WHERE user_id = $1`, [uid]),
      pool.query(`SELECT session_kind AS kind, topic_slug AS slug FROM answer_log WHERE user_id = $1 AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = $2::date GROUP BY 1, 2`, [uid, today]),
    ]);
    const lessonOf = new Map(lessons.rows.map((r) => [r.slug, r]));
    const started = new Set(starts.rows.map((r) => r.slug)), startedThisWeek = starts.rows.filter((r) => r.thisWeek).length;
    const describe = (slug, week) => {
      const t = bySlug.get(slug), s = states.get(slug), l = lessonOf.get(slug);
      const parts = t.status === 'ready' ? t.chunkCount ?? 0 : 0;
      return { slug, week: week ?? t.week, status: s.status, locked: s.locked, parts, partsRead: l ? (l.done ? parts : Math.min(parts, l.last + 1)) : 0,
        lessonDone: !!l?.done, lessonAllowed: limit === null || started.has(slug) || startedThisWeek < limit, questions: counts.get(slug) ?? 0 };
    };

    const skills = await warmupSkills(uid, topics, states);
    const warmable = skills.filter((k) => counts.get(k.slug));
    // The two skills that need the warm-up most.
    const focusNow = [...warmable].sort((a, b) => b.weight - a.weight).slice(0, 2).map((k) => k.slug);

    // The day is fixed the first time it is looked at: its new topic (chosen later if none was ready) and the warm-up's focus.
    let chosen = (await pool.query('SELECT topic_slug AS slug, lesson_from AS "lessonFrom", warmup_focus AS focus FROM daily_plans WHERE user_id = $1 AND day = $2', [uid, today])).rows[0];
    if (!chosen?.slug || !bySlug.has(chosen.slug) || !chosen.focus?.length) {
      let slug = chosen?.slug && bySlug.has(chosen.slug) ? chosen.slug : null, from = chosen?.lessonFrom ?? 0;
      if (!slug) {
        const ordered = plan.built
          ? D.planOrder(plan.weeks).filter((t) => bySlug.has(t.slug)).map((t) => describe(t.slug, t.week))
          : [...topics].sort((a, b) => a.week - b.week || (a.position ?? 0) - (b.position ?? 0)).map((t) => describe(t.slug));
        const pick = D.pickNew(ordered, plan.built ? plan.currentWeek : Infinity);
        // A lesson the free plan does not open yet is left out of the day (the practice can still be done).
        if (pick) { slug = pick.slug; from = pick.lessonAllowed ? pick.partsRead : pick.parts; }
      }
      chosen = (await pool.query(
        `INSERT INTO daily_plans (user_id, day, topic_slug, lesson_from, warmup_focus) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (user_id, day) DO UPDATE SET topic_slug = $3, lesson_from = $4, warmup_focus = coalesce(nullif(daily_plans.warmup_focus, '{}'), $5)
         RETURNING topic_slug AS slug, lesson_from AS "lessonFrom", warmup_focus AS focus`, [uid, today, slug, from, focusNow])).rows[0];
    }

    const did = (kind, slug) => work.rows.some((w) => w.kind === kind && (!slug || w.slug === slug));
    const [reviewRows, summary] = await Promise.all([
      pool.query('SELECT topic_slug AS slug, due_on <= $2::date AS due FROM topic_reviews WHERE user_id = $1', [uid, today]),
      quiz(`/internal/practice/review-summary/${uid}`),
    ]);
    const due = reviewRows.rows.filter((r) => r.due && counts.get(r.slug)).length;
    const mix = R.mixTopics(topics, (s) => states.get(s)?.status ?? 'not_started').filter((s) => counts.get(s)).length;

    const t = chosen.slug ? describe(chosen.slug) : null;
    const minutes = D.minutesFor(programme.hoursPerWeek);
    const items = D.itemsFor({
      minutes,
      warmup: { available: warmable.length > 0, done: did('warmup') },
      topic: t && { parts: t.parts, from: chosen.lessonFrom, read: t.partsRead, lessonDone: t.lessonDone, questions: t.questions, practised: did('topic', t.slug) },
      review: { topics: due, mix, done: did('review') },
      mistakes: { due: summary?.mistakes.due ?? 0, done: did('mistakes') },
    });

    const kinds = (await pool.query(
      `SELECT (created_at AT TIME ZONE 'Asia/Kolkata')::date::text AS day, session_kind AS kind FROM answer_log WHERE user_id = $1 GROUP BY 1, 2
       UNION SELECT (completed_at AT TIME ZONE 'Asia/Kolkata')::date::text, 'lesson' FROM v1_lesson_progress WHERE user_id = $1 AND completed_at IS NOT NULL`, [uid])).rows;

    let topic = null;
    if (t) {
      const pace = await P.getPace(pool, uid, t.slug);
      topic = { slug: t.slug, status: t.status, pace: PACE.label(pace.stage), timed: pace.stage !== 'learning' };
    }
    res.json({
      date: today, minutes, topic,
      week: plan.built ? plan.currentWeek : null, totalWeeks: plan.built ? plan.totalWeeks : null,
      warmup: { focus: (chosen.focus ?? []).filter((s) => bySlug.has(s)) },
      items, done: items.filter((i) => i.done).length, total: items.length,
      streak: D.streakFrom(kinds, today),
      remedial: summary?.remedials[0] ? { id: summary.remedials[0].id, title: summary.remedials[0].title } : null,
    });
  }));

  return router;
};
