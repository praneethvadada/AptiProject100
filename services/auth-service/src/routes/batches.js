// Batches (admin), trainer views limited to their own batches, and the scope call other services use.
const router = require('express').Router();
const { query, tx } = require('../db');
const { ApiError, asyncHandler } = require('../lib/errors');
const schemas = require('../lib/schemas');
const { buildPatch, requireAdmin, requireRoles, likeTerm } = require('../lib/helpers');

router.use(['/admin/batches', /^\/admin\/colleges\/[^/]+\/(batches|students)$/], requireAdmin);
router.use('/trainer', requireRoles('trainer', 'admin'));

const notFound = (what) => new ApiError(404, `${what.toUpperCase()}_NOT_FOUND`, `${what} not found`);

const BATCH_SELECT = `
  SELECT b.id, b.college_id AS "collegeId", c.name AS "collegeName", b.name, b.code,
         b.programme_weeks AS "programmeWeeks", b.hours_per_week::float AS "hoursPerWeek",
         to_char(b.starts_on, 'YYYY-MM-DD') AS "startsOn", to_char(b.ends_on, 'YYYY-MM-DD') AS "endsOn", b.active, b.settings,
         (SELECT count(*)::int FROM users u WHERE u.batch_id = b.id) AS joined,
         (SELECT count(*)::int FROM master_students m WHERE m.batch_id = b.id) AS "rosterCount",
         (SELECT count(*)::int FROM batch_trainers t WHERE t.batch_id = b.id) AS "trainerCount",
         (SELECT count(*)::int FROM join_codes j WHERE j.batch_id = b.id) AS "codeCount"
  FROM batches b JOIN colleges c ON c.id = b.college_id`;

const getBatch = async (id) => (await query(`${BATCH_SELECT} WHERE b.id = $1`, [id])).rows[0];

// ======================= Admin: batches =======================
router.post('/admin/colleges/:collegeId/batches', asyncHandler(async (req, res) => {
  const b = schemas.batch.parse(req.body);
  if (!(await query('SELECT 1 FROM colleges WHERE id = $1', [req.params.collegeId])).rowCount) throw notFound('College');
  const { rows } = await query(
    `INSERT INTO batches (college_id, name, code, programme_weeks, hours_per_week, starts_on, ends_on, active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [req.params.collegeId, b.name, b.code || null, b.programmeWeeks, b.hoursPerWeek, b.startsOn || null, b.endsOn || null, b.active]);
  res.status(201).json({ batch: await getBatch(rows[0].id) });
}));

router.get('/admin/colleges/:collegeId/batches', asyncHandler(async (req, res) => {
  if (!(await query('SELECT 1 FROM colleges WHERE id = $1', [req.params.collegeId])).rowCount) throw notFound('College');
  res.json({ batches: (await query(`${BATCH_SELECT} WHERE b.college_id = $1 ORDER BY b.name`, [req.params.collegeId])).rows });
}));

router.get('/admin/batches', asyncHandler(async (_req, res) => {
  res.json({ batches: (await query(`${BATCH_SELECT} ORDER BY c.name, b.name`)).rows });
}));

router.get('/admin/batches/:id', asyncHandler(async (req, res) => {
  const batch = await getBatch(req.params.id);
  if (!batch) throw notFound('Batch');
  const trainers = (await query(
    `SELECT u.id, u.full_name AS "fullName", u.email FROM batch_trainers t JOIN users u ON u.id = t.user_id WHERE t.batch_id = $1 ORDER BY u.full_name`, [req.params.id])).rows;
  const codes = (await query(
    `SELECT id, code, label, active, to_char(valid_until, 'YYYY-MM-DD') AS "validUntil" FROM join_codes WHERE batch_id = $1 ORDER BY created_at DESC`, [req.params.id])).rows;
  res.json({ batch, trainers, joinCodes: codes });
}));

router.patch('/admin/batches/:id', asyncHandler(async (req, res) => {
  const b = schemas.batchPatch.parse(req.body);
  const { sets, vals } = buildPatch(b, { name: 'name', code: 'code', programmeWeeks: 'programme_weeks', hoursPerWeek: 'hours_per_week', startsOn: 'starts_on', endsOn: 'ends_on', active: 'active' });
  if (!sets.length) throw new ApiError(400, 'NO_CHANGES', 'Nothing to update');
  vals.push(req.params.id);
  const r = await query(`UPDATE batches SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length} RETURNING id`, vals);
  if (!r.rowCount) throw notFound('Batch');
  res.json({ batch: await getBatch(req.params.id) });
}));

router.delete('/admin/batches/:id', asyncHandler(async (req, res) => {
  const joined = (await query('SELECT count(*)::int AS n FROM users WHERE batch_id = $1', [req.params.id])).rows[0].n;
  if (joined) throw new ApiError(409, 'BATCH_IN_USE', `${joined} students have already joined this batch. Mark it inactive instead of deleting it.`);
  const r = await query('DELETE FROM batches WHERE id = $1', [req.params.id]);
  if (!r.rowCount) throw notFound('Batch');
  res.status(204).end();
}));

// ======================= Admin: trainers of a batch =======================
router.post('/admin/batches/:id/trainers', asyncHandler(async (req, res) => {
  const { userId } = schemas.batchTrainer.parse(req.body);
  const u = (await query('SELECT role FROM users WHERE id = $1', [userId])).rows[0];
  if (!u) throw notFound('User');
  if (u.role !== 'trainer') throw new ApiError(400, 'NOT_A_TRAINER', 'Only trainer accounts can be assigned to a batch', [{ field: 'userId', code: 'NOT_A_TRAINER', message: 'Choose a trainer' }]);
  if (!(await query('SELECT 1 FROM batches WHERE id = $1', [req.params.id])).rowCount) throw notFound('Batch');
  await query('INSERT INTO batch_trainers (batch_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.params.id, userId]);
  res.status(201).json({ batch: await getBatch(req.params.id) });
}));

router.delete('/admin/batches/:id/trainers/:userId', asyncHandler(async (req, res) => {
  await query('DELETE FROM batch_trainers WHERE batch_id = $1 AND user_id = $2', [req.params.id, req.params.userId]);
  res.status(204).end();
}));

// ======================= Admin: who is in the batch (the roll list of the batch) =======================
router.get('/admin/batches/:id/students', asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(100, Number(req.query.limit) || 20);
  const vals = [req.params.id]; let where = 'ms.batch_id = $1';
  if (req.query.search) { vals.push(likeTerm(String(req.query.search))); where += ` AND (ms.roll_number ILIKE $2 OR ms.full_name ILIKE $2)`; }
  const total = (await query(`SELECT count(*)::int AS n FROM master_students ms WHERE ${where}`, vals)).rows[0].n;
  const rows = (await query(
    `SELECT ms.id, ms.roll_number AS "rollNumber", ms.full_name AS "fullName", ms.email, ms.phone, b.name AS "branchName",
            (u.id IS NOT NULL) AS registered, u.id AS "userId"
     FROM master_students ms JOIN branches b ON b.id = ms.branch_id LEFT JOIN users u ON u.master_student_id = ms.id
     WHERE ${where} ORDER BY ms.roll_number LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`, [...vals, limit, (page - 1) * limit])).rows;
  res.json({ students: rows, page, limit, total });
}));

// Students of the college that are not in any batch yet (to pick from when filling a batch).
router.get('/admin/colleges/:collegeId/students', asyncHandler(async (req, res) => {
  const limit = Math.min(100, Number(req.query.limit) || 50);
  const vals = [req.params.collegeId]; let where = 'ms.college_id = $1';
  if (req.query.unassigned === 'true') where += ' AND ms.batch_id IS NULL';
  if (req.query.search) { vals.push(likeTerm(String(req.query.search))); where += ` AND (ms.roll_number ILIKE $${vals.length} OR ms.full_name ILIKE $${vals.length})`; }
  const rows = (await query(
    `SELECT ms.id, ms.roll_number AS "rollNumber", ms.full_name AS "fullName", b.name AS "branchName"
     FROM master_students ms JOIN branches b ON b.id = ms.branch_id WHERE ${where} ORDER BY ms.roll_number LIMIT $${vals.length + 1}`, [...vals, limit])).rows;
  res.json({ students: rows });
}));

router.post('/admin/batches/:id/students', asyncHandler(async (req, res) => {
  const { studentIds } = schemas.batchStudents.parse(req.body);
  const batch = await getBatch(req.params.id);
  if (!batch) throw notFound('Batch');
  const moved = await tx(async (db) => {
    // Only students of the same college can join the batch.
    const r = await db.query('UPDATE master_students SET batch_id = $1, updated_at = now() WHERE id = ANY($2) AND college_id = $3 RETURNING id', [req.params.id, studentIds, batch.collegeId]);
    await db.query('UPDATE users SET batch_id = $1 WHERE master_student_id = ANY($2)', [req.params.id, r.rows.map((x) => x.id)]);
    return r.rowCount;
  });
  res.json({ assigned: moved, skipped: studentIds.length - moved, batch: await getBatch(req.params.id) });
}));

router.delete('/admin/batches/:id/students/:studentId', asyncHandler(async (req, res) => {
  await tx(async (db) => {
    await db.query('UPDATE master_students SET batch_id = NULL, updated_at = now() WHERE id = $1 AND batch_id = $2', [req.params.studentId, req.params.id]);
    await db.query('UPDATE users SET batch_id = NULL WHERE master_student_id = $1 AND batch_id = $2', [req.params.studentId, req.params.id]);
  });
  res.status(204).end();
}));

// ======================= Trainer: only my batches (AC-03) =======================
async function myBatchIds(user) {
  if (user.role === 'admin') return null;                      // null = every batch
  return (await query('SELECT batch_id FROM batch_trainers WHERE user_id = $1', [user.id])).rows.map((r) => r.batch_id);
}
async function ownBatchOrThrow(user, batchId) {
  const ids = await myBatchIds(user);
  if (ids !== null && !ids.includes(batchId)) throw new ApiError(403, 'NOT_YOUR_BATCH', 'This batch is not assigned to you');
  const b = await getBatch(batchId);
  if (!b) throw notFound('Batch');
  return b;
}

router.get('/trainer/batches', asyncHandler(async (req, res) => {
  const ids = await myBatchIds(req.user);
  const rows = ids === null ? (await query(`${BATCH_SELECT} ORDER BY c.name, b.name`)).rows
    : ids.length ? (await query(`${BATCH_SELECT} WHERE b.id = ANY($1) ORDER BY c.name, b.name`, [ids])).rows : [];
  res.json({ batches: rows });
}));

router.get('/trainer/batches/:id', asyncHandler(async (req, res) => res.json({ batch: await ownBatchOrThrow(req.user, req.params.id) })));

// Students of one of my batches: name, roll number, activity. No contact details.
router.get('/trainer/batches/:id/students', asyncHandler(async (req, res) => {
  const batch = await ownBatchOrThrow(req.user, req.params.id);
  const rows = (await query(
    `SELECT ms.id AS "rosterId", ms.roll_number AS "rollNumber", COALESCE(u.full_name, ms.full_name) AS "fullName",
            (u.id IS NOT NULL) AS joined, u.id AS "userId", u.status, u.last_login_at AS "lastLoginAt"
     FROM master_students ms LEFT JOIN users u ON u.master_student_id = ms.id WHERE ms.batch_id = $1 ORDER BY ms.roll_number`, [req.params.id])).rows;
  res.json({ batch, students: rows });
}));

// The students of a batch, or particular students, by name and roll number: for batch reports (assessment-service).
const STUDENT_NAMES = `SELECT u.id AS "userId", u.full_name AS "name", coalesce(ms.roll_number, m.registration_number) AS "rollNumber"
  FROM users u LEFT JOIN master_students ms ON ms.id = u.master_student_id
  LEFT JOIN LATERAL (SELECT registration_number FROM memberships WHERE user_id = u.id ORDER BY joined_at DESC LIMIT 1) m ON true
  WHERE u.role = 'student'`;
const internalOnly = (req) => { if (req.headers['x-internal-key'] !== (process.env.INTERNAL_KEY || 'dev-internal-key')) throw new ApiError(403, 'FORBIDDEN', 'Internal endpoint'); };
router.get('/internal/batches/:id/students', asyncHandler(async (req, res) => {
  internalOnly(req);
  res.json({ students: (await query(`${STUDENT_NAMES} AND u.batch_id = $1 ORDER BY 3 NULLS LAST, 2`, [req.params.id])).rows });
}));
router.post('/internal/students', asyncHandler(async (req, res) => {
  internalOnly(req);
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 5000) : [];
  res.json({ students: ids.length ? (await query(`${STUDENT_NAMES} AND u.id = ANY($1::uuid[])`, [ids])).rows : [] });
}));

// One batch by id (name, college), for services that need to check a batch exists or show its name.
router.get('/internal/batches/:id', asyncHandler(async (req, res) => {
  if (req.headers['x-internal-key'] !== (process.env.INTERNAL_KEY || 'dev-internal-key')) throw new ApiError(403, 'FORBIDDEN', 'Internal endpoint');
  const b = await getBatch(req.params.id);
  if (!b) throw notFound('Batch');
  res.json({ batch: { id: b.id, name: b.name, collegeId: b.collegeId, collegeName: b.collegeName, programmeWeeks: b.programmeWeeks, hoursPerWeek: b.hoursPerWeek, startsOn: b.startsOn } });
}));

// ======================= Scope for other services =======================
// Which batches / colleges may this user see? Other services call this and filter their own data with it.
router.get('/internal/scope/:userId', asyncHandler(async (req, res) => {
  if (req.headers['x-internal-key'] !== (process.env.INTERNAL_KEY || 'dev-internal-key')) throw new ApiError(403, 'FORBIDDEN', 'Internal endpoint');
  const u = (await query('SELECT id, role, batch_id FROM users WHERE id = $1', [req.params.userId])).rows[0];
  if (!u) throw notFound('User');
  if (u.role === 'admin' || u.role === 'programme_coordinator') return res.json({ role: u.role, all: true, batchIds: [], collegeIds: [] });
  if (u.role === 'trainer') {
    const rows = (await query('SELECT b.id, b.college_id FROM batch_trainers t JOIN batches b ON b.id = t.batch_id WHERE t.user_id = $1', [u.id])).rows;
    return res.json({ role: u.role, all: false, batchIds: rows.map((r) => r.id), collegeIds: [...new Set(rows.map((r) => r.college_id))] });
  }
  if (u.role === 'student' && u.batch_id) {
    const b = await getBatch(u.batch_id);
    return res.json({ role: u.role, all: false, batchIds: [u.batch_id], collegeIds: b ? [b.collegeId] : [] });
  }
  res.json({ role: u.role, all: false, batchIds: [], collegeIds: [] });
}));

module.exports = router;
