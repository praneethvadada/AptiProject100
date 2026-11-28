// A student taking a staff test (R-18; AS-04, AS-05). One attempt each. The server keeps the clock; answers are saved one by
// one (and kept on the phone while offline); a part ends by itself when its time or the test's window is over.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser, requireInternal, callInternal } = require('./lib/common');
const B = require('./lib/blueprint');
const E = require('./lib/engine');
const X = require('./lib/exam');
const A = require('./lib/analysis');
const { targetsFor } = require('./lib/targets');

const AUTH_URL = process.env.AUTH_URL || 'http://localhost:4001';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const deviceSchema = z.object({ deviceId: z.string().min(8).max(64) });
// newAttempt: another go at a finished test, where more than one is allowed.
const startSchema = deviceSchema.extend({ newAttempt: z.boolean().optional() });
const saveSchema = deviceSchema.extend({
  attemptId: z.string().uuid().optional(),             // the attempt these answers belong to
  stage: z.number().int().min(1).max(10),
  changes: z.array(z.object({
    questionId: z.string().uuid(), optionKey: z.enum(['A', 'B', 'C', 'D', 'E']).nullable(), flagged: z.boolean(),
    seconds: z.number().int().min(0).max(36_000), at: z.number().int().positive(),
  })).max(200),
  // AS-08: leaving the test screen or full screen.
  events: z.array(z.object({ id: z.string().uuid(), kind: z.enum(['left', 'fullscreen_exit']), at: z.number().int().positive(), seconds: z.number().int().min(0).max(36_000) })).max(100).optional(),
});
const ms = (d) => (d ? new Date(d).getTime() : null);
const iso = (t) => (t === null || t === undefined ? null : new Date(t).toISOString());
const NOT_FOUND = () => new ApiError(404, 'TEST_NOT_FOUND', 'That test was not found.');

module.exports = (pool, { formOf }) => {
  const router = express.Router();

  // The batches a student belongs to. Without an answer, only tests open to everyone can be trusted.
  async function batchesOf(userId) {
    try { return { ids: (await callInternal(AUTH_URL, `/internal/scope/${encodeURIComponent(userId)}`)).batchIds, known: true }; }
    catch (e) { if (e.status === 404) return { ids: [], known: true }; console.warn(`[assessment] batches unavailable: ${e.message}`); return { ids: [], known: false }; }
  }
  const openingsFor = async (batchIds, testId = null) => {
    const rows = (await pool.query(
      `SELECT test_id, opens_at, closes_at, attempts FROM test_openings WHERE withdrawn_at IS NULL AND (batch_id IS NULL OR batch_id = ANY($1::uuid[])) AND ($2::uuid IS NULL OR test_id = $2)`,
      [batchIds, testId])).rows;
    const by = new Map();
    for (const r of rows) by.set(r.test_id, [...(by.get(r.test_id) ?? []), { opensAt: ms(r.opens_at), closesAt: ms(r.closes_at), attempts: r.attempts }]);
    return by;
  };
  // A topic test can be taken at any time once published (BT-07); every other test needs an opening.
  const standing = (test, openings, now) => (test.type === 'topic' ? { state: 'open', opensAt: null, closesAt: null, attempts: X.availability(openings, now).attempts } : X.availability(openings, now));
  // May the student have another go? Only after finishing one, while the test is open to them and attempts remain.
  const canRetry = (test, attempt, s) => attempt?.status === 'finished' && test.status === 'published' && s.state === 'open' && attempt.attempt_no < s.attempts;

  // The student's latest attempt: the only one that can be running.
  const attemptOf = async (db, userId, testId) => (await db.query('SELECT * FROM attempts WHERE user_id = $1 AND test_id = $2 ORDER BY attempt_no DESC LIMIT 1', [userId, testId])).rows[0] ?? null;
  const partsOf = async (db, attemptId) => (await db.query('SELECT * FROM attempt_parts WHERE attempt_id = $1 ORDER BY stage', [attemptId])).rows;
  const answersOf = async (db, attemptId) => new Map((await db.query('SELECT question_id, option_key AS "optionKey", flagged, seconds FROM attempt_answers WHERE attempt_id = $1', [attemptId])).rows.map((r) => [r.question_id, r]));
  const formRow = async (db, testId, userId, no) => (await db.query('SELECT sections FROM test_forms WHERE test_id = $1 AND user_id = $2 AND attempt_no = $3', [testId, userId, no])).rows[0];
  const questionsOf = async (db, ids) => new Map((await db.query(
    'SELECT id, section, topic_slug AS "topicSlug", level, stem, options, correct_key AS "correctKey", context FROM questions WHERE id = ANY($1)', [ids])).rows.map((q) => [q.id, q]));

  async function withAttempt(userId, testId, fn) {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`exam:${userId}:${testId}`]);
      const out = await fn(db);
      await db.query('COMMIT');
      return out;
    } catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; } finally { db.release(); }
  }
  const testById = async (id, db = pool) => (UUID.test(id) ? (await db.query("SELECT * FROM tests WHERE id = $1 AND status <> 'draft'", [id])).rows[0] : null) ?? null;

  const startPart = (db, attempt, p, startAt, endAt, over = false) => db.query(
    `INSERT INTO attempt_parts (attempt_id, stage, question_ids, seconds_allowed, started_at, deadline_at, submitted_how, submitted_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [attempt.id, p.stage, p.questionIds, Math.max(0, Math.round((endAt - startAt) / 1000)), new Date(startAt), new Date(endAt), over ? 'time' : null, over ? new Date(endAt) : null]);

  async function finish(db, test, attempt) {
    const form = await formRow(db, test.id, attempt.user_id, attempt.attempt_no);
    const parts = await partsOf(db, attempt.id);
    const result = X.mark(form.sections, await questionsOf(db, form.sections.flatMap((s) => s.questionIds)), await answersOf(db, attempt.id), Number(test.negative));
    const used = parts.reduce((t, p) => t + Math.min(Math.max(0, ms(p.submitted_at ?? p.deadline_at) - ms(p.started_at)), p.seconds_allowed * 1000), 0);
    result.minutes = Math.max(1, Math.round(used / 60_000));
    const names = X.partsFor(test, form);
    result.timedOut = parts.filter((p) => p.submitted_how === 'time').map((p) => names[p.stage - 1].title);
    await db.query("UPDATE attempts SET status = 'finished', finished_at = coalesce(finished_at, $3), result = $2::jsonb WHERE id = $1",
      [attempt.id, JSON.stringify(result), new Date(Math.max(...parts.map((p) => ms(p.submitted_at ?? p.deadline_at))))]);
  }

  /**
   * Brings an attempt up to date: ends a part whose time is over, starts the next timed section when it is due and marks
   * the test once the last part has ended. `asking`: the student's phone is waiting for the answer.
   */
  async function settle(db, test, userId, { asking = false } = {}) {
    let attempt = await attemptOf(db, userId, test.id);
    if (!attempt || attempt.status === 'finished') return { attempt, parts: attempt ? await partsOf(db, attempt.id) : [] };
    const plan = X.partsFor(test, await formRow(db, test.id, userId, attempt.attempt_no));
    for (;;) {
      await db.query("UPDATE attempt_parts SET submitted_how = 'time', submitted_at = deadline_at WHERE attempt_id = $1 AND submitted_how IS NULL AND deadline_at < $2", [attempt.id, new Date()]);
      const parts = await partsOf(db, attempt.id), last = parts.at(-1);
      if (!last.submitted_how) return { attempt, parts };
      if (last.stage >= plan.length) { await finish(db, test, attempt); attempt = await attemptOf(db, userId, test.id); return { attempt, parts }; }
      const now = Date.now(), at = X.nextStart(ms(last.submitted_at), now, asking);
      if (at === null) return { attempt, parts };
      const next = plan[last.stage], end = X.deadline(at, next.seconds, ms(attempt.closes_at));
      await startPart(db, attempt, next, at, end, end <= now);
    }
  }

  const claim = (db, attempt, deviceId) => db.query('UPDATE attempts SET device_id = $2, device_seen_at = now() WHERE id = $1', [attempt.id, deviceId]);
  const mayWrite = (attempt, deviceId) => E.deviceMayWrite({ deviceId: attempt.device_id, deviceSeenAt: ms(attempt.device_seen_at) }, deviceId, Date.now());
  function requireDevice(attempt, deviceId) {
    if (!attempt) throw new ApiError(404, 'TEST_NOT_STARTED', 'You have not started this test.');
    if (!mayWrite(attempt, deviceId)) throw new ApiError(409, 'OTHER_DEVICE', 'This test is open on another device.');
  }

  const sectionName = (key) => B.SECTIONS[key]?.name ?? 'Questions';
  // The attempt as the student sees it: the part in hand, never an answer key.
  async function view(db, test, attempt, parts, deviceId) {
    let otherDevice = false;
    if (deviceId && attempt.status !== 'finished') { if (mayWrite(attempt, deviceId)) await claim(db, attempt, deviceId); else otherDevice = true; }
    const form = await formRow(db, test.id, attempt.user_id, attempt.attempt_no);
    const plan = X.partsFor(test, form);
    const current = parts.at(-1);
    let part = null;
    if (attempt.status !== 'finished' && current && !current.submitted_how) {
      const qs = await questionsOf(db, current.question_ids);
      const saved = await answersOf(db, attempt.id);
      // Which section of the test each question belongs to.
      const home = new Map(form.sections.flatMap((s, i) => s.questionIds.map((id) => [id, { key: String(i), name: s.name }])));
      part = {
        stage: current.stage, title: plan[current.stage - 1].title, startedAt: current.started_at, deadlineAt: current.deadline_at, secondsAllowed: current.seconds_allowed,
        questions: current.question_ids.map((id, i) => { const q = qs.get(id); return { id, no: i + 1, section: home.get(id).key, sectionName: home.get(id).name || sectionName(q.section), stem: q.stem, options: q.options.map(({ key, text }) => ({ key, text })), context: q.context }; }),
        answers: current.question_ids.filter((id) => saved.has(id)).map((id) => ({ questionId: id, ...(({ optionKey, flagged, seconds }) => ({ optionKey, flagged, seconds }))(saved.get(id)) })),
      };
    }
    const full = part ? plan[part.stage - 1].seconds : 0;
    return {
      id: attempt.id, testId: test.id, title: test.title, status: attempt.status === 'finished' ? 'finished' : 'in_progress', serverNow: new Date().toISOString(),
      parts: plan.length, otherDevice, part, next: null, closed: null, negative: Number(test.negative), closesAt: iso(ms(attempt.closes_at)),
      // Set when the window leaves less than the part's own time (wireframe L15-S3).
      shortened: part && part.secondsAllowed < full ? { seconds: part.secondsAllowed, fullSeconds: full } : null,
    };
  }

  const act = (req, fn, options) => {
    const { id } = req.params;
    return testById(id).then((test) => {
      if (!test) throw NOT_FOUND();
      return withAttempt(req.user.id, test.id, async (db) => fn(db, test, await settle(db, test, req.user.id, options)));
    });
  };

  router.use('/my/tests', requireUser);

  // Everything a student can see: what is open or coming, topic tests, and results (wireframe L14).
  router.get('/my/tests', asyncHandler(async (req, res) => {
    const batches = await batchesOf(req.user.id);
    const openings = await openingsFor(batches.ids);
    // Later attempts replace earlier ones in the map.
    const mine = new Map((await pool.query('SELECT * FROM attempts WHERE user_id = $1 ORDER BY attempt_no', [req.user.id])).rows.map((a) => [a.test_id ?? 'baseline', a]));
    const ids = [...new Set([...openings.keys(), ...[...mine.keys()].filter((k) => k !== 'baseline')])];
    const tests = (await pool.query("SELECT * FROM tests WHERE (status = 'published' AND (type = 'topic' OR id = ANY($1::uuid[]))) OR (status <> 'draft' AND id = ANY($2::uuid[])) ORDER BY title", [ids, [...mine.keys()].filter((k) => k !== 'baseline')])).rows;
    const now = Date.now();
    const rows = [];
    for (const t of tests) {
      let a = mine.get(t.id);
      // A test left unfinished may have ended since; bring it up to date before showing it.
      if (a?.status === 'in_progress') a = await withAttempt(req.user.id, t.id, async (db) => (await settle(db, t, req.user.id)).attempt);
      const s = standing(t, openings.get(t.id) ?? [], now);
      const state = a ? (a.status === 'finished' ? 'finished' : 'in_progress') : t.status === 'published' ? s.state : 'none';
      if (state === 'none') continue;
      const retry = canRetry(t, a, s);
      rows.push({
        id: t.id, type: t.type, title: t.title, state, questions: questionCount(t), minutes: t.minutes, topicSlug: t.meta?.topicSlug ?? null,
        opensAt: a ? null : iso(s.opensAt), closesAt: a && !retry ? iso(ms(a.closes_at)) : iso(s.closesAt),
        percent: a?.status === 'finished' ? a.result.score.percent : null, finishedAt: a?.finished_at ?? null,
        attemptsUsed: a?.attempt_no ?? 0, attemptsAllowed: Math.max(s.attempts, a?.attempt_no ?? 0), canRetry: retry,
      });
    }
    const base = mine.get('baseline');
    res.json({ serverNow: new Date().toISOString(), complete: batches.known, tests: rows,
      baseline: base?.status === 'finished' ? { percent: base.result.score.percent, finishedAt: base.finished_at } : null });
  }));
  const questionCount = (t) => (t.type === 'final' ? B.summary().questions : t.sections.reduce((n, s) => n + s.questions, 0));

  // Before starting: the sections, the time there really is and the mark rule.
  router.get('/my/tests/:id', asyncHandler(async (req, res) => {
    const test = await testById(req.params.id);
    if (!test) throw NOT_FOUND();
    const batches = await batchesOf(req.user.id);
    const openings = (await openingsFor(batches.ids, test.id)).get(test.id) ?? [];
    const out = await withAttempt(req.user.id, test.id, async (db) => {
      const { attempt } = await settle(db, test, req.user.id);
      const s = standing(test, openings, Date.now());
      const state = attempt ? (attempt.status === 'finished' ? 'finished' : 'in_progress') : test.status === 'published' ? s.state : 'none';
      if (state === 'none') throw batches.known ? NOT_FOUND() : new ApiError(503, 'UPSTREAM_UNAVAILABLE', 'Your batch cannot be checked just now. Try again shortly.');
      const final = test.type === 'final';
      const needsBaseline = final && !(await db.query("SELECT 1 FROM attempts WHERE user_id = $1 AND kind = 'baseline' AND status = 'finished'", [req.user.id])).rowCount;
      const sections = final ? B.summary().parts.map((p) => ({ name: p.title, questions: p.questions, minutes: p.minutes }))
        : test.sections.map((x) => ({ name: x.name, questions: x.questions, minutes: test.timing === 'sections' ? x.minutes : null }));
      const whole = test.minutes * 60;
      const retry = canRetry(test, attempt, s);
      return {
        id: test.id, type: test.type, title: test.title, state, timing: test.timing, minutes: test.minutes, negative: Number(test.negative), questions: questionCount(test), sections,
        opensAt: iso(s.opensAt), closesAt: attempt && !retry ? iso(ms(attempt.closes_at)) : iso(s.closesAt), serverNow: new Date().toISOString(),
        secondsIfStartedNow: state === 'open' || retry ? X.secondsIfStartedNow([{ seconds: whole }], Date.now(), s.closesAt) : null, needsBaseline,
        attemptsUsed: attempt?.attempt_no ?? 0, attemptsAllowed: Math.max(s.attempts, attempt?.attempt_no ?? 0), canRetry: retry,
      };
    });
    res.json(out);
  }));

  router.post('/my/tests/:id/start', asyncHandler(async (req, res) => {
    const { deviceId, newAttempt } = startSchema.parse(req.body);
    const test = await testById(req.params.id);
    if (!test) throw NOT_FOUND();
    const existing = await attemptOf(pool, req.user.id, test.id);
    // The number of the attempt to begin now, or null to carry on with what there is.
    const next = !existing ? 1 : newAttempt && existing.status === 'finished' ? existing.attempt_no + 1 : null;
    let window = null;
    if (next) {
      const batches = await batchesOf(req.user.id);
      const s = standing(test, (await openingsFor(batches.ids, test.id)).get(test.id) ?? [], Date.now());
      if (test.status !== 'published' || s.state !== 'open') {
        if (!batches.known) throw new ApiError(503, 'UPSTREAM_UNAVAILABLE', 'Your batch cannot be checked just now. Try again shortly.');
        if (s.state === 'upcoming') throw new ApiError(409, 'NOT_OPEN_YET', 'This test is not open yet.');
        if (s.state === 'missed' || existing) throw new ApiError(409, 'WINDOW_CLOSED', 'This test has closed.');
        throw NOT_FOUND();
      }
      if (next > s.attempts) throw new ApiError(409, 'NO_ATTEMPTS_LEFT', 'You have used all your attempts at this test.');
      window = s;
      await formOf(test, req.user.id, next);              // the attempt's own paper, made before the clock starts
    }
    res.json(await withAttempt(req.user.id, test.id, async (db) => {
      let { attempt, parts } = await settle(db, test, req.user.id, { asking: true });
      // Asked twice at once: the first request began it, and the second carries on with it.
      if (window && (attempt?.attempt_no ?? 0) === next - 1 && (!attempt || attempt.status === 'finished')) {
        const now = Date.now();
        attempt = (await db.query('INSERT INTO attempts (user_id, kind, test_id, closes_at, device_id, device_seen_at, attempt_no) VALUES ($1,$2,$3,$4,$5,now(),$6) RETURNING *',
          [req.user.id, `test:${test.id}`, test.id, window.closesAt === null ? null : new Date(window.closesAt), deviceId, next])).rows[0];
        const first = X.partsFor(test, await formRow(db, test.id, req.user.id, next))[0];
        await startPart(db, attempt, first, now, X.deadline(now, first.seconds, window.closesAt));
        parts = await partsOf(db, attempt.id);
      }
      return view(db, test, attempt, parts, deviceId);
    }));
  }));

  router.get('/my/tests/:id/attempt', asyncHandler(async (req, res) => {
    const deviceId = req.query.deviceId ? deviceSchema.shape.deviceId.parse(req.query.deviceId) : null;
    res.json(await act(req, async (db, test, { attempt, parts }) => {
      if (!attempt) throw new ApiError(404, 'TEST_NOT_STARTED', 'You have not started this test.');
      return view(db, test, attempt, parts, deviceId);
    }, { asking: true }));
  }));

  router.post('/my/tests/:id/take', asyncHandler(async (req, res) => {
    const { deviceId } = deviceSchema.parse(req.body);
    res.json(await act(req, async (db, test, { attempt, parts }) => {
      if (!attempt) throw new ApiError(404, 'TEST_NOT_STARTED', 'You have not started this test.');
      await claim(db, attempt, deviceId);
      return view(db, test, await attemptOf(db, req.user.id, test.id), parts, deviceId);
    }, { asking: true }));
  }));

  // Saves answers; with no changes it is the heartbeat. Answers given in time but held without a connection are accepted
  // for a while after their part has ended (see judge).
  router.put('/my/tests/:id/answers', asyncHandler(async (req, res) => {
    const b = saveSchema.parse(req.body);
    const test = await testById(req.params.id);
    if (!test) throw NOT_FOUND();
    res.json(await withAttempt(req.user.id, test.id, async (db) => {
      // When the phone was last heard from, before this call counts.
      const before = await attemptOf(db, req.user.id, test.id);
      if (before && b.attemptId && b.attemptId !== before.id) {      // meant for an earlier attempt, which is over
        return { serverNow: new Date().toISOString(), saved: [], rejected: b.changes.map((c) => ({ questionId: c.questionId, reason: 'submitted' })), partClosed: true };
      }
      requireDevice(before, b.deviceId);
      const heardAt = ms(before.device_seen_at) ?? 0;
      const { attempt, parts } = await settle(db, test, req.user.id);
      await claim(db, attempt, b.deviceId);
      const part = parts.find((p) => p.stage === b.stage);
      if (!part) throw new ApiError(404, 'PART_NOT_FOUND', 'That part has not started.');
      const keys = new Map((await db.query('SELECT id, options FROM questions WHERE id = ANY($1)', [part.question_ids])).rows.map((q) => [q.id, q.options.map((o) => o.key)]));
      const saved = [], rejected = [], now = Date.now();
      for (const c of b.changes) {
        if (!keys.has(c.questionId) || (c.optionKey && !keys.get(c.questionId).includes(c.optionKey))) { rejected.push({ questionId: c.questionId, reason: 'not_in_part' }); continue; }
        const at = Math.min(c.at, now);
        const verdict = X.judge({ deadlineAt: ms(part.deadline_at), submittedHow: part.submitted_how }, { at }, now, heardAt);
        if (verdict !== 'ok') { rejected.push({ questionId: c.questionId, reason: verdict }); continue; }
        await db.query(
          `INSERT INTO attempt_answers (attempt_id, question_id, stage, option_key, flagged, seconds, client_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (attempt_id, question_id) DO UPDATE SET option_key = $4, flagged = $5, seconds = greatest(attempt_answers.seconds, $6), client_at = $7, updated_at = now()
             WHERE attempt_answers.client_at <= $7`,
          [attempt.id, c.questionId, part.stage, c.optionKey, c.flagged, Math.min(c.seconds, part.seconds_allowed), at]);
        saved.push(c.questionId);
      }
      // Kept once each; a later report of the same one may know how long the student was away. No more than a few hundred.
      for (const e of b.events ?? []) {
        await db.query(
          `INSERT INTO attempt_events (attempt_id, event_id, kind, at, seconds)
           SELECT $1,$2,$3,$4,$5 WHERE (SELECT count(*) FROM attempt_events WHERE attempt_id = $1) < 500
           ON CONFLICT (attempt_id, event_id) DO UPDATE SET seconds = greatest(attempt_events.seconds, $5)`,
          [attempt.id, e.id, e.kind, new Date(Math.min(e.at, now)), e.seconds]);
      }
      if (saved.length && attempt.status === 'finished') await finish(db, test, attempt);
      const fresh = (await partsOf(db, attempt.id)).find((p) => p.stage === part.stage);
      return { serverNow: new Date().toISOString(), saved, rejected, partClosed: !!fresh.submitted_how };
    }));
  }));

  router.post('/my/tests/:id/parts/:stage/submit', asyncHandler(async (req, res) => {
    const { deviceId } = deviceSchema.parse(req.body);
    const stage = Number(req.params.stage);
    const test = await testById(req.params.id);
    if (!test) throw NOT_FOUND();
    res.json(await withAttempt(req.user.id, test.id, async (db) => {
      const now = await settle(db, test, req.user.id);
      requireDevice(now.attempt, deviceId);
      const part = now.parts.find((p) => p.stage === stage);
      if (!part) throw new ApiError(404, 'PART_NOT_FOUND', 'That part has not started.');
      if (!part.submitted_how) await db.query("UPDATE attempt_parts SET submitted_how = 'student', submitted_at = $3 WHERE attempt_id = $1 AND stage = $2", [now.attempt.id, stage, new Date()]);
      const { attempt, parts } = await settle(db, test, req.user.id, { asking: true });
      return view(db, test, attempt, parts, deviceId);
    }));
  }));

  // ---- results and analysis (R-19; AS-06) ----
  // One of the student's finished attempts at a test (?attempt=n, else the latest), after bringing things up to date.
  async function finished(req) {
    const wanted = req.query.attempt === undefined ? null : Number(req.query.attempt);
    const { test, latest } = await act(req, async (_db, test, { attempt }) => ({ test, latest: attempt }));
    const all = (await pool.query("SELECT * FROM attempts WHERE user_id = $1 AND test_id = $2 AND status = 'finished' ORDER BY attempt_no", [req.user.id, test.id])).rows;
    const attempt = wanted === null ? all.at(-1) : all.find((a) => a.attempt_no === wanted);
    if (!attempt) throw new ApiError(409, 'NOT_FINISHED', 'This test is not finished yet.');
    return { test, attempt, all, latest };
  }
  // How often the student left the test screen or full screen in an attempt (AS-08).
  const focusOf = async (attemptId) => (await pool.query(
    `SELECT count(*) FILTER (WHERE kind = 'left')::int AS leaves, coalesce(sum(seconds) FILTER (WHERE kind = 'left'), 0)::int AS "awaySeconds",
            count(*) FILTER (WHERE kind = 'fullscreen_exit')::int AS "fullscreenExits" FROM attempt_events WHERE attempt_id = $1`, [attemptId])).rows[0];
  async function solutionsFor(test) {
    const [openings, running, last] = await Promise.all([
      pool.query('SELECT closes_at FROM test_openings WHERE test_id = $1 AND withdrawn_at IS NULL', [test.id]),
      pool.query("SELECT 1 FROM attempts WHERE test_id = $1 AND status = 'in_progress' LIMIT 1", [test.id]),
      pool.query("SELECT max(p.deadline_at) AS at FROM attempt_parts p JOIN attempts a ON a.id = p.attempt_id WHERE a.test_id = $1 AND p.submitted_how = 'time'", [test.id]),
    ]);
    const s = A.solutionsState({ type: test.type, openings: openings.rows.map((o) => ({ closesAt: ms(o.closes_at) })), running: running.rowCount > 0, lastTimedEnd: ms(last.rows[0].at), now: Date.now() });
    return { open: s.open, opensAt: iso(s.opensAt), reason: s.reason };
  }
  // The time each question is meant to take this student.
  async function targeted(userId, items) {
    const [targets, rows] = await Promise.all([targetsFor(userId), questionsOf(pool, items.map((i) => i.questionId))]);
    return items.map((i) => ({ ...i, targetSeconds: targets[i.topicSlug] || E.sectionTarget(rows.get(i.questionId).section) }));
  }

  router.get('/my/tests/:id/result', asyncHandler(async (req, res) => {
    const { test, attempt, all, latest } = await finished(req);
    const batches = await batchesOf(req.user.id);
    const standingNow = standing(test, (await openingsFor(batches.ids, test.id)).get(test.id) ?? [], Date.now());
    const { items, sections, ...result } = attempt.result;
    const analysis = A.analyse(await targeted(req.user.id, items), sections);
    const { total, answered, correct, ...speed } = analysis;          // the counts are already in the score
    res.json({ ...result, ...speed, testId: test.id, title: test.title, type: test.type, finishedAt: attempt.finished_at, closesAt: iso(ms(attempt.closes_at)), solutions: await solutionsFor(test),
      focus: await focusOf(attempt.id),
      attempt: attempt.attempt_no, attempts: all.map((a) => ({ no: a.attempt_no, percent: a.result.score.percent, finishedAt: a.finished_at })),
      attemptsAllowed: Math.max(standingNow.attempts, latest.attempt_no), canRetry: canRetry(test, latest, standingNow), running: latest.status !== 'finished' });
  }));

  // Every question with the right answer, the student's own and the worked solution, once the test is over for everyone.
  router.get('/my/tests/:id/solutions', asyncHandler(async (req, res) => {
    const { test, attempt } = await finished(req);
    const state = await solutionsFor(test);
    if (!state.open) throw new ApiError(409, 'SOLUTIONS_NOT_OPEN', 'The solutions are not open yet.', [state]);
    const form = await formRow(pool, test.id, req.user.id, attempt.attempt_no);
    const ids = form.sections.flatMap((s) => s.questionIds);
    const [saved, targets, rows] = await Promise.all([answersOf(pool, attempt.id), targetsFor(req.user.id),
      pool.query('SELECT id, section, topic_slug AS "topicSlug", stem, options, correct_key AS "correctKey", context, solution FROM questions WHERE id = ANY($1)', [ids])]);
    const byId = new Map(rows.rows.map((q) => [q.id, q]));
    let no = 0;
    res.json({ testId: test.id, title: test.title, attempt: attempt.attempt_no, sections: form.sections.map((s) => ({ name: s.name, questions: s.questionIds.map((id) => {
      const q = byId.get(id), a = saved.get(id), yourKey = a?.optionKey ?? null;
      return { id, no: ++no, topicSlug: q.topicSlug, stem: q.stem, context: q.context, options: q.options.map(({ key, text }) => ({ key, text })),
        correctKey: q.correctKey, yourKey, correct: yourKey === q.correctKey, seconds: a?.seconds ?? 0, targetSeconds: targets[q.topicSlug] || E.sectionTarget(q.section), solution: q.solution };
    }) })) });
  }));

  // Internal: the scores the progress page shows, and what learning gain is worked out from (spec 20).
  router.get('/internal/scores/:userId', requireInternal, asyncHandler(async (req, res) => {
    const rows = (await pool.query(
      `SELECT * FROM (SELECT DISTINCT ON (a.kind) a.kind, a.finished_at, a.result->'score' AS score, t.id AS "testId", t.title, t.type
                      FROM attempts a LEFT JOIN tests t ON t.id = a.test_id WHERE a.user_id = $1 AND a.status = 'finished' ORDER BY a.kind, a.attempt_no DESC) x
       ORDER BY finished_at DESC`, [req.params.userId])).rows;      // one score a test: the latest attempt
    const base = rows.find((r) => r.kind === 'baseline');
    const final = rows.find((r) => r.type === 'final');
    // Right answers out of all, with no marks taken off, so that the two can be compared.
    const right = (r) => Math.round((r.score.correct / (r.score.outOf ?? r.score.total)) * 100);
    res.json({
      baseline: base ? { percent: base.score.percent, takenAt: base.finished_at } : null,     // the baseline takes no marks off
      final: final ? { percent: right(final), takenAt: final.finished_at } : null,
      tests: rows.filter((r) => r.testId).map((r) => ({ testId: r.testId, name: r.title, type: r.type, percent: r.score.percent, takenAt: r.finished_at })),
    });
  }));

  // Ends parts whose time is over, and starts due sections, even if the student never comes back.
  async function sweep() {
    const due = (await pool.query(
      `SELECT DISTINCT a.user_id, a.test_id FROM attempts a WHERE a.test_id IS NOT NULL AND a.status = 'in_progress'
         AND NOT EXISTS (SELECT 1 FROM attempt_parts p WHERE p.attempt_id = a.id AND p.submitted_how IS NULL AND p.deadline_at >= now()) LIMIT 500`)).rows;
    for (const r of due) {
      const test = await testById(r.test_id);
      await withAttempt(r.user_id, r.test_id, (db) => settle(db, test, r.user_id));
    }
    return due.length;
  }

  return { router, sweep };
};
