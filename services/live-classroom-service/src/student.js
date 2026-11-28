// The student's side (R-22; LC-01, LC-02; wireframes L18, L19): join with the code, read the session, vote.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser, callInternal } = require('./lib/common');
const L = require('./lib/live');
const hub = require('./hub');

const AUTH_URL = process.env.AUTH_URL || 'http://localhost:4001';
const NO_CLASS = () => new ApiError(404, 'CODE_NOT_FOUND', 'Check the code on the projector. It has 6 digits.');
const voteSchema = z.object({ no: z.number().int().min(1), optionKey: z.enum(['A', 'B', 'C', 'D', 'E']) });

module.exports = (store) => {
  const { pool } = store;
  const router = express.Router();
  const learner = [requireUser, (req, _res, next) => next(req.user.role === 'student' ? undefined : new ApiError(403, 'STUDENTS_ONLY', 'Only students join a live class.'))];

  router.post('/my/join', learner, asyncHandler(async (req, res) => {
    const code = String(req.body?.code ?? '').replace(/\D/g, '');
    if (code.length !== 6) throw NO_CLASS();
    await store.expire();
    const found = (await pool.query("SELECT * FROM sessions WHERE code = $1 ORDER BY status = 'open' DESC, ended_at DESC LIMIT 1", [code])).rows[0];
    if (!found || (found.status === 'ended' && Date.now() - L.ms(found.ended_at) > L.REMEMBER_MS)) throw NO_CLASS();
    const joined = (await pool.query('SELECT 1 FROM participants WHERE session_id = $1 AND user_id = $2', [found.id, req.user.id])).rowCount > 0;
    if (found.status === 'ended') throw new ApiError(410, 'SESSION_ENDED', `${found.trainer_name} ended the session at ${L.timeIST(found.ended_at)}.`);
    if (!joined) {
      // Only the batch the class is for. The code on a wall is not enough by itself.
      const scope = await callInternal(AUTH_URL, `/internal/scope/${encodeURIComponent(req.user.id)}`).catch((e) => { console.warn(`[live] batches unavailable: ${e.message}`); throw new ApiError(503, 'UPSTREAM_UNAVAILABLE', 'You cannot be checked into the class just now. Try again.'); });
      if (!scope.batchIds.includes(found.batch_id)) throw new ApiError(403, 'OTHER_BATCH', `This class is for ${found.batch_name}. Ask your trainer.`);
      const me = (await callInternal(AUTH_URL, '/internal/students', { method: 'POST', body: { ids: [req.user.id] } }).catch(() => ({ students: [] }))).students[0];
      await store.inTransaction(async (db) => {
        const s = await store.session(found.id, db, 'FOR UPDATE');
        if (s.status !== 'open') throw new ApiError(410, 'SESSION_ENDED', `${s.trainer_name} ended the session.`);
        if ((await db.query('SELECT 1 FROM participants WHERE session_id = $1 AND user_id = $2', [s.id, req.user.id])).rowCount) return;
        const n = (await db.query('SELECT count(*)::int AS n FROM participants WHERE session_id = $1', [s.id])).rows[0].n;
        if (n >= L.CAPACITY) throw new ApiError(409, 'SESSION_FULL', `A class can have up to ${L.CAPACITY} phones. Ask ${s.trainer_name} to open a second session, or follow on the projector.`);
        const late = L.lateness(await store.questions(s.id, db), s, Date.now());
        await db.query('INSERT INTO participants (session_id, user_id, name, roll_number, missed, joined_during) VALUES ($1,$2,$3,$4,$5,$6)',
          [s.id, req.user.id, me?.name ?? null, me?.rollNumber ?? null, late.missed, late.during]);
      });
    }
    res.json({ sessionId: found.id });
  }));

  async function mine(req) {
    const s = await store.session(req.params.id);
    const p = s && (await pool.query('SELECT * FROM participants WHERE session_id = $1 AND user_id = $2', [s.id, req.user.id])).rows[0];
    if (!p) throw new ApiError(404, 'NOT_JOINED', 'Join the class with its code first.');
    return { s, p };
  }

  router.get('/my/sessions/:id', learner, asyncHandler(async (req, res) => {
    await store.expire();
    const { s, p } = await mine(req);
    const now = Date.now();
    if (now - L.ms(p.seen_at) > 10_000) await pool.query('UPDATE participants SET seen_at = now() WHERE session_id = $1 AND user_id = $2', [s.id, req.user.id]);
    const stage = L.stageNow(s, now);
    let question = null;
    if (s.status === 'open' && s.stage !== 'lobby') {
      const q = await store.question(s.id, s.current_no);
      const vote = (await pool.query('SELECT option_key FROM votes WHERE session_id = $1 AND no = $2 AND round = 1 AND user_id = $3', [s.id, q.no, req.user.id])).rows[0];
      // The chart and the right answer leave the server only once the trainer shows them (LC-02).
      question = { no: q.no, stem: q.stem, options: L.plain(q.options), closesAt: s.closes_at, myVote: vote?.option_key ?? null,
        ...(stage === 'revealed' ? { correctKey: q.correct_key, chart: L.chart(q.options, await store.votesFor(s.id, q.no)).options } : {}) };
    }
    res.json({ id: s.id, title: s.title, batchName: s.batch_name, trainerName: s.trainer_name, status: s.status, stage, version: s.version, serverNow: new Date(now).toISOString(), endedAt: s.ended_at,
      question, joinedLate: p.missed > 0 ? { during: p.joined_during, missed: p.missed } : null, trainerAway: L.trainerAway(s, now) });
  }));

  router.put('/my/sessions/:id/vote', learner, asyncHandler(async (req, res) => {
    const b = voteSchema.parse(req.body);
    await mine(req);
    await store.inTransaction(async (db) => {
      const s = await store.session(req.params.id, db, 'FOR SHARE');     // the trainer cannot close or reveal half-way through
      const refused = L.voteRefusal(s, b.no, Date.now());
      if (refused) throw new ApiError(409, refused, refused === 'SESSION_ENDED' ? 'This class has ended.' : 'Voting on that question has closed.');
      const q = await store.question(s.id, b.no, db);
      if (!q.options.some((o) => o.key === b.optionKey)) throw new ApiError(400, 'NOT_AN_OPTION', 'Choose one of the answers shown.');
      await db.query(`INSERT INTO votes (session_id, no, user_id, option_key) VALUES ($1,$2,$3,$4)
        ON CONFLICT (session_id, no, round, user_id) DO UPDATE SET option_key = $4, answered_at = now()`, [s.id, b.no, req.user.id, b.optionKey]);
    });
    res.json({ received: true, no: b.no, optionKey: b.optionKey });
  }));

  router.get('/my/sessions/:id/events', learner, asyncHandler(async (req, res) => {
    const { s } = await mine(req);
    hub.open(res, s.id, req.user.id, s.version);
  }));

  return router;
};
