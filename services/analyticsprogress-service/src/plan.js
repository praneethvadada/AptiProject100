// R-07: placement from the baseline (BT-03, FD-04) and the student's study plan (LP-04, LP-05).
// The placement decision is taken once, when the student builds the plan; the weeks are worked out each time from the current
// roadmap, the batch's length and hours, and what the student has mastered since.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser, callInternal } = require('./lib/common');
const P = require('./lib/progress');
const R = require('./lib/reviews');
const PL = require('./lib/placement');
const PN = require('./lib/plan');
const { getSettings } = require('./lib/config');
const { batchOfStudent, getBatch } = require('./lib/scope');

const ASSESSMENT_URL = process.env.ASSESSMENT_URL || 'http://localhost:4005';
const buildSchema = z.object({ skipFoundations: z.boolean().default(false) });
const DEFAULTS = { weeks: 12, hoursPerWeek: 6 };   // for a student without a batch (spec 7.6, 7.7)

module.exports = (pool) => {
  const router = express.Router();
  const todayOf = async (db) => (await db.query(`SELECT ${P.TODAY}::text AS d`)).rows[0].d;
  const stored = async (db, userId) => (await db.query('SELECT built_at AS "builtAt", start_date::text AS "startDate", skip_foundations AS "skipFoundations", placement, modes FROM plans WHERE user_id = $1', [userId])).rows[0] ?? null;

  // The batch's programme length, hours and start date (set by the administrator); the specification's defaults without a batch.
  async function programmeOf(userId) {
    const batchId = await batchOfStudent(userId);
    const batch = batchId ? await getBatch(batchId) : null;
    return { weeks: batch?.programmeWeeks ?? DEFAULTS.weeks, hoursPerWeek: batch?.hoursPerWeek ?? DEFAULTS.hoursPerWeek, startsOn: batch?.startsOn ?? null, batchName: batch?.name ?? null };
  }

  async function baselineOf(userId) {
    let b;
    try { b = await callInternal(ASSESSMENT_URL, `/internal/baseline/${encodeURIComponent(userId)}`, { timeoutMs: 8000 }); }
    catch (e) { console.warn(`[analytics] baseline unavailable: ${e.message}`); throw new ApiError(503, 'UPSTREAM_UNAVAILABLE', 'Your test result cannot be read just now. Try again shortly.'); }
    if (!b.finished) throw new ApiError(409, 'BASELINE_NOT_FINISHED', 'Finish your baseline test first.');
    return b;
  }

  // What the student is shown before and after building: each area and cluster, and whether the foundations can be skipped.
  const report = (placement, modes, extra) => ({
    areas: PL.areaModes(placement, modes),
    clusters: placement.clusters.map((k) => ({ ...k, mode: k.topics.every((s) => modes[s] === 'test_out') ? 'test_out' : k.mode })),
    foundations: placement.foundations,
    counts: Object.fromEntries(PL.MODES.map((m) => [m, Object.values(modes).filter((x) => x === m).length])),
    ...extra,
  });

  router.get('/placement', requireUser, asyncHandler(async (req, res) => {
    const plan = await stored(pool, req.user.id);
    if (plan) return res.json(report(plan.placement, plan.modes, { built: true, skipFoundations: plan.skipFoundations }));
    const [baseline, topics, cfg] = await Promise.all([baselineOf(req.user.id), P.getTopics(), getSettings(req.user.id)]);
    const placement = PL.place(baseline.items, topics, cfg.placement);
    const skipFoundations = placement.foundations.eligible;   // offered ticked; the student may choose to study them anyway
    res.json(report(placement, PL.topicModes(placement, topics, { skipFoundations }), { built: false, skipFoundations }));
  }));

  // Build the plan: tested-out topics become Mastered and join spaced review. Doing it again changes nothing.
  router.post('/plan', requireUser, asyncHandler(async (req, res) => {
    const b = buildSchema.parse(req.body ?? {});
    const uid = req.user.id;
    if (await stored(pool, uid)) return res.json(await planView(uid));
    const [baseline, topics, cfg, programme] = await Promise.all([baselineOf(uid), P.getTopics(), getSettings(uid), programmeOf(uid)]);
    const placement = PL.place(baseline.items, topics, cfg.placement);
    const skipFoundations = b.skipFoundations && placement.foundations.eligible;
    const modes = PL.topicModes(placement, topics, { skipFoundations });

    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`practice:${uid}`]);   // the same lock practice results take
      const today = await todayOf(db);
      const made = await db.query(
        `INSERT INTO plans (user_id, start_date, skip_foundations, baseline_at, placement, modes) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb) ON CONFLICT DO NOTHING`,
        [uid, programme.startsOn ?? PN.mondayOf(today), skipFoundations, baseline.finishedAt, JSON.stringify(placement), JSON.stringify(modes)]);
      if (made.rowCount) {
        const progress = await P.loadStates(db, uid);
        const out = topics.filter((t) => modes[t.slug] === 'test_out' && P.rank(progress.get(t.slug)?.status ?? 'not_started') < P.RANK.mastered)
          .sort((a, c) => a.week - c.week || a.position - c.position);
        const first = R.firstReview(cfg.review.gapsDays, today);
        for (const [i, t] of out.entries()) {
          await db.query(
            `INSERT INTO topic_progress (user_id, topic_slug, status, mastered_at, tested_out_at) VALUES ($1,$2,'mastered', now(), now())
             ON CONFLICT (user_id, topic_slug) DO UPDATE SET status = 'mastered', mastered_at = now(), tested_out_at = now(), updated_at = now()`, [uid, t.slug]);
          await db.query(
            `INSERT INTO topic_reviews (user_id, topic_slug, step, due_on) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, topic_slug) DO UPDATE SET step = $3, due_on = $4`,
            [uid, t.slug, first.step, R.addDays(first.dueOn, PN.reviewDelay(i))]);
        }
      }
      await db.query('COMMIT');
    } catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; } finally { db.release(); }
    res.status(201).json(await planView(uid));
  }));

  async function planView(userId) {
    const plan = await stored(pool, userId);
    if (!plan) return { built: false };
    const [topics, cfg, programme] = await Promise.all([P.getTopics(), getSettings(userId), programmeOf(userId)]);
    const states = await P.statesFor(pool, userId, topics, { cfg });
    const rank = (slug) => P.rank(states.get(slug)?.status ?? 'not_started');
    const testedOut = new Set((await pool.query('SELECT topic_slug FROM topic_progress WHERE user_id = $1 AND tested_out_at IS NOT NULL', [userId])).rows.map((r) => r.topic_slug));
    // A topic stays in its week once mastered through the plan; only ones tested out are listed apart.
    const modes = Object.fromEntries(topics.map((t) => [t.slug, plan.modes[t.slug] ?? 'full']));
    const layout = PN.layoutPlan(topics, modes, { weeks: programme.weeks, hoursPerWeek: programme.hoursPerWeek, rules: cfg.plan });
    const today = await todayOf(pool);
    const startDate = programme.startsOn ?? plan.startDate;
    const currentWeek = PN.weekNow(startDate, today, programme.weeks);
    const view = (slug) => ({ slug, status: states.get(slug)?.status ?? 'not_started', locked: !!states.get(slug)?.locked });
    const weeks = layout.weeks.map((w) => ({ ...w, topics: w.topics.map((t) => ({ ...t, ...view(t.slug) })) }));
    const planned = weeks.flatMap((w) => w.topics);
    return {
      built: true, builtAt: plan.builtAt, startDate, today, currentWeek,
      totalWeeks: layout.totalWeeks, hoursPerWeek: layout.hoursPerWeek, tooTight: layout.tooTight, hoursNeeded: layout.hoursNeeded, batchName: programme.batchName,
      weeks,
      testedOut: topics.filter((t) => modes[t.slug] === 'test_out').map((t) => ({ ...view(t.slug), testedOut: testedOut.has(t.slug) })),
      summary: {
        topics: topics.length, mastered: topics.filter((t) => rank(t.slug) >= P.RANK.mastered).length,
        planned: planned.length,
        // Topics from earlier weeks not yet practised.
        behind: weeks.filter((w) => w.week < currentWeek).flatMap((w) => w.topics).filter((t) => rank(t.slug) < P.RANK.practised).length,
      },
    };
  }
  router.get('/plan', requireUser, asyncHandler(async (req, res) => res.json(await planView(req.user.id))));

  return { router, planView, programmeOf };
};
