// Tests made by trainers and administrators (R-17; AS-01, AS-02): topic tests, progress checks, full and company-style
// mocks and the final test. A draft can be changed; publishing fixes its slots; each student then gets a form of their
// own with the same difficulty. Taking and marking a test is R-18.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser, callInternal } = require('./lib/common');
const D = require('./lib/design');
const B = require('./lib/blueprint');
const E = require('./lib/engine');

const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const AUTH_URL = process.env.AUTH_URL || 'http://localhost:4001';
const STAFF = ['trainer', 'admin'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_FORMS = 200;

const levels = z.object({ 1: z.number().int().min(0).max(200).optional(), 2: z.number().int().min(0).max(200).optional(), 3: z.number().int().min(0).max(200).optional() }).strict();
const section = z.object({
  name: z.string().trim().min(2).max(60), questions: z.number().int().min(1).max(200), minutes: z.number().int().min(1).max(300).nullable().optional(),
  topics: z.array(z.string().max(80)).max(100).optional(), trackCodes: z.array(z.string().regex(/^[A-Z]$/)).max(8).optional(), levels: levels.nullable().optional(),
}).strict();
const editable = {
  title: z.string().trim().min(3).max(120), timing: z.enum(['total', 'sections']), minutes: z.number().int().min(1).max(600),
  negative: z.number().min(0).max(1), sections: z.array(section).min(1).max(10),
};
const createSchema = z.object({
  type: z.enum(D.TYPES), topicSlug: z.string().max(80).optional(), week: z.number().int().optional(), company: z.string().max(12).optional(),
  version: z.enum(['classroom', 'full']).optional(), questions: z.number().int().min(1).max(200).optional(),
  title: editable.title.optional(), timing: editable.timing.optional(), minutes: editable.minutes.optional(), negative: editable.negative.optional(), sections: editable.sections.optional(),
}).strict();
const changeSchema = z.object(editable).partial().strict();
// batchId left out: every student. opensAt left out: now. closesAt left out: stays open.
const openingSchema = z.object({ batchId: z.string().uuid().nullable().optional(), opensAt: z.string().datetime({ offset: true }).optional(), closesAt: z.string().datetime({ offset: true }).nullable().optional(), attempts: z.number().int().min(1).max(5).optional() }).strict();
const formsSchema = z.object({ userIds: z.array(z.string().uuid()).min(1).max(MAX_FORMS) }).strict();

const staffOnly = (req, _res, next) => (STAFF.includes(req.user.role) ? next() : next(new ApiError(403, 'FORBIDDEN', 'Only a trainer or an administrator works with tests')));
const invalid = (problems) => new ApiError(422, 'TEST_INVALID', problems[0].message, problems);

module.exports = (pool) => {
  const router = express.Router();
  const content = (path) => callInternal(CONTENT_URL, path).catch((e) => {
    console.warn(`[assessment] content unavailable: ${e.message}`);
    throw new ApiError(503, 'CONTENT_UNAVAILABLE', 'The roadmap cannot be read just now. Try again shortly.');
  });
  const topicsNow = async () => (await content('/internal/v1/roadmap')).topics;
  const patternsNow = async () => (await content('/internal/v1/company-patterns')).patterns;

  const bank = async (db = pool) => (await db.query(
    `SELECT id, section, topic_code AS "topicCode", topic_slug AS "topicSlug", level, source, set_id AS "setId", set_pos AS "setPos" FROM questions WHERE active ORDER BY id`)).rows;

  async function find(id, user, db = pool, lock = false) {
    const t = UUID.test(id) && (await db.query(`SELECT * FROM tests WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
    // Another trainer's draft is theirs alone until it is published.
    if (!t || (t.status === 'draft' && user.role !== 'admin' && t.created_by !== user.id)) throw new ApiError(404, 'TEST_NOT_FOUND', 'That test was not found.');
    return t;
  }
  const mayChange = (t, user) => user.role === 'admin' || t.created_by === user.id;
  function requireOwner(t, user) { if (!mayChange(t, user)) throw new ApiError(403, 'NOT_YOUR_TEST', 'Only the person who made this test, or an administrator, can change it.'); }
  const requireDraft = (t) => { if (t.status !== 'draft') throw new ApiError(409, 'NOT_DRAFT', 'A published test cannot be changed. Make a new one.'); };

  // What stops this draft being published, worked out against the questions there are now.
  function readiness(t, all) {
    if (t.type === 'final') return { gaps: D.finalGaps(all), slots: null };
    const { slots, gaps } = D.compile(t.sections, all);
    return { gaps, slots };
  }

  const summary = (t, user) => ({
    id: t.id, type: t.type, title: t.title, status: t.status, timing: t.timing, minutes: t.minutes, negative: Number(t.negative), meta: t.meta,
    // The final test takes its length from the student's baseline.
    questions: t.type === 'final' ? B.summary().questions : t.sections.reduce((n, s) => n + s.questions, 0),
    mine: t.created_by === user.id, canChange: mayChange(t, user), createdAt: t.created_at, publishedAt: t.published_at,
    ...(t.live === undefined ? {} : { openings: t.live }),
  });
  async function detail(t, user) {
    const [topics, all] = await Promise.all([topicsNow(), bank()]);
    const names = new Map(topics.map((x) => [x.slug, x.name]));
    const draft = t.status === 'draft';
    const now = draft ? readiness(t, all) : { gaps: [], slots: t.slots };
    // The plan every student's form follows: how many questions of each topic and level, section by section.
    const plan = new Map();
    for (const s of now.slots ?? []) {
      const key = `${s.section}|${s.topic}|${s.level}`;
      const row = plan.get(key) ?? { section: s.section, topic: s.topic, name: names.get(s.topic) ?? s.topic, level: s.level, questions: 0 };
      row.questions += s.size ?? 1; plan.set(key, row);
    }
    return {
      ...summary(t, user),
      sections: t.sections.map((s) => ({ ...s, topics: s.topics.map((slug) => ({ slug, name: names.get(slug) ?? slug })) })),
      plan: [...plan.values()].sort((a, b) => a.section - b.section || a.name.localeCompare(b.name) || a.level - b.level),
      ready: draft ? now.gaps.length === 0 : true, gaps: now.gaps,
    };
  }

  // Sections given by the person, with tracks turned into topics.
  function sectionsFrom(given, topics) {
    return given.map((s) => ({ name: s.name, questions: s.questions, minutes: s.minutes ?? null, levels: s.levels ?? null,
      topics: s.topics?.length ? s.topics : topics.filter((t) => (s.trackCodes ?? []).includes(t.trackCode)).sort((a, b) => a.week - b.week || a.slug.localeCompare(b.slug)).map((t) => t.slug) }));
  }
  function check(test, topics) {
    if (test.type === 'final' && (test.sectionsGiven || test.timingGiven)) throw invalid([{ field: 'sections', message: 'The final test takes its sections and times from the baseline.' }]);
    const problems = D.problemsIn(test, new Set(topics.map((t) => t.slug)));
    if (problems.length) throw invalid(problems);
    if (test.timing === 'sections' && test.type !== 'final') test.minutes = test.sections.reduce((n, s) => n + s.minutes, 0);
  }

  router.use('/tests', requireUser, staffOnly);

  // What a new test can be made from, and how many assessment questions there are for each topic.
  router.get('/tests/options', asyncHandler(async (_req, res) => {
    const [topics, patterns, all] = await Promise.all([topicsNow(), patternsNow(), bank()]);
    const counts = new Map();
    for (const q of all) { const c = counts.get(q.topicSlug) ?? { 1: 0, 2: 0, 3: 0, samples: 0 }; c[q.level]++; if (q.source === 'sample') c.samples++; counts.set(q.topicSlug, c); }
    res.json({
      types: D.TYPES, checkWeeks: D.CHECK_WEEKS, defaults: D.DEFAULTS,
      companies: patterns.map((p) => ({ code: p.code, name: p.name, secondsPerQuestion: p.secondsPerQuestion, sections: p.sections.map(({ name, questions, trackCodes }) => ({ name, questions, trackCodes })) })),
      topics: topics.map((t) => ({ slug: t.slug, code: t.code, name: t.name, trackCode: t.trackCode, week: t.week, questions: counts.get(t.slug) ?? { 1: 0, 2: 0, 3: 0, samples: 0 } })),
    });
  }));

  router.get('/tests', asyncHandler(async (req, res) => {
    const q = z.object({ type: z.enum(D.TYPES).optional(), status: z.enum(['draft', 'published', 'archived']).optional() }).parse(req.query);
    const rows = (await pool.query(
      `SELECT tests.*, (SELECT count(*)::int FROM test_openings o WHERE o.test_id = tests.id AND o.withdrawn_at IS NULL AND (o.closes_at IS NULL OR o.closes_at > now())) AS live
       FROM tests WHERE ($1::text IS NULL OR type = $1) AND ($2::text IS NULL OR status = $2) AND (status <> 'draft' OR $3 OR created_by = $4)
       ORDER BY updated_at DESC LIMIT 200`, [q.type ?? null, q.status ?? null, req.user.role === 'admin', req.user.id])).rows;
    res.json({ tests: rows.map((t) => summary(t, req.user)) });
  }));

  router.post('/tests', asyncHandler(async (req, res) => {
    const b = createSchema.parse(req.body);
    const [topics, patterns, all] = await Promise.all([topicsNow(), patternsNow(), bank()]);
    const made = D.draftFor(b, { topics, patterns, bank: all });
    if (made.error) throw invalid([made.error]);
    const test = {
      type: b.type, title: b.title ?? made.title, timing: b.timing ?? made.timing, minutes: b.minutes ?? made.minutes, negative: b.negative ?? 0,
      sections: b.sections ? sectionsFrom(b.sections, topics) : made.sections, meta: made.meta, sectionsGiven: !!b.sections, timingGiven: !!(b.timing || b.minutes),
    };
    // A whole-test clock on a test that began with timed sections: the section times no longer apply.
    if (test.timing === 'total') test.sections = test.sections.map((s) => ({ ...s, minutes: null }));
    check(test, topics);
    const row = (await pool.query(
      `INSERT INTO tests (type, title, timing, minutes, negative, sections, meta, created_by) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8) RETURNING *`,
      [test.type, test.title, test.timing, test.minutes, test.negative, JSON.stringify(test.sections), JSON.stringify(test.meta), req.user.id])).rows[0];
    res.status(201).json(await detail(row, req.user));
  }));

  router.get('/tests/:id', asyncHandler(async (req, res) => res.json(await detail(await find(req.params.id, req.user), req.user))));

  router.put('/tests/:id', asyncHandler(async (req, res) => {
    const b = changeSchema.parse(req.body);
    const t = await find(req.params.id, req.user);
    requireOwner(t, req.user); requireDraft(t);
    const topics = await topicsNow();
    const test = {
      type: t.type, title: b.title ?? t.title, timing: b.timing ?? t.timing, minutes: b.minutes ?? t.minutes, negative: b.negative ?? Number(t.negative),
      sections: b.sections ? sectionsFrom(b.sections, topics) : t.sections, sectionsGiven: !!b.sections, timingGiven: !!(b.timing || b.minutes),
    };
    if (test.timing === 'total') test.sections = test.sections.map((s) => ({ ...s, minutes: null }));
    check(test, topics);
    const r = await pool.query(
      `UPDATE tests SET title = $2, timing = $3, minutes = $4, negative = $5, sections = $6::jsonb, updated_at = now() WHERE id = $1 AND status = 'draft' RETURNING *`,
      [t.id, test.title, test.timing, test.minutes, test.negative, JSON.stringify(test.sections)]);
    if (!r.rowCount) requireDraft({ status: 'published' });
    res.json(await detail(r.rows[0], req.user));
  }));

  router.post('/tests/:id/publish', asyncHandler(async (req, res) => {
    const db = await pool.connect();
    let row;
    try {
      await db.query('BEGIN');
      const t = await find(req.params.id, req.user, db, true);
      requireOwner(t, req.user); requireDraft(t);
      const { gaps, slots } = readiness(t, await bank(db));
      if (gaps.length) throw new ApiError(409, 'NOT_ENOUGH_QUESTIONS', 'There are not enough assessment questions for this test yet.', gaps);
      row = (await db.query("UPDATE tests SET status = 'published', slots = $2::jsonb, published_at = now(), updated_at = now() WHERE id = $1 RETURNING *", [t.id, slots ? JSON.stringify(slots) : null])).rows[0];
      await db.query('COMMIT');
    } catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; } finally { db.release(); }
    res.json(await detail(row, req.user));
  }));

  router.post('/tests/:id/archive', asyncHandler(async (req, res) => {
    const t = await find(req.params.id, req.user);
    requireOwner(t, req.user);
    if (t.status !== 'published') throw new ApiError(409, 'NOT_PUBLISHED', 'Only a published test can be archived; a draft can be deleted.');
    const row = (await pool.query("UPDATE tests SET status = 'archived', updated_at = now() WHERE id = $1 RETURNING *", [t.id])).rows[0];
    res.json(await detail(row, req.user));
  }));

  router.delete('/tests/:id', asyncHandler(async (req, res) => {
    const t = await find(req.params.id, req.user);
    requireOwner(t, req.user); requireDraft(t);
    await pool.query("DELETE FROM tests WHERE id = $1 AND status = 'draft'", [t.id]);
    res.status(204).end();
  }));

  // ---- forms: one student's questions ----
  const questionsById = async (ids) => new Map((await pool.query(
    'SELECT id, topic_slug AS "topicSlug", level, stem, options, correct_key AS "correctKey", context, source FROM questions WHERE id = ANY($1)', [ids])).rows.map((q) => [q.id, q]));
  const withQuestions = async (sections) => {
    const byId = await questionsById(sections.flatMap((s) => s.questionIds));
    return sections.map((s) => ({ name: s.name, minutes: s.minutes, questions: s.questionIds.map((id) => byId.get(id)) }));
  };

  // A sample paper for staff to read through. Nothing is kept, and no student's data is used.
  router.get('/tests/:id/preview', asyncHandler(async (req, res) => {
    const t = await find(req.params.id, req.user);
    const all = await bank();
    let form;
    if (t.type === 'final') {
      // Beside a made-up baseline, as the final test will sit beside each student's own.
      const byId = new Map(all.map((q) => [q.id, q]));
      const one = E.pickStage(1, all), two = E.pickStage(2, all, { used: one.ids });
      const parts = [one, two].map((p, n) => ({ stage: n + 1, secondsAllowed: B.secondsFor(B.stageOf(n + 1)), questions: p.ids.map((id) => byId.get(id)) }));
      form = D.parallelForm(parts, all);
    } else {
      const slots = t.slots ?? D.compile(t.sections, all).slots;
      form = D.formFor({ sections: t.sections, slots, timing: t.timing }, all);
    }
    res.json({ title: t.title, timing: t.timing, minutes: t.minutes, negative: Number(t.negative), complete: form.missing.length === 0, sections: await withQuestions(form.sections) });
  }));

  // The questions this student has been given before, in the baseline or another test.
  const seenBy = async (db, userId) => new Set((await db.query(
    `SELECT unnest(p.question_ids)::text AS id FROM attempt_parts p JOIN attempts a ON a.id = p.attempt_id WHERE a.user_id = $1
     UNION SELECT jsonb_array_elements_text(s->'questionIds') FROM test_forms f, jsonb_array_elements(f.sections) s WHERE f.user_id = $1`, [userId])).rows.map((r) => r.id));

  async function baselineParts(db, userId) {
    const parts = (await db.query(
      `SELECT p.stage, p.question_ids, p.seconds_allowed FROM attempt_parts p JOIN attempts a ON a.id = p.attempt_id
       WHERE a.user_id = $1 AND a.kind = 'baseline' AND a.status = 'finished' ORDER BY p.stage`, [userId])).rows;
    if (!parts.length) return null;
    const rows = (await db.query('SELECT id, section, topic_code AS "topicCode", level, set_id AS "setId" FROM questions WHERE id = ANY($1)', [parts.flatMap((p) => p.question_ids)])).rows;
    const byId = new Map(rows.map((q) => [q.id, q]));
    return parts.map((p) => ({ stage: p.stage, secondsAllowed: p.seconds_allowed, questions: p.question_ids.map((id) => byId.get(id)) }));
  }

  /**
   * The student's own form of a published test, one for each attempt: made once, then always the same. Used by the exam (R-18).
   * Returns { sections } or throws BASELINE_NOT_FINISHED / NOT_ENOUGH_QUESTIONS.
   */
  async function formOf(test, userId, attemptNo = 1) {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`form:${userId}`]);   // one at a time, so two tests do not share questions by accident
      let form = (await db.query('SELECT sections FROM test_forms WHERE test_id = $1 AND user_id = $2 AND attempt_no = $3', [test.id, userId, attemptNo])).rows[0];
      if (!form) {
        const [all, seen] = [await bank(db), await seenBy(db, userId)];
        let made;
        if (test.type === 'final') {
          const parts = await baselineParts(db, userId);
          if (!parts) throw new ApiError(409, 'BASELINE_NOT_FINISHED', 'The final test is made from the baseline, which is not finished.');
          made = D.parallelForm(parts, all, { seen });
        } else made = D.formFor(test, all, { seen });
        if (made.missing.length) throw new ApiError(409, 'NOT_ENOUGH_QUESTIONS', 'There are not enough assessment questions for this test any more.', made.missing);
        form = (await db.query('INSERT INTO test_forms (test_id, user_id, sections, attempt_no) VALUES ($1,$2,$3::jsonb,$4) RETURNING sections', [test.id, userId, JSON.stringify(made.sections), attemptNo])).rows[0];
      }
      await db.query('COMMIT');
      return form;
    } catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; } finally { db.release(); }
  }

  // Prepares forms ahead of a test (administrator). Trainers will do this for their own batches when they schedule (R-20).
  router.post('/tests/:id/forms', asyncHandler(async (req, res) => {
    if (req.user.role !== 'admin') throw new ApiError(403, 'FORBIDDEN', 'Only an administrator can prepare students’ papers for now.');
    const { userIds } = formsSchema.parse(req.body);
    const t = await find(req.params.id, req.user);
    if (t.status !== 'published') throw new ApiError(409, 'NOT_PUBLISHED', 'Publish the test first.');
    const forms = [];
    for (const userId of [...new Set(userIds)]) {
      try {
        const f = await formOf(t, userId);
        const byId = await questionsById(f.sections.flatMap((s) => s.questionIds));
        forms.push({ userId, ready: true, sections: f.sections.map((s) => ({ ...s, levels: s.questionIds.reduce((c, id) => ({ ...c, [byId.get(id).level]: (c[byId.get(id).level] ?? 0) + 1 }), {}) })) });
      } catch (e) {
        if (!(e instanceof ApiError) || e.status !== 409) throw e;
        forms.push({ userId, ready: false, code: e.code, error: e.message });
      }
    }
    res.json({ forms });
  }));

  // ---- when a test is open, and to whom (R-18). Trainers' screens for this, and more attempts, come with R-20. ----
  const batchesOfTrainer = (user) => callInternal(AUTH_URL, `/internal/scope/${encodeURIComponent(user.id)}`).then((s) => s.batchIds).catch((e) => {
    console.warn(`[assessment] batches unavailable: ${e.message}`);
    throw new ApiError(503, 'UPSTREAM_UNAVAILABLE', 'Your batches cannot be checked just now. Try again shortly.');
  });
  async function mayOpen(user, batchId) {
    if (user.role === 'admin') return;
    if (!batchId) throw new ApiError(403, 'FORBIDDEN', 'Only an administrator can open a test to every student.');
    if (!(await batchesOfTrainer(user)).includes(batchId)) throw new ApiError(403, 'NOT_YOUR_BATCH', 'You can open a test only to your own batches.');
  }
  const openingView = (o) => ({ id: o.id, batchId: o.batch_id, opensAt: o.opens_at, closesAt: o.closes_at, attempts: o.attempts, createdAt: o.created_at, withdrawnAt: o.withdrawn_at });

  router.get('/tests/:id/openings', asyncHandler(async (req, res) => {
    const t = await find(req.params.id, req.user);
    // A trainer sees what concerns their batches: their own openings and those to every student.
    const mine = req.user.role === 'admin' ? null : await batchesOfTrainer(req.user);
    const rows = (await pool.query('SELECT * FROM test_openings WHERE test_id = $1 AND ($2::uuid[] IS NULL OR batch_id IS NULL OR batch_id = ANY($2)) ORDER BY created_at DESC', [t.id, mine])).rows;
    res.json({ openings: rows.map(openingView) });
  }));
  router.post('/tests/:id/openings', asyncHandler(async (req, res) => {
    const b = openingSchema.parse(req.body);
    const t = await find(req.params.id, req.user);
    if (t.status !== 'published') throw new ApiError(409, 'NOT_PUBLISHED', 'Publish the test first.');
    await mayOpen(req.user, b.batchId ?? null);
    const opens = b.opensAt ? new Date(b.opensAt) : new Date(), closes = b.closesAt ? new Date(b.closesAt) : null;
    if (closes && (closes <= opens || closes <= new Date())) throw invalid([{ field: 'closesAt', message: 'The test must close after it opens, and in the future.' }]);
    // The final test is measured against the baseline, which is taken once.
    if (t.type === 'final' && (b.attempts ?? 1) > 1) throw invalid([{ field: 'attempts', message: 'The final test allows one attempt, so that it can be compared with the baseline.' }]);
    const row = (await pool.query('INSERT INTO test_openings (test_id, batch_id, opens_at, closes_at, created_by, attempts) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [t.id, b.batchId ?? null, opens, closes, req.user.id, b.attempts ?? 1])).rows[0];
    res.status(201).json(openingView(row));
  }));
  // Withdrawing stops new starts; a student who has started carries on to the time they were given.
  router.delete('/tests/:id/openings/:openingId', asyncHandler(async (req, res) => {
    const t = await find(req.params.id, req.user);
    if (!UUID.test(req.params.openingId)) throw new ApiError(404, 'OPENING_NOT_FOUND', 'That opening was not found.');
    const o = (await pool.query('SELECT * FROM test_openings WHERE id = $1 AND test_id = $2', [req.params.openingId, t.id])).rows[0];
    if (!o) throw new ApiError(404, 'OPENING_NOT_FOUND', 'That opening was not found.');
    await mayOpen(req.user, o.batch_id);
    const row = (await pool.query('UPDATE test_openings SET withdrawn_at = coalesce(withdrawn_at, now()) WHERE id = $1 RETURNING *', [o.id])).rows[0];
    res.json(openingView(row));
  }));

  return { router, formOf };
};
