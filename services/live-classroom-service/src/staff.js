// The trainer's side (R-22): opening a session, showing questions, closing and revealing. Trainers see their own sessions;
// administrators any. The screen may be on a projector, so nothing here says which answer is right before the reveal.
const express = require('express');
const { z } = require('zod');
const QRCode = require('qrcode');
const { ApiError, asyncHandler, requireUser, callInternal } = require('./lib/common');
const L = require('./lib/live');
const hub = require('./hub');

const AUTH_URL = process.env.AUTH_URL || 'http://localhost:4001';
const PRACTICE_URL = process.env.QUIZPRACTICE_URL || 'http://localhost:4004';
const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const APP_URL = (process.env.STUDENT_APP_URL || 'http://localhost:13000').replace(/\/+$/, '');

const unavailable = (what) => (e) => { console.warn(`[live] ${what} unavailable: ${e.message}`); throw new ApiError(503, 'UPSTREAM_UNAVAILABLE', `The ${what} cannot be read just now. Try again shortly.`); };
const createSchema = z.object({ batchId: z.string().uuid(), title: z.string().trim().max(120).optional(), questionIds: z.array(z.string().uuid()).min(1, 'Choose at least one question.').max(L.MAX_QUESTIONS, `A session can hold up to ${L.MAX_QUESTIONS} questions.`) });
const showSchema = z.object({ no: z.number().int().min(1), seconds: z.number().int().min(10).max(600).nullable().optional() });

module.exports = (store) => {
  const { pool } = store;
  const router = express.Router();
  const staff = [requireUser, (req, _res, next) => next(['trainer', 'admin'].includes(req.user.role) ? undefined : new ApiError(403, 'FORBIDDEN', 'Only a trainer or an administrator runs a live class.'))];
  const topicNames = () => callInternal(CONTENT_URL, '/internal/topics').then((r) => new Map(r.topics.map((t) => [t.slug, t.name]))).catch(() => new Map());

  // ---- choosing questions: the approved practice questions ----
  router.get('/question-bank', staff, asyncHandler(async (_req, res) => {
    const [summary, names] = await Promise.all([callInternal(PRACTICE_URL, '/internal/practice/summary').catch(unavailable('question bank')), topicNames()]);
    res.json({ topics: summary.topics.map((t) => ({ slug: t.topicSlug, name: names.get(t.topicSlug) ?? t.topicSlug, questions: t.questionCount })).sort((a, b) => a.name.localeCompare(b.name)), maxQuestions: L.MAX_QUESTIONS });
  }));
  router.get('/question-bank/:topic', staff, asyncHandler(async (req, res) => {
    const r = await callInternal(PRACTICE_URL, `/internal/practice/bank?topic=${encodeURIComponent(req.params.topic)}`).catch(unavailable('question bank'));
    res.json({ questions: r.questions.map((q) => ({ id: q.id, level: q.level, stem: q.stem, options: L.plain(q.options) })) });
  }));

  // ---- sessions ----
  router.get('/sessions', staff, asyncHandler(async (req, res) => {
    await store.expire();
    const rows = (await pool.query(
      `SELECT s.id, s.title, s.code, s.status, s.batch_name AS "batchName", s.trainer_name AS "trainerName", s.created_at AS "createdAt", s.ended_at AS "endedAt",
              (SELECT count(*)::int FROM participants p WHERE p.session_id = s.id) AS joined, (SELECT count(*)::int FROM session_questions q WHERE q.session_id = s.id) AS questions
       FROM sessions s WHERE $1::uuid IS NULL OR s.trainer_id = $1 ORDER BY s.status = 'open' DESC, s.created_at DESC LIMIT 50`, [req.user.role === 'admin' ? null : req.user.id])).rows;
    res.json({ sessions: rows.map((r) => ({ ...r, code: r.status === 'open' ? r.code : null })) });
  }));

  router.post('/sessions', staff, asyncHandler(async (req, res) => {
    const b = createSchema.parse(req.body);
    const ids = [...new Set(b.questionIds)];
    if (req.user.role === 'trainer') {
      const scope = await callInternal(AUTH_URL, `/internal/scope/${encodeURIComponent(req.user.id)}`).catch(unavailable('list of your batches'));
      if (!scope.batchIds.includes(b.batchId)) throw new ApiError(403, 'NOT_YOUR_BATCH', 'You can run a class for your own batches only.');
    }
    await store.expire();
    const open = (await pool.query("SELECT count(*)::int AS n FROM sessions WHERE trainer_id = $1 AND status = 'open'", [req.user.id])).rows[0].n;
    if (open >= L.MAX_OPEN) throw new ApiError(409, 'TOO_MANY_OPEN', `You have ${open} sessions open. End one first.`);
    const [{ batch }, person, bank, names] = await Promise.all([
      callInternal(AUTH_URL, `/internal/batches/${b.batchId}`).catch((e) => (e.status === 404 ? Promise.reject(new ApiError(404, 'BATCH_NOT_FOUND', 'That batch was not found.')) : unavailable('batch')(e))),
      callInternal(AUTH_URL, `/internal/v1/people/${encodeURIComponent(req.user.id)}`).catch(unavailable('your account')),
      callInternal(PRACTICE_URL, '/internal/practice/bank', { method: 'POST', body: { ids } }).catch(unavailable('question bank')),
      topicNames(),
    ]);
    const byId = new Map(bank.questions.map((q) => [q.id, q]));
    const chosen = ids.map((id) => byId.get(id));
    if (chosen.some((q) => !q)) throw new ApiError(409, 'QUESTION_GONE', 'One of those questions is no longer available. Choose again.');
    const title = b.title || [...new Set(chosen.map((q) => names.get(q.topicSlug) ?? q.topicSlug))].slice(0, 3).join(', ');

    for (let tries = 0; ; tries++) {
      try {
        const id = await store.inTransaction(async (db) => {
          const code = L.newCode();
          // A code that ended recently is not reused, so "this class has ended" stays true.
          if ((await db.query('SELECT 1 FROM sessions WHERE code = $1 AND (status = \'open\' OR ended_at > now() - make_interval(secs => $2))', [code, L.REMEMBER_MS / 1000])).rowCount) throw Object.assign(new Error('code in use'), { code: '23505' });
          const s = (await db.query('INSERT INTO sessions (code, batch_id, batch_name, trainer_id, trainer_name, title) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
            [code, b.batchId, `${batch.collegeName} · ${batch.name}`, req.user.id, person.displayName || 'Your trainer', title.slice(0, 120)])).rows[0];
          for (const [i, q] of chosen.entries()) {
            await db.query('INSERT INTO session_questions (session_id, no, question_id, topic_slug, level, stem, options, correct_key) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)',
              [s.id, i + 1, q.id, q.topicSlug, q.level, q.stem, JSON.stringify(q.options), q.correctKey]);
          }
          return s.id;
        });
        return res.status(201).json(await view(await store.session(id)));
      } catch (e) { if (e.code !== '23505' || tries >= 20) throw e; }
    }
  }));

  const codes = new Map();                 // the QR picture for a code, drawn once
  async function qrFor(url) {
    if (!codes.has(url)) { if (codes.size > 200) codes.clear(); codes.set(url, await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })); }
    return codes.get(url);
  }
  async function view(s) {
    const now = Date.now();
    const [questions, votes, joined] = await Promise.all([
      store.questions(s.id),
      pool.query('SELECT no, count(*)::int AS n FROM votes WHERE session_id = $1 AND round = 1 GROUP BY no', [s.id]),
      pool.query('SELECT count(*)::int AS n FROM participants WHERE session_id = $1', [s.id]),
    ]);
    const answered = new Map(votes.rows.map((r) => [r.no, r.n]));
    const joinUrl = `${APP_URL}/live?code=${s.code}`;
    const open = s.status === 'open';
    const q = open && s.stage !== 'lobby' ? questions.find((x) => x.no === s.current_no) : null;
    const stage = L.stageNow(s, now);
    return {
      id: s.id, title: s.title, batchName: s.batch_name, trainerName: s.trainer_name, status: s.status, stage, version: s.version, serverNow: new Date(now).toISOString(), createdAt: s.created_at, endedAt: s.ended_at,
      code: open ? s.code : null, joinUrl: open ? joinUrl : null, qr: open ? await qrFor(joinUrl) : null,
      joined: joined.rows[0].n, connected: hub.count(s.id), capacity: L.CAPACITY,
      questions: questions.map((x) => ({ no: x.no, stem: x.stem, level: x.level, state: L.questionState(x, s, now), answered: answered.get(x.no) ?? 0 })),
      current: q ? { no: q.no, stem: q.stem, level: q.level, options: L.plain(q.options), closesAt: s.closes_at, answered: answered.get(q.no) ?? 0,
        ...(stage === 'revealed' ? { correctKey: q.correct_key, chart: L.chart(q.options, await store.votesFor(s.id, q.no)).options } : {}) } : null,
    };
  }

  async function own(req, db, lock) {
    const s = await store.session(req.params.id, db, lock);
    if (!s || (req.user.role !== 'admin' && s.trainer_id !== req.user.id)) throw store.notFound();
    return s;
  }
  router.get('/sessions/:id', staff, asyncHandler(async (req, res) => {
    await store.expire();
    let s = await own(req);
    // The console asks every second or so; this is how phones know the trainer's screen is there.
    if (s.status === 'open' && s.trainer_id === req.user.id && Date.now() - L.ms(s.trainer_seen_at) > 5000) {
      s = (await pool.query('UPDATE sessions SET trainer_seen_at = now() WHERE id = $1 RETURNING *', [s.id])).rows[0];
    }
    res.json(await view(s));
  }));

  // One change by the trainer: made with the session locked (votes in flight finish first), then phones are nudged.
  const change = (work) => asyncHandler(async (req, res) => {
    const s = await store.inTransaction(async (db) => {
      const before = await own(req, db, 'FOR UPDATE');
      const [sql, values] = await work(before, req, db);
      if (!sql) return before;
      return (await db.query(`UPDATE sessions SET ${sql}, version = version + 1, trainer_seen_at = now() WHERE id = $1 RETURNING *`, [before.id, ...values])).rows[0];
    });
    hub.nudge(s.id, s.version);
    res.json(await view(s));
  });
  const mustBeOpen = (s) => { if (s.status !== 'open') throw new ApiError(409, 'SESSION_ENDED', 'This session has ended.'); };
  const current = (s, db) => { if (s.stage === 'lobby' || !s.current_no) throw new ApiError(409, 'NO_QUESTION', 'No question is on screen.'); return store.question(s.id, s.current_no, db); };

  router.post('/sessions/:id/show', staff, change(async (s, req, db) => {
    mustBeOpen(s);
    const { no, seconds } = showSchema.parse(req.body);
    const q = await store.question(s.id, no, db);
    if (!q) throw new ApiError(404, 'QUESTION_NOT_FOUND', 'That question is not in this session.');
    if (q.revealed_at) throw new ApiError(409, 'ALREADY_REVEALED', 'The answer to that question has been shown, so it cannot be asked again.');
    await db.query('UPDATE session_questions SET shown_at = coalesce(shown_at, now()) WHERE session_id = $1 AND no = $2', [s.id, no]);
    return ["stage = 'voting', current_no = $2, closes_at = $3", [no, seconds ? new Date(Date.now() + seconds * 1000) : null]];
  }));
  router.post('/sessions/:id/close', staff, change(async (s, _req, db) => {
    mustBeOpen(s); await current(s, db);
    return s.stage === 'voting' ? ["stage = 'closed'", []] : [null];
  }));
  router.post('/sessions/:id/reveal', staff, change(async (s, _req, db) => {
    mustBeOpen(s); const q = await current(s, db);
    if (s.stage === 'revealed') return [null];
    await db.query('UPDATE session_questions SET revealed_at = now() WHERE session_id = $1 AND no = $2', [s.id, q.no]);
    return ["stage = 'revealed', closes_at = NULL", []];
  }));
  router.post('/sessions/:id/end', staff, change(async (s) => (s.status === 'ended' ? [null] : ["status = 'ended', ended_at = now(), closes_at = NULL", []])));

  return router;
};
