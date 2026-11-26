// The baseline test (R-06; BT-01, BT-02, BT-04). One attempt per student, in two timed parts. The server keeps the clock;
// answers are saved one by one (and kept on the phone while offline); a part ends by itself when its time is over.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser, requireInternal, callInternal } = require('./lib/common');
const B = require('./lib/blueprint');
const E = require('./lib/engine');

const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';

const deviceSchema = z.object({ deviceId: z.string().min(8).max(64) });
const saveSchema = deviceSchema.extend({
  stage: z.number().int().min(1).max(2),
  changes: z.array(z.object({
    questionId: z.string().uuid(), optionKey: z.enum(['A', 'B', 'C', 'D', 'E']).nullable(), flagged: z.boolean(),
    seconds: z.number().int().min(0).max(7200), at: z.number().int().positive(),
  })).max(120),
});
const ms = (d) => (d ? new Date(d).getTime() : null);

module.exports = (pool) => {
  const router = express.Router();

  // One change at a time per student, so two requests cannot start a part twice or save over a submission.
  async function withStudent(userId, fn) {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`baseline:${userId}`]);
      const out = await fn(db);
      await db.query('COMMIT');
      return out;
    } catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; } finally { db.release(); }
  }

  const bank = async (db) => (await db.query('SELECT id, section, topic_code AS "topicCode", level, source, set_id AS "setId", set_pos AS "setPos" FROM questions WHERE active')).rows;
  const attemptOf = async (db, userId) => (await db.query("SELECT * FROM attempts WHERE user_id = $1 AND kind = 'baseline'", [userId])).rows[0] ?? null;
  const partsOf = async (db, attemptId) => (await db.query('SELECT * FROM attempt_parts WHERE attempt_id = $1 ORDER BY stage', [attemptId])).rows;
  // Every question asked, in the order asked.
  const asked = async (db, parts) => {
    const rows = (await db.query('SELECT id, section, topic_code AS "topicCode", topic_slug AS "topicSlug", level, stem, options, correct_key AS "correctKey", context FROM questions WHERE id = ANY($1)', [parts.flatMap((p) => p.question_ids)])).rows;
    const byId = new Map(rows.map((r) => [r.id, r]));
    return parts.flatMap((p) => p.question_ids.map((id, i) => ({ ...byId.get(id), stage: p.stage, no: i + 1 })));
  };
  const answersOf = async (db, attemptId) => new Map((await db.query('SELECT question_id, option_key AS "optionKey", flagged, seconds FROM attempt_answers WHERE attempt_id = $1', [attemptId])).rows.map((r) => [r.question_id, r]));

  // Seconds a question for each topic, for this student (their settings, else the roadmap's). Without content, section averages are used.
  async function targetsFor(userId) {
    try {
      const [settings, topics] = await Promise.all([callInternal(CONTENT_URL, `/internal/v1/settings?userId=${userId}`), callInternal(CONTENT_URL, '/internal/topics')]);
      const own = settings.targets ?? {};
      return Object.fromEntries(topics.topics.map((t) => [t.slug, own[t.slug] ?? (t.drill ? null : t.targetSeconds)]));
    } catch (e) { console.warn(`[assessment] targets unavailable, using section averages: ${e.message}`); return {}; }
  }

  // Marks the test finished and works out its result. Safe to repeat: a late answer that is accepted is scored again.
  async function finish(db, attempt, targets) {
    const parts = await partsOf(db, attempt.id);
    const result = E.score(await asked(db, parts), await answersOf(db, attempt.id), targets,
      parts.map((p) => ({ stage: p.stage, startedAt: ms(p.started_at), submittedAt: ms(p.submitted_at), secondsAllowed: p.seconds_allowed, submittedHow: p.submitted_how })));
    result.targets = targets;
    await db.query("UPDATE attempts SET status = 'finished', finished_at = coalesce(finished_at, now()), result = $2::jsonb WHERE id = $1", [attempt.id, JSON.stringify(result)]);
  }

  // Ends any part whose time is over. Returns the attempt and its parts as they now stand.
  async function settle(db, userId, targets) {
    let attempt = await attemptOf(db, userId);
    if (!attempt) return { attempt: null, parts: [] };
    const over = await db.query(
      `UPDATE attempt_parts SET submitted_how = 'time', submitted_at = deadline_at WHERE attempt_id = $1 AND submitted_how IS NULL AND deadline_at < $2 RETURNING stage`,
      [attempt.id, new Date(Date.now() - E.SAVE_GRACE_MS)]);
    if (over.rows.some((r) => r.stage === B.STAGES.length)) { await finish(db, attempt, targets); attempt = await attemptOf(db, userId); }
    return { attempt, parts: await partsOf(db, attempt.id) };
  }

  const stateOf = (attempt, parts) => (!attempt ? 'not_started' : attempt.status === 'finished' ? 'finished' : parts.at(-1)?.submitted_how ? 'between_parts' : 'in_progress');
  const claim = (db, attempt, deviceId) => db.query('UPDATE attempts SET device_id = $2, device_seen_at = now() WHERE id = $1', [attempt.id, deviceId]);
  const mayWrite = (attempt, deviceId) => E.deviceMayWrite({ deviceId: attempt.device_id, deviceSeenAt: ms(attempt.device_seen_at) }, deviceId, Date.now());
  function requireDevice(attempt, deviceId) {
    if (!attempt) throw new ApiError(404, 'TEST_NOT_STARTED', 'You have not started the test.');
    if (!mayWrite(attempt, deviceId)) throw new ApiError(409, 'OTHER_DEVICE', 'This test is open on another device.');
  }

  // The test as the student sees it. Answers to questions are never included.
  async function view(db, attempt, parts, deviceId) {
    const status = stateOf(attempt, parts), current = parts.at(-1);
    let otherDevice = false;
    if (deviceId && status !== 'finished') {
      if (mayWrite(attempt, deviceId)) await claim(db, attempt, deviceId); else otherDevice = true;
    }
    const plan = B.summary();
    let part = null;
    if (status === 'in_progress') {
      const qs = await asked(db, [current]);
      const saved = await answersOf(db, attempt.id);
      part = {
        stage: current.stage, title: B.stageOf(current.stage).title, startedAt: current.started_at, deadlineAt: current.deadline_at, secondsAllowed: current.seconds_allowed,
        questions: qs.map((q) => ({ id: q.id, no: q.no, section: q.section, sectionName: B.SECTIONS[q.section].name, stem: q.stem, options: q.options.map(({ key, text }) => ({ key, text })), context: q.context })),
        answers: qs.filter((q) => saved.has(q.id)).map((q) => ({ questionId: q.id, ...(({ optionKey, flagged, seconds }) => ({ optionKey, flagged, seconds }))(saved.get(q.id)) })),
      };
    }
    return {
      id: attempt.id, status, serverNow: new Date().toISOString(), parts: plan.parts.length, part, otherDevice,
      next: status === 'between_parts' ? plan.parts.find((p) => p.stage === current.stage + 1) : null,
      closed: status === 'between_parts' ? { stage: current.stage, byTime: current.submitted_how === 'time' } : null,
    };
  }

  // Run `fn` with the settled attempt. Targets are fetched first, outside the transaction.
  const act = async (req, fn) => {
    const targets = await targetsFor(req.user.id);
    return withStudent(req.user.id, async (db) => fn(db, await settle(db, req.user.id, targets), targets));
  };

  router.get('/baseline', requireUser, asyncHandler(async (req, res) => {
    res.json(await act(req, async (db, { attempt, parts }) => {
      let state = stateOf(attempt, parts);
      if (state === 'not_started' && E.bankGaps(await bank(db)).length) state = 'not_ready';
      const open = state === 'in_progress' ? parts.at(-1) : null;
      return { state, plan: B.summary(), serverNow: new Date().toISOString(), stage: parts.at(-1)?.stage ?? null, deadlineAt: open?.deadline_at ?? null,
        percent: state === 'finished' ? attempt.result.score.percent : null, finishedAt: attempt?.finished_at ?? null };
    }));
  }));

  async function startPart(db, attempt, stage, picked) {
    const seconds = B.secondsFor(B.stageOf(stage)), now = Date.now();
    await db.query('INSERT INTO attempt_parts (attempt_id, stage, question_ids, seconds_allowed, started_at, deadline_at) VALUES ($1,$2,$3,$4,$5,$6)',
      [attempt.id, stage, picked, seconds, new Date(now), new Date(now + seconds * 1000)]);
  }
  const NOT_READY = () => new ApiError(409, 'TEST_NOT_READY', 'The baseline test is still being prepared.');

  router.post('/baseline/start', requireUser, asyncHandler(async (req, res) => {
    const { deviceId } = deviceSchema.parse(req.body);
    res.json(await act(req, async (db, { attempt, parts }) => {
      if (!attempt) {
        const all = await bank(db);
        if (E.bankGaps(all).length) throw NOT_READY();
        const made = (await db.query('INSERT INTO attempts (user_id, device_id, device_seen_at) VALUES ($1,$2,now()) RETURNING *', [req.user.id, deviceId])).rows[0];
        await startPart(db, made, 1, E.pickStage(1, all).ids);
        return view(db, made, await partsOf(db, made.id), deviceId);
      }
      return view(db, attempt, parts, deviceId);
    }));
  }));

  router.post('/baseline/parts/:stage/start', requireUser, asyncHandler(async (req, res) => {
    const { deviceId } = deviceSchema.parse(req.body);
    const stage = Number(req.params.stage);
    res.json(await act(req, async (db, { attempt, parts }) => {
      requireDevice(attempt, deviceId);
      if (parts.some((p) => p.stage === stage)) return view(db, attempt, parts, deviceId);   // already started: carry on
      const before = parts.find((p) => p.stage === stage - 1);
      if (stage !== 2 || !before?.submitted_how) throw new ApiError(409, 'PART_NOT_READY', 'Finish the part you are on first.');
      const done = await asked(db, [before]);
      const saved = await answersOf(db, attempt.id);
      const strong = E.strongSections(done, new Set(done.filter((q) => saved.get(q.id)?.optionKey === q.correctKey).map((q) => q.id)));
      const { ids } = E.pickStage(stage, await bank(db), { strong, used: parts.flatMap((p) => p.question_ids) });
      if (!ids.length) throw NOT_READY();
      await startPart(db, attempt, stage, ids);
      return view(db, attempt, await partsOf(db, attempt.id), deviceId);
    }));
  }));

  router.get('/baseline/attempt', requireUser, asyncHandler(async (req, res) => {
    const deviceId = req.query.deviceId ? deviceSchema.shape.deviceId.parse(req.query.deviceId) : null;
    res.json(await act(req, async (db, { attempt, parts }) => {
      if (!attempt) throw new ApiError(404, 'TEST_NOT_STARTED', 'You have not started the test.');
      return view(db, attempt, parts, deviceId);
    }));
  }));

  // "Continue on this phone": this device takes the test over; the other can no longer save.
  router.post('/baseline/take', requireUser, asyncHandler(async (req, res) => {
    const { deviceId } = deviceSchema.parse(req.body);
    res.json(await act(req, async (db, { attempt, parts }) => {
      if (!attempt) throw new ApiError(404, 'TEST_NOT_STARTED', 'You have not started the test.');
      await claim(db, attempt, deviceId);
      return view(db, await attemptOf(db, req.user.id), parts, deviceId);
    }));
  }));

  // Saves answers. Also the heartbeat: with no changes it says "still here" and returns the server's time.
  router.put('/baseline/answers', requireUser, asyncHandler(async (req, res) => {
    const b = saveSchema.parse(req.body);
    res.json(await act(req, async (db, { attempt, parts }, targets) => {
      requireDevice(attempt, b.deviceId);
      await claim(db, attempt, b.deviceId);
      const part = parts.find((p) => p.stage === b.stage);
      if (!part) throw new ApiError(404, 'PART_NOT_FOUND', 'That part has not started.');
      const keys = new Map((await db.query('SELECT id, options FROM questions WHERE id = ANY($1)', [part.question_ids])).rows.map((q) => [q.id, q.options.map((o) => o.key)]));
      const saved = [], rejected = [];
      const now = Date.now();
      for (const c of b.changes) {
        if (!keys.has(c.questionId) || (c.optionKey && !keys.get(c.questionId).includes(c.optionKey))) { rejected.push({ questionId: c.questionId, reason: 'not_in_part' }); continue; }
        const at = Math.min(c.at, now);                           // never later than the moment it arrives
        const verdict = E.judgeSave({ deadlineAt: ms(part.deadline_at), submittedHow: part.submitted_how }, { at }, now, parts.some((p) => p.stage > part.stage));
        if (verdict !== 'ok') { rejected.push({ questionId: c.questionId, reason: verdict }); continue; }
        await db.query(
          `INSERT INTO attempt_answers (attempt_id, question_id, stage, option_key, flagged, seconds, client_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (attempt_id, question_id) DO UPDATE SET option_key = $4, flagged = $5, seconds = greatest(attempt_answers.seconds, $6), client_at = $7, updated_at = now()
             WHERE attempt_answers.client_at <= $7`,
          [attempt.id, c.questionId, part.stage, c.optionKey, c.flagged, Math.min(c.seconds, part.seconds_allowed), at]);
        saved.push(c.questionId);
      }
      if (saved.length && attempt.status === 'finished') await finish(db, attempt, targets);   // a late answer counts
      return { serverNow: new Date().toISOString(), saved, rejected, partClosed: !!part.submitted_how };
    }));
  }));

  router.post('/baseline/parts/:stage/submit', requireUser, asyncHandler(async (req, res) => {
    const { deviceId } = deviceSchema.parse(req.body);
    const stage = Number(req.params.stage);
    res.json(await act(req, async (db, { attempt, parts }, targets) => {
      requireDevice(attempt, deviceId);
      const part = parts.find((p) => p.stage === stage);
      if (!part) throw new ApiError(404, 'PART_NOT_FOUND', 'That part has not started.');
      if (!part.submitted_how) {
        await db.query("UPDATE attempt_parts SET submitted_how = 'student', submitted_at = $3 WHERE attempt_id = $1 AND stage = $2", [attempt.id, stage, new Date()]);
        if (stage === B.STAGES.length) await finish(db, attempt, targets);
      }
      return view(db, await attemptOf(db, req.user.id), await partsOf(db, attempt.id), deviceId);
    }));
  }));

  router.get('/baseline/result', requireUser, asyncHandler(async (req, res) => {
    res.json(await act(req, async (_db, { attempt }) => {
      if (attempt?.status !== 'finished') throw new ApiError(409, 'NOT_FINISHED', 'The test is not finished yet.');
      const { items, targets, ...result } = attempt.result;   // per-question detail stays here, for placement (R-07)
      return { ...result, finishedAt: attempt.finished_at };
    }));
  }));

  // Internal: the finished baseline, question by question, for placement (analytics-progress, R-07).
  router.get('/internal/baseline/:userId', requireInternal, asyncHandler(async (req, res) => {
    res.json(await act({ user: { id: req.params.userId } }, async (_db, { attempt }) => (attempt?.status === 'finished'
      ? { finished: true, finishedAt: attempt.finished_at, items: attempt.result.items }
      : { finished: false })));
  }));

  // Ends parts whose time is over even if the student never comes back.
  async function sweep() {
    const due = (await pool.query(`SELECT DISTINCT a.user_id FROM attempt_parts p JOIN attempts a ON a.id = p.attempt_id WHERE p.submitted_how IS NULL AND p.deadline_at < $1 LIMIT 500`,
      [new Date(Date.now() - E.SAVE_GRACE_MS)])).rows;
    for (const r of due) {
      const targets = await targetsFor(r.user_id);
      await withStudent(r.user_id, (db) => settle(db, r.user_id, targets));
    }
    return due.length;
  }

  return { router, sweep };
};
