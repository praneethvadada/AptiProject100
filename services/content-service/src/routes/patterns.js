// Company-style patterns (A-12, CP-01): sections, questions and seconds per question for each recruiter, editable by the administrator.
const express = require('express');
const { z } = require('zod');
const { ApiError, asyncHandler, requireUser, requireInternal } = require('../lib/common');
const { present, checkPattern } = require('../lib/patterns');

function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') return next(new ApiError(403, 'FORBIDDEN', 'Only an administrator can change company patterns'));
  next();
}

const section = z.object({
  name: z.string().trim().min(2).max(60),
  questions: z.number().int().min(1).max(100),
  trackCodes: z.array(z.string().regex(/^[A-Z]$/)).min(1).max(6),
}).strict();
const body = {
  name: z.string().trim().min(2).max(60),
  secondsPerQuestion: z.number().int().min(10).max(300),
  active: z.boolean(),
  notes: z.string().trim().max(500).nullable(),
  sections: z.array(section).min(1).max(8),
};
const createSchema = z.object({ code: z.string().regex(/^[A-Z][A-Z0-9]{1,11}$/, 'Use 2 to 12 capital letters or digits, for example TCS'), name: body.name, secondsPerQuestion: body.secondsPerQuestion,
  active: body.active.optional(), notes: body.notes.optional(), sections: body.sections }).strict();
const patchSchema = z.object({ name: body.name, secondsPerQuestion: body.secondsPerQuestion, active: body.active, notes: body.notes, sections: body.sections }).partial().strict();

module.exports = (pool) => {
  const router = express.Router();

  async function load(db, code) {
    const ps = (await db.query(`SELECT code, name, seconds_per_question AS "secondsPerQuestion", active, notes, updated_at AS "updatedAt"
      FROM company_patterns ${code ? 'WHERE code = $1' : ''} ORDER BY position, code`, code ? [code] : [])).rows;
    const ss = (await db.query(`SELECT company_code AS "code", position, name, questions, track_codes AS "trackCodes" FROM company_pattern_sections
      ${code ? 'WHERE company_code = $1' : ''} ORDER BY company_code, position`, code ? [code] : [])).rows;
    return ps.map((p) => present(p, ss.filter((s) => s.code === p.code)));
  }
  const tracksOf = async (db) => (await db.query('SELECT code, name FROM tracks ORDER BY position')).rows;

  async function writeSections(db, code, sections) {
    await db.query('DELETE FROM company_pattern_sections WHERE company_code = $1', [code]);
    for (const [i, s] of sections.entries()) {
      await db.query('INSERT INTO company_pattern_sections (company_code, position, name, questions, track_codes) VALUES ($1, $2, $3, $4, $5)', [code, i + 1, s.name, s.questions, s.trackCodes]);
    }
  }
  const history = (db, userId, code, old, next) => db.query(
    "INSERT INTO settings_history (by_user, level, scope_id, key, old_value, new_value) VALUES ($1, 'company_pattern', $2, 'pattern', $3::jsonb, $4::jsonb)",
    [userId, code, old ? JSON.stringify(old) : null, next ? JSON.stringify(next) : null]);
  const plain = (p) => p && { name: p.name, secondsPerQuestion: p.secondsPerQuestion, active: p.active, notes: p.notes, sections: p.sections.map(({ name, questions, trackCodes }) => ({ name, questions, trackCodes })) };

  async function assertValid(db, input) {
    const problems = checkPattern({ sections: input.sections }, { trackCodes: (await tracksOf(db)).map((t) => t.code) });
    if (problems.length) throw new ApiError(422, 'PATTERN_INVALID', problems[0].message, problems);
  }

  // ---- read ----
  router.get('/company-patterns', requireUser, asyncHandler(async (_req, res) => {
    res.json({ patterns: await load(pool), tracks: await tracksOf(pool) });
  }));
  // For other services (mocks, settings): the shape the learning engine's config client reads, plus the track mapping.
  router.get('/internal/v1/company-patterns', requireInternal, asyncHandler(async (_req, res) => {
    res.json({ patterns: (await load(pool)).filter((p) => p.active) });
  }));

  // ---- change (admin) ----
  router.post('/admin/company-patterns', requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const b = createSchema.parse(req.body);
    await assertValid(pool, b);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const pos = (await client.query('SELECT coalesce(max(position), 0) + 1 AS p FROM company_patterns')).rows[0].p;
      await client.query('INSERT INTO company_patterns (code, name, seconds_per_question, active, notes, position) VALUES ($1, $2, $3, $4, $5, $6)',
        [b.code, b.name, b.secondsPerQuestion, b.active ?? true, b.notes ?? null, pos]);
      await writeSections(client, b.code, b.sections);
      const created = (await load(client, b.code))[0];
      await history(client, req.user.id, b.code, null, plain(created));
      await client.query('COMMIT');
      res.status(201).json({ pattern: created });
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      if (e.code === '23505') throw new ApiError(409, 'DUPLICATE', e.constraint?.includes('name') ? 'A company with that name already exists' : 'A company with that code already exists');
      throw e;
    } finally { client.release(); }
  }));

  router.patch('/admin/company-patterns/:code', requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const b = patchSchema.parse(req.body);
    if (!Object.keys(b).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Nothing to change');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const before = (await load(client, req.params.code))[0];
      if (!before) throw new ApiError(404, 'COMPANY_NOT_FOUND', 'Company not found');
      const sections = b.sections ?? before.sections;
      await assertValid(client, { sections });
      await client.query(`UPDATE company_patterns SET name = $2, seconds_per_question = $3, active = $4, notes = $5, updated_at = now() WHERE code = $1`,
        [req.params.code, b.name ?? before.name, b.secondsPerQuestion ?? before.secondsPerQuestion, b.active ?? before.active, 'notes' in b ? b.notes : before.notes]);
      if (b.sections) await writeSections(client, req.params.code, b.sections);
      const after = (await load(client, req.params.code))[0];
      await history(client, req.user.id, req.params.code, plain(before), plain(after));
      await client.query('COMMIT');
      res.json({ pattern: after });
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      if (e.code === '23505') throw new ApiError(409, 'DUPLICATE', 'A company with that name already exists');
      throw e;
    } finally { client.release(); }
  }));

  router.delete('/admin/company-patterns/:code', requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const before = (await load(client, req.params.code))[0];
      if (!before) throw new ApiError(404, 'COMPANY_NOT_FOUND', 'Company not found');
      // A company that a batch or student is aimed at, or that has its own target times, is in use.
      const used = (await client.query(`SELECT count(*)::int AS n FROM settings_overrides
        WHERE (level = 'company' AND scope_id = $1) OR (key = 'company' AND value = to_jsonb($1::text))`, [req.params.code])).rows[0].n;
      if (used) throw new ApiError(409, 'COMPANY_IN_USE', `${before.name} is used by batches, students or company target times. Stop using it there first, or mark it inactive instead.`);
      await client.query('DELETE FROM company_patterns WHERE code = $1', [req.params.code]);
      await history(client, req.user.id, req.params.code, plain(before), null);
      await client.query('COMMIT');
      res.status(204).end();
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
  }));

  return router;
};
