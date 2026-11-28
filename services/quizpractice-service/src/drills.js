// Speed drills (R-14; SP-05). A run is made here with its answers, played on the phone (so a weak connection never slows a
// student down) and marked here. Drills train speed: they do not change topic mastery, only the next warm-up.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser } = require('./lib/common');
const D = require('./lib/drills');
const { recognitionSet } = require('./seed/recognition');

const KINDS = ['sprint', 'calculation', 'shortcut', 'recognition'];
const RECOGNITION_SECONDS = 10;
const startSchema = z.object({ kind: z.enum(KINDS), skill: z.string().max(40).nullable().optional() });
const finishSchema = z.object({
  answers: z.array(z.object({ n: z.number().int().min(1), value: z.number().int().nullable().optional(), topic: z.string().max(80).optional(), step: z.string().max(200).optional(), ms: z.number().int().min(0).max(3_600_000) })).max(200),
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const titleOf = (kind, skill) => (kind === 'sprint' ? D.SPRINTS[skill].name : kind === 'shortcut' ? D.SHORTCUTS[skill].name : kind === 'calculation' ? 'Calculation drill' : 'Recognition drill');
const secondsOf = (kind) => (kind === 'sprint' ? D.SPRINT_SECONDS : null);

module.exports = (pool) => {
  const router = express.Router();

  // The best finished run of each drill: most right; for fixed sets, then the quickest.
  async function bests(userId, db = pool, except = null) {
    const rows = (await db.query(
      `SELECT DISTINCT ON (kind, skill) kind, skill, correct, seconds FROM drill_runs
       WHERE user_id = $1 AND finished_at IS NOT NULL AND correct > 0 AND id IS DISTINCT FROM $2
       ORDER BY kind, skill, correct DESC, CASE WHEN kind = 'sprint' THEN 0 ELSE seconds END, finished_at`, [userId, except])).rows;
    return new Map(rows.map((r) => [`${r.kind}:${r.skill}`, { correct: r.correct, seconds: r.seconds }]));
  }

  router.get('/drills', requireUser, asyncHandler(async (req, res) => {
    const mine = await bests(req.user.id);
    const one = (kind, skill, topic = null) => ({ kind, skill, name: titleOf(kind, skill), topicSlug: topic, best: mine.get(`${kind}:${skill}`) ?? null });
    res.json({
      sprintSeconds: D.SPRINT_SECONDS, recognitionSeconds: RECOGNITION_SECONDS,
      sprints: Object.entries(D.SPRINTS).map(([k, s]) => one('sprint', k, s.topic)),
      calculation: { ...one('calculation', 'mixed'), questions: D.CALCULATION_ITEMS },
      shortcuts: Object.entries(D.SHORTCUTS).map(([k, s]) => ({ ...one('shortcut', k, s.topic), questions: D.SHORTCUT_ITEMS })),
      recognition: { ...one('recognition', 'mixed'), questions: 8 },
    });
  }));

  const view = async (run, userId) => ({
    id: run.id, kind: run.kind, skill: run.skill, title: titleOf(run.kind, run.skill), seconds: secondsOf(run.kind),
    recognitionSeconds: run.kind === 'recognition' ? RECOGNITION_SECONDS : null,
    best: (await bests(userId, pool, run.id)).get(`${run.kind}:${run.skill}`) ?? null,
    startedAt: run.started_at, finished: !!run.finished_at, result: run.result,
    items: run.finished_at ? [] : run.items.map(({ key, parts, ...i }) => i),
  });

  router.post('/drills', requireUser, asyncHandler(async (req, res) => {
    const b = startSchema.parse(req.body);
    const skill = b.kind === 'sprint' || b.kind === 'shortcut' ? b.skill : 'mixed';
    const table = b.kind === 'sprint' ? D.SPRINTS : D.SHORTCUTS;
    if ((b.kind === 'sprint' || b.kind === 'shortcut') && !Object.hasOwn(table, skill ?? '')) throw new ApiError(404, 'DRILL_NOT_FOUND', 'That drill was not found.');
    let items;
    if (b.kind === 'sprint') {
      // Facts missed in the last sprint on this skill come first (wireframe L11-S1).
      const last = (await pool.query("SELECT items, result FROM drill_runs WHERE user_id = $1 AND kind = 'sprint' AND skill = $2 AND finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1", [req.user.id, skill])).rows[0];
      const missed = new Set((last?.result.wrong ?? []).map((w) => w.n));
      items = D.generate(D.SPRINTS[skill].make, D.SPRINT_ITEMS, Math.random, (last?.items ?? []).filter((i) => missed.has(i.n)).slice(0, 5));
    } else if (b.kind === 'shortcut') items = D.generate(D.SHORTCUTS[skill].make, D.SHORTCUT_ITEMS);
    else if (b.kind === 'calculation') items = D.calculationSet();
    else items = recognitionSet(8);
    const run = (await pool.query('INSERT INTO drill_runs (user_id, kind, skill, items) VALUES ($1,$2,$3,$4::jsonb) RETURNING *', [req.user.id, b.kind, skill, JSON.stringify(items)])).rows[0];
    res.status(201).json(await view(run, req.user.id));
  }));

  async function own(id, userId, db = pool, lock = false) {
    const run = UUID.test(id) && (await db.query(`SELECT *, extract(epoch FROM now() - started_at) * 1000 AS "elapsedMs" FROM drill_runs WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
    if (!run || run.user_id !== userId) throw new ApiError(404, 'DRILL_NOT_FOUND', 'That drill was not found.');
    return run;
  }
  router.get('/drills/:id', requireUser, asyncHandler(async (req, res) => res.json(await view(await own(req.params.id, req.user.id), req.user.id))));

  router.post('/drills/:id/finish', requireUser, asyncHandler(async (req, res) => {
    const b = finishSchema.parse(req.body);
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      const run = await own(req.params.id, req.user.id, db, true);
      if (!run.finished_at) {
        const s = D.score(run.items, b.answers, { limitMs: run.kind === 'sprint' ? D.SPRINT_SECONDS * 1000 : null, elapsedMs: Number(run.elapsedMs) });
        if (!s.answered) throw new ApiError(409, 'NOTHING_ANSWERED', 'Answer at least one question first.');
        const previous = (await bests(req.user.id, db, run.id)).get(`${run.kind}:${run.skill}`) ?? null;
        const result = { ...s, total: run.kind === 'sprint' ? null : run.items.length, previousBest: previous,
          // A fixed set counts for a personal best only when it was finished.
          newBest: (run.kind === 'sprint' || s.answered === run.items.length) && D.beats(s, previous, run.kind === 'sprint') };
        const counts = run.kind === 'sprint' || s.answered === run.items.length;
        await db.query('UPDATE drill_runs SET finished_at = now(), correct = $2, answered = $3, seconds = $4, result = $5::jsonb WHERE id = $1',
          [run.id, counts ? s.correct : 0, s.answered, s.seconds, JSON.stringify(result)]);
      }
      await db.query('COMMIT');
    } catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; } finally { db.release(); }
    res.json(await view(await own(req.params.id, req.user.id), req.user.id));
  }));

  return router;
};

// Skills whose sprint had a miss in the last two days, for the warm-up to lean to: Map topic -> misses.
module.exports.recentMisses = async (pool, userId) => {
  const rows = (await pool.query(
    "SELECT skill, jsonb_array_length(result->'wrong') AS n FROM drill_runs WHERE user_id = $1 AND kind = 'sprint' AND finished_at > now() - interval '2 days'", [userId])).rows;
  const out = new Map();
  for (const r of rows) { const t = D.SPRINTS[r.skill]?.topic; if (t && r.n > 0) out.set(t, (out.get(t) ?? 0) + r.n); }
  return out;
};
