// Early open (R-05, LP-03): a trainer opens a locked topic early for one student or a whole batch, with a reason.
// A trainer can only do this for their own batches; an administrator for any. Every opening keeps who, when and why, even after it is withdrawn.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser } = require('./lib/common');
const P = require('./lib/progress');
const { scopeOf, getBatch } = require('./lib/scope');

const createSchema = z.object({
  topicSlug: z.string().min(1).max(80),
  scope: z.enum(['student', 'batch']),
  scopeId: z.string().min(1).max(64),
  reason: z.string().trim().min(3, 'Give a reason (at least 3 characters)').max(300, 'Keep the reason under 300 characters'),
}).strict();
const revokeSchema = z.object({ reason: z.string().trim().max(300).optional() }).strict();

module.exports = (pool) => {
  const router = express.Router();

  const onlyTrainerOrAdmin = (req, _res, next) => (['trainer', 'admin'].includes(req.user?.role) ? next()
    : next(new ApiError(403, 'FORBIDDEN', 'Only a trainer or an administrator can open topics early')));
  router.use('/openings', requireUser, onlyTrainerOrAdmin);

  // A trainer must own the batch. Fails closed: if auth-service cannot be asked, nothing is allowed.
  async function ownsBatch(user, batchId) {
    if (user.role === 'admin') return;
    const mine = await scopeOf(user.id, { fresh: true });
    if (!batchId || !mine?.batchIds?.includes(batchId)) throw new ApiError(403, 'NOT_YOUR_BATCH', 'That batch is not assigned to you');
  }

  const view = (r, byslug) => ({
    id: Number(r.id), topicSlug: r.topic_slug, topicName: byslug.get(r.topic_slug)?.name ?? r.topic_slug, topicCode: byslug.get(r.topic_slug)?.code ?? null,
    scope: r.scope, scopeId: r.scope_id, batchId: r.batch_id, reason: r.reason, openedBy: r.opened_by, openedByRole: r.opened_by_role, openedAt: r.opened_at,
    active: r.revoked_at === null, revokedAt: r.revoked_at, revokedBy: r.revoked_by, revokeReason: r.revoke_reason,
  });

  router.post('/openings', asyncHandler(async (req, res) => {
    const b = createSchema.parse(req.body);
    const topics = await P.getTopics();
    const topic = topics.find((t) => t.slug === b.topicSlug);
    if (!topic) throw new ApiError(404, 'TOPIC_NOT_FOUND', 'Topic not found');

    let batchId;
    if (b.scope === 'batch') {
      const batch = await getBatch(b.scopeId);
      if (!batch) throw new ApiError(404, 'BATCH_NOT_FOUND', 'Batch not found');
      batchId = batch.id;
      await ownsBatch(req.user, batchId);
    } else {
      const s = await scopeOf(b.scopeId, { fresh: true });
      if (!s || s.role !== 'student') throw new ApiError(404, 'STUDENT_NOT_FOUND', 'Student not found');
      batchId = s.batchIds?.[0] ?? null;
      await ownsBatch(req.user, batchId);
      const st = (await P.statesFor(pool, b.scopeId, topics)).get(topic.slug);
      if (!st.locked && !st.openedEarly) throw new ApiError(409, 'ALREADY_OPEN', `${topic.name} is already open for this student.`);
    }

    try {
      const row = (await pool.query(
        `INSERT INTO topic_openings (topic_slug, scope, scope_id, batch_id, reason, opened_by, opened_by_role) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [topic.slug, b.scope, b.scopeId, batchId, b.reason, req.user.id, req.user.role])).rows[0];
      res.status(201).json({ opening: view(row, new Map(topics.map((t) => [t.slug, t]))) });
    } catch (e) {
      if (e.code === '23505') throw new ApiError(409, 'ALREADY_OPENED_EARLY', `${topic.name} is already opened early for this ${b.scope === 'batch' ? 'batch' : 'student'}.`);
      throw e;
    }
  }));

  // A trainer lists one of their batches (its own openings and those for its students); an administrator may list everything.
  router.get('/openings', asyncHandler(async (req, res) => {
    const batchId = req.query.batchId ? String(req.query.batchId) : null;
    if (req.user.role !== 'admin' || batchId) await ownsBatch(req.user, batchId);
    const all = req.query.includeWithdrawn === 'true';
    const rows = (await pool.query(
      `SELECT * FROM topic_openings WHERE ($1::text IS NULL OR batch_id = $1) ${all ? '' : 'AND revoked_at IS NULL'} ORDER BY id DESC LIMIT 300`, [batchId])).rows;
    const byslug = new Map((await P.getTopics()).map((t) => [t.slug, t]));
    res.json({ openings: rows.map((r) => view(r, byslug)) });
  }));

  // Withdraw an opening. Students who have already started the topic keep it open; the rest see it locked again.
  router.delete('/openings/:id', asyncHandler(async (req, res) => {
    const b = revokeSchema.parse(req.body ?? {});
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new ApiError(400, 'INVALID_ID', 'Invalid id');
    const row = (await pool.query('SELECT * FROM topic_openings WHERE id = $1', [id])).rows[0];
    if (!row) throw new ApiError(404, 'OPENING_NOT_FOUND', 'Opening not found');
    await ownsBatch(req.user, row.batch_id);
    if (row.revoked_at) throw new ApiError(409, 'ALREADY_WITHDRAWN', 'This opening was already withdrawn.');
    const out = (await pool.query('UPDATE topic_openings SET revoked_at = now(), revoked_by = $2, revoke_reason = $3 WHERE id = $1 RETURNING *', [id, req.user.id, b.reason || null])).rows[0];
    const byslug = new Map((await P.getTopics()).map((t) => [t.slug, t]));
    res.json({ opening: view(out, byslug) });
  }));

  return router;
};
