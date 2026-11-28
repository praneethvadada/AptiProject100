// Content studio items: writing, review, publishing and the change log. Rules live in lib/rules.js.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler } = require('../lib/common');
const R = require('../lib/rules');
const U = require('../lib/upstream');

const meta = {
  topicSlug: z.string().min(1).max(80),
  rights: z.enum(['owned', 'licensed', 'reference_only']),
  sourceTitle: z.string().trim().max(200).nullable(),
  sourcePage: z.string().trim().max(40).nullable(),
};
const createSchema = z.object({ type: z.enum(R.TYPES), topicSlug: meta.topicSlug, data: z.record(z.any()), rights: meta.rights.default('owned'), sourceTitle: meta.sourceTitle.optional(), sourcePage: meta.sourcePage.optional() }).strict();
const updateSchema = z.object({ topicSlug: meta.topicSlug, data: z.record(z.any()), rights: meta.rights, sourceTitle: meta.sourceTitle, sourcePage: meta.sourcePage }).partial().strict();
const noteRequired = z.object({ note: z.string().trim().min(3, 'Say why (at least 3 characters)').max(1000) }).strict();
const noteOptional = z.object({ note: z.string().trim().max(1000).optional() }).strict();
const { settle } = require('./reports');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = (pool) => {
  const router = express.Router();

  const row = (r) => r && ({
    id: r.id, type: r.type, topicSlug: r.topic_slug, status: r.status, version: r.version, data: r.data, flags: r.flags, rights: r.rights,
    sourceTitle: r.source_title, sourcePage: r.source_page, origin: r.origin, createdBy: r.created_by, createdByRole: r.created_by_role,
    submittedBy: r.submitted_by, submittedAt: r.submitted_at, reviewedBy: r.reviewed_by, reviewedAt: r.reviewed_at, reviewNote: r.review_note,
    publishedVersion: r.published_version, publishedPool: r.published_data?.pool ?? null, publishedAt: r.published_at, createdAt: r.created_at, updatedAt: r.updated_at,
  });

  // The approved mistakes (the published version of each), which questions may name.
  async function library(db) {
    const rows = (await db.query("SELECT topic_slug, published_data AS d FROM content_items WHERE type = 'misconception' AND published_version IS NOT NULL ORDER BY published_data->>'code'")).rows;
    return new Map(rows.map((r) => [r.d.code, { code: r.d.code, title: r.d.title, description: r.d.description, topicSlug: r.topic_slug }]));
  }
  async function context(db, item) {
    if (item.type !== 'question') return {};
    const others = (await db.query("SELECT data->>'stem' AS stem FROM content_items WHERE type = 'question' AND topic_slug = $1 AND status <> 'rejected' AND id <> $2", [item.topicSlug, item.id])).rows;
    return { library: await library(db), stems: new Set(others.map((o) => R.sameText(o.stem))) };
  }
  const check = async (db, item) => R.validate(item.type, R.parseDraft(item.type, item.data), await context(db, item));

  const log = (db, item, user, action, note = null, data = null) => db.query(
    'INSERT INTO item_history (item_id, by_user, by_role, action, version, note, data) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)',
    [item.id, user.id, user.role, action, item.version, note, data ? JSON.stringify(data) : null]);

  async function view(item, user) {
    const history = (await pool.query('SELECT at, by_user AS "by", by_role AS "role", action, version, note FROM item_history WHERE item_id = $1 ORDER BY id DESC LIMIT 100', [item.id])).rows;
    const names = await U.namesOf([item.createdBy, item.reviewedBy, item.submittedBy, ...history.map((h) => h.by)]);
    const problems = item.status === 'rejected' ? { errors: [], flags: [] } : await check(pool, item);
    return {
      item: { ...item, createdByName: names.get(item.createdBy) ?? null, reviewedByName: names.get(item.reviewedBy) ?? null, mine: item.createdBy === user.id },
      history: history.map((h) => ({ ...h, byName: names.get(h.by) ?? null, you: h.by === user.id })),
      actions: R.allowedActions(item, user),
      approveRefusal: R.refuse('approve', item, user),
      problems: problems.errors,                // what still stops this item being submitted or approved
    };
  }

  const getItem = async (db, id, lock = false) => {
    if (!UUID.test(id)) throw new ApiError(404, 'ITEM_NOT_FOUND', 'That item was not found');
    const r = (await db.query(`SELECT * FROM content_items WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
    if (!r) throw new ApiError(404, 'ITEM_NOT_FOUND', 'That item was not found');
    return row(r);
  };

  // Run one change on one item inside a transaction: lock it, check the person may do it, apply, record it.
  async function act(req, action, apply) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const item = await getItem(client, req.params.id, true);
      const why = R.refuse(action, item, req.user);
      if (why) throw new ApiError(action === 'approve' || action === 'send_back' || action === 'reject' || action === 'withdraw' ? 403 : 409, 'NOT_ALLOWED', why);
      await apply(client, item);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      if (e.code === '23505') throw new ApiError(409, 'DUPLICATE_CODE', 'Another mistake already uses that code');
      throw e;
    } finally { client.release(); }
  }
  const respond = async (req, res) => res.json(await view(await getItem(pool, req.params.id), req.user));

  // ---- reading ----
  router.get('/library', asyncHandler(async (_req, res) => res.json({ mistakes: [...(await library(pool)).values()] })));

  router.get('/stats', asyncHandler(async (req, res) => {
    const rows = (await pool.query(`SELECT type, status, count(*)::int AS n, count(*) FILTER (WHERE created_by = $1)::int AS mine FROM content_items WHERE origin <> 'sample' GROUP BY type, status`, [req.user.id])).rows;
    const published = (await pool.query("SELECT count(*)::int AS n FROM content_items WHERE type = 'question' AND published_version IS NOT NULL")).rows[0].n;
    const reported = (await pool.query("SELECT count(DISTINCT question_id)::int AS n FROM question_reports WHERE status = 'open'")).rows[0].n;
    res.json({ counts: rows, publishedQuestions: published, reportedQuestions: reported });
  }));

  router.get('/items', asyncHandler(async (req, res) => {
    const q = req.query;
    const page = Math.max(1, Number(q.page) || 1), limit = Math.min(100, Math.max(1, Number(q.limit) || 25));
    const where = [], vals = [];
    const add = (sql, v) => { vals.push(v); where.push(sql.replace('?', `$${vals.length}`)); };
    if (q.type && R.TYPES.includes(q.type)) add('type = ?', q.type);
    if (q.status && R.STATUSES.includes(q.status)) add('status = ?', q.status);
    if (q.topic) add('topic_slug = ?', String(q.topic));
    if (q.mine === 'true') add('created_by = ?', req.user.id);
    if (q.search) add("concat_ws(' ', data->>'stem', data->>'code', data->>'title', data->>'heading', data->>'meaning', data->>'problem') ILIKE ?", `%${String(q.search).replace(/[%_\\]/g, '\\$&')}%`);
    const cond = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (await pool.query(`SELECT count(*)::int AS n FROM content_items ${cond}`, vals)).rows[0].n;
    const rows = (await pool.query(`SELECT * FROM content_items ${cond} ORDER BY updated_at DESC, id LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`, [...vals, limit, (page - 1) * limit])).rows.map(row);
    const names = await U.namesOf(rows.map((r) => r.createdBy));
    res.json({ items: rows.map((r) => summary(r, req.user, names)), page, limit, total });
  }));

  const summary = (r, user, names) => ({
    id: r.id, type: r.type, topicSlug: r.topicSlug, status: r.status, version: r.version, publishedVersion: r.publishedVersion, origin: r.origin,
    title: r.type === 'question' ? r.data.stem : r.type === 'misconception' ? `${r.data.code} · ${r.data.title}` : r.type === 'concept_note' ? r.data.heading : r.type === 'formula_card' ? r.data.meaning || r.data.formula : r.data.problem,
    level: r.data.level ?? null, pool: r.data.pool ?? null, order: r.data.order ?? null,
    flags: r.flags, createdByName: names.get(r.createdBy) ?? null, mine: r.createdBy === user.id, submittedAt: r.submittedAt, updatedAt: r.updatedAt, reviewNote: r.reviewNote,
  });

  // Waiting for a reviewer: flagged items first, then the longest waiting.
  router.get('/review-queue', asyncHandler(async (req, res) => {
    if (!['content_reviewer', 'admin'].includes(req.user.role)) throw new ApiError(403, 'FORBIDDEN', 'Only a reviewer sees the review queue');
    const rows = (await pool.query(`SELECT * FROM content_items WHERE status = 'in_review' ORDER BY (jsonb_array_length(flags) > 0) DESC, submitted_at, id LIMIT 200`)).rows.map(row);
    const names = await U.namesOf(rows.map((r) => r.createdBy));
    res.json({ items: rows.map((r) => ({ ...summary(r, req.user, names), canApprove: R.refuse('approve', r, req.user) === null })) });
  }));

  router.get('/items/:id', asyncHandler(async (req, res) => res.json(await view(await getItem(pool, req.params.id), req.user))));

  // ---- writing ----
  router.post('/items', asyncHandler(async (req, res) => {
    const b = createSchema.parse(req.body);
    if (!(await U.topicExists(b.topicSlug))) throw new ApiError(400, 'UNKNOWN_TOPIC', 'Choose a topic from the roadmap');
    const data = R.parseDraft(b.type, b.data);
    const client = await pool.connect();
    let id;
    try {
      await client.query('BEGIN');
      const r = (await client.query(
        `INSERT INTO content_items (type, topic_slug, data, rights, source_title, source_page, created_by, created_by_role, updated_by)
         VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,$7) RETURNING *`, [b.type, b.topicSlug, JSON.stringify(data), b.rights, b.sourceTitle || null, b.sourcePage || null, req.user.id, req.user.role])).rows[0];
      id = r.id;
      await log(client, row(r), req.user, 'created', null, data);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      if (e.code === '23505') throw new ApiError(409, 'DUPLICATE_CODE', 'Another mistake already uses that code');
      throw e;
    } finally { client.release(); }
    res.status(201).json(await view(await getItem(pool, id), req.user));
  }));

  router.put('/items/:id', asyncHandler(async (req, res) => {
    const b = updateSchema.parse(req.body);
    if (b.topicSlug && !(await U.topicExists(b.topicSlug))) throw new ApiError(400, 'UNKNOWN_TOPIC', 'Choose a topic from the roadmap');
    await act(req, 'edit', async (db, item) => {
      const next = { ...item, topicSlug: b.topicSlug ?? item.topicSlug, data: b.data ? R.parseDraft(item.type, b.data) : item.data };
      // A mistake's code is how questions refer to it: once approved it does not change.
      if (item.type === 'misconception' && item.publishedVersion && next.data.code !== item.data.code) throw new ApiError(409, 'CODE_FIXED', 'The code of an approved mistake cannot change');
      const flags = item.status === 'in_review' ? (await check(db, next)).flags : item.flags;
      await db.query(
        `UPDATE content_items SET topic_slug = $2, data = $3::jsonb, rights = $4, source_title = $5, source_page = $6, flags = $7::jsonb, updated_by = $8, updated_at = now() WHERE id = $1`,
        [item.id, next.topicSlug, JSON.stringify(next.data), b.rights ?? item.rights, 'sourceTitle' in b ? b.sourceTitle || null : item.sourceTitle,
          'sourcePage' in b ? b.sourcePage || null : item.sourcePage, JSON.stringify(flags), req.user.id]);
      await log(db, item, req.user, 'edited', null, next.data);
    });
    await respond(req, res);
  }));

  router.post('/items/:id/submit', asyncHandler(async (req, res) => {
    await act(req, 'submit', async (db, item) => {
      const { errors, flags } = await check(db, item);
      if (errors.length) throw new ApiError(422, 'ITEM_INVALID', errors[0].message, errors);
      await db.query("UPDATE content_items SET status = 'in_review', flags = $2::jsonb, submitted_by = $3, submitted_at = now(), review_note = NULL, updated_at = now() WHERE id = $1",
        [item.id, JSON.stringify(flags), req.user.id]);
      await log(db, item, req.user, 'submitted');
    });
    await respond(req, res);
  }));

  router.post('/items/:id/approve', asyncHandler(async (req, res) => {
    const b = noteOptional.parse(req.body ?? {});
    await act(req, 'approve', async (db, item) => {
      if (item.rights === 'reference_only') throw new ApiError(422, 'REFERENCE_ONLY', 'This comes from a reference-only source, so it can never be shown to students.');
      const { errors } = await check(db, item);
      if (errors.length) throw new ApiError(422, 'ITEM_INVALID', errors[0].message, errors);
      await db.query(
        `UPDATE content_items SET status = 'approved', reviewed_by = $2, reviewed_at = now(), review_note = $3, published_version = version, published_data = data, published_at = now(), updated_at = now() WHERE id = $1`,
        [item.id, req.user.id, b.note || null]);
      await log(db, item, req.user, 'approved', b.note || null, item.data);
      await settle(db, item.id, 'approved_again', req.user.id);
      // Publish last, inside the transaction: if practice cannot be reached the approval is rolled back.
      // `item` is as it was before this approval, so it says which pool the previous version was in.
      if (item.type === 'question') await U.publishQuestion(item.id, R.toPublished(item, await library(db)), { pool: item.data.pool, wasAssessment: item.publishedPool === 'assessment' });
      else if (item.type === 'misconception') await U.publishMistake(item.data);
      else await U.publishLesson(item.id, R.toLesson(item));
    });
    await respond(req, res);
  }));

  const decide = (action, status, past) => asyncHandler(async (req, res) => {
    const b = noteRequired.parse(req.body ?? {});
    await act(req, action, async (db, item) => {
      await db.query('UPDATE content_items SET status = $2, reviewed_by = $3, reviewed_at = now(), review_note = $4, updated_at = now() WHERE id = $1', [item.id, status, req.user.id, b.note]);
      await log(db, item, req.user, past, b.note);
      if (past === 'rejected') await settle(db, item.id, 'rejected', req.user.id);   // sent back stays open until approved
    });
    await respond(req, res);
  });
  router.post('/items/:id/send-back', decide('send_back', 'sent_back', 'sent_back'));
  router.post('/items/:id/reject', decide('reject', 'rejected', 'rejected'));

  // A new version of approved content: students keep seeing the approved one until the new one is approved.
  router.post('/items/:id/revise', asyncHandler(async (req, res) => {
    await act(req, 'revise', async (db, item) => {
      await db.query("UPDATE content_items SET status = 'draft', version = version + 1, created_by = $2, created_by_role = $3, submitted_by = NULL, review_note = NULL, flags = '[]', updated_at = now() WHERE id = $1",
        [item.id, req.user.id, req.user.role]);
      await log(db, { ...item, version: item.version + 1 }, req.user, 'new_version');
    });
    await respond(req, res);
  }));

  router.post('/items/:id/withdraw', asyncHandler(async (req, res) => {
    const b = noteRequired.parse(req.body ?? {});
    await act(req, 'withdraw', async (db, item) => {
      if (item.type === 'misconception') {
        const used = (await db.query(
          `SELECT count(*)::int AS n FROM content_items q WHERE q.type = 'question' AND q.published_version IS NOT NULL
             AND EXISTS (SELECT 1 FROM jsonb_array_elements(q.published_data->'options') o WHERE o->>'mistakeCode' = $1)`, [item.data.code])).rows[0].n;
        if (used) throw new ApiError(409, 'MISTAKE_IN_USE', `${used} question${used === 1 ? '' : 's'} shown to students name this mistake. Change them first.`);
      }
      await db.query("UPDATE content_items SET status = 'sent_back', reviewed_by = $2, reviewed_at = now(), review_note = $3, published_version = NULL, published_data = NULL, published_at = NULL, updated_at = now() WHERE id = $1",
        [item.id, req.user.id, b.note]);
      await log(db, item, req.user, 'withdrawn', b.note);
      await settle(db, item.id, 'withdrawn', req.user.id);
      if (item.type === 'question') await U.unpublishQuestion(item.id, { wasAssessment: item.publishedPool === 'assessment' });
      else if (R.LESSON_TYPES.includes(item.type)) await U.unpublishLesson(item.id);
    });
    await respond(req, res);
  }));

  router.delete('/items/:id', asyncHandler(async (req, res) => {
    await act(req, 'delete', async (db, item) => {
      await log(db, item, req.user, 'deleted', null, item.data);
      await db.query('DELETE FROM content_items WHERE id = $1', [item.id]);
    });
    res.status(204).end();
  }));

  // The change log across all content, newest first.
  router.get('/history', asyncHandler(async (req, res) => {
    if (!['content_reviewer', 'admin'].includes(req.user.role)) throw new ApiError(403, 'FORBIDDEN', 'Only a reviewer or administrator sees the whole change log');
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const rows = (await pool.query('SELECT at, item_id AS "itemId", by_user AS "by", by_role AS "role", action, version, note FROM item_history ORDER BY id DESC LIMIT $1', [limit])).rows;
    const names = await U.namesOf(rows.map((r) => r.by));
    res.json({ entries: rows.map((r) => ({ ...r, byName: names.get(r.by) ?? null })) });
  }));

  return router;
};
