// R-15: the student's progress (RP-01): roadmap and mastery by area, speed, mistakes, test scores and activity.
const express = require('express');
const { asyncHandler, requireUser, callInternal } = require('./lib/common');
const P = require('./lib/progress');
const D = require('./lib/dashboard');
const { getSettings } = require('./lib/config');

const ASSESSMENT_URL = process.env.ASSESSMENT_URL || 'http://localhost:4005';
const MISTAKE_DAYS = 30;

module.exports = (pool, { planView }, { speedFor }) => {
  const router = express.Router();
  router.get('/dashboard', requireUser, asyncHandler(async (req, res) => {
    const uid = req.user.id;
    const [topics, cfg, plan, speed, today] = await Promise.all([P.getTopics(), getSettings(uid), planView(uid), speedFor(uid),
      pool.query(`SELECT ${P.TODAY}::text AS d`).then((r) => r.rows[0].d)]);
    const states = await P.statesFor(pool, uid, topics, { cfg });
    const statusOf = (slug) => states.get(slug)?.status ?? 'not_started';
    const [days, mistakes, sure, scores] = await Promise.all([
      pool.query(`SELECT DISTINCT (created_at AT TIME ZONE 'Asia/Kolkata')::date::text AS day FROM answer_log WHERE user_id = $1`, [uid]),
      pool.query(`SELECT mistake_title AS title, count(*)::int AS times, (array_agg(topic_slug ORDER BY id DESC))[1] AS slug FROM answer_log
                  WHERE user_id = $1 AND NOT correct AND mistake_title IS NOT NULL AND created_at > now() - make_interval(days => $2)
                  GROUP BY mistake_title ORDER BY count(*) DESC, max(id) DESC LIMIT 3`, [uid, MISTAKE_DAYS]),
      pool.query(`SELECT count(*) FILTER (WHERE sure AND NOT correct)::int AS wrong, count(*) FILTER (WHERE sure)::int AS sure FROM answer_log WHERE user_id = $1 AND created_at > now() - make_interval(days => $2)`, [uid, MISTAKE_DAYS]),
      // Test scores come from the tests service; the page opens without them if it cannot be reached.
      callInternal(ASSESSMENT_URL, `/internal/scores/${encodeURIComponent(uid)}`, { timeoutMs: 5000 })
        .then((s) => ({ available: true, ...s }))
        .catch((e) => { console.warn(`[analytics] test scores unavailable: ${e.message}`); return { available: false, baseline: null, final: null, tests: [] }; }),
    ]);
    const activity = D.activity(days.rows.map((r) => r.day), today, plan.built ? plan.startDate : null);
    res.json({
      today, planBuilt: plan.built, week: plan.built ? plan.currentWeek : null, totalWeeks: plan.built ? plan.totalWeeks : null,
      trendDays: D.TREND_DAYS, activity, areas: D.areas(topics, statusOf, speed.topics),
      speed: speed.topics.filter((t) => t.flag),
      planCompletion: plan.built ? D.planCompletion(plan.weeks, plan.currentWeek) : null,
      // Newest first, with the baseline where it began.
      tests: { available: scores.available, scores: [...scores.tests.map((t) => ({ testId: t.testId, name: t.name, percent: t.percent, takenAt: t.takenAt })),
        ...(scores.baseline ? [{ testId: null, name: 'Baseline', percent: scores.baseline.percent, takenAt: scores.baseline.takenAt }] : [])] },
      learningGain: D.learningGain(scores.baseline?.percent, scores.final?.percent),
      mistakes: { days: MISTAKE_DAYS, common: mistakes.rows, sureWrong: sure.rows[0].wrong, sure: sure.rows[0].sure },
    });
  }));
  return router;
};
