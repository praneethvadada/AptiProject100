const router = require('express').Router();
const multer = require('multer');
const { query, tx } = require('../db');
const { ApiError, asyncHandler, normalizeError } = require('../lib/errors');
const schemas = require('../lib/schemas');
const { buildPatch, requireAdmin, readBulkRows, likeTerm } = require('../lib/helpers');
const { USER_SELECT, userDto, findUser, hashPassword, generatePassword, createStaffUser } = require('../lib/users');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });
const MAX_STUDENT_ROWS = 5000;
const MAX_STAFF_ROWS = 500;

router.use('/admin', requireAdmin); // every route below is admin only

const notFound = (what) => new ApiError(404, `${what.toUpperCase()}_NOT_FOUND`, `${what} not found`);

// ======================= Roles =======================
router.get('/admin/roles', asyncHandler(async (_req, res) => {
  const { rows } = await query('SELECT key, label, self_signup AS "selfSignup", admin_creatable AS "adminCreatable" FROM roles ORDER BY key');
  res.json({ roles: rows });
}));

// ======================= Colleges =======================
const COLLEGE_SELECT = `
  SELECT c.id, c.name, c.code, c.email_domains AS "emailDomains", c.created_at AS "createdAt", c.updated_at AS "updatedAt",
         (SELECT count(*)::int FROM branches b WHERE b.college_id = c.id) AS "branchCount",
         (SELECT count(*)::int FROM master_students m WHERE m.college_id = c.id) AS "studentCount"
  FROM colleges c`;

router.post('/admin/colleges', asyncHandler(async (req, res) => {
  const b = schemas.college.parse(req.body);
  const { rows } = await query('INSERT INTO colleges (name, code, email_domains) VALUES ($1, $2, $3) RETURNING id', [b.name, b.code || null, b.emailDomains ?? []]);
  res.status(201).json({ college: (await query(`${COLLEGE_SELECT} WHERE c.id = $1`, [rows[0].id])).rows[0] });
}));

router.get('/admin/colleges', asyncHandler(async (_req, res) => {
  res.json({ colleges: (await query(`${COLLEGE_SELECT} ORDER BY c.name`)).rows });
}));

router.get('/admin/colleges/:id', asyncHandler(async (req, res) => {
  const college = (await query(`${COLLEGE_SELECT} WHERE c.id = $1`, [req.params.id])).rows[0];
  if (!college) throw notFound('College');
  res.json({ college });
}));

router.patch('/admin/colleges/:id', asyncHandler(async (req, res) => {
  const b = schemas.collegePatch.parse(req.body);
  const { sets, vals } = buildPatch(b, { name: 'name', code: 'code', emailDomains: 'email_domains' });
  if (!sets.length) throw new ApiError(400, 'NO_CHANGES', 'Nothing to update');
  vals.push(req.params.id);
  const r = await query(`UPDATE colleges SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length} RETURNING id`, vals);
  if (!r.rowCount) throw notFound('College');
  res.json({ college: (await query(`${COLLEGE_SELECT} WHERE c.id = $1`, [req.params.id])).rows[0] });
}));

router.delete('/admin/colleges/:id', asyncHandler(async (req, res) => {
  const r = await query('DELETE FROM colleges WHERE id = $1', [req.params.id]); // blocked (409) while branches exist
  if (!r.rowCount) throw notFound('College');
  res.status(204).end();
}));

// ======================= Branches =======================
const BRANCH_SELECT = `
  SELECT b.id, b.college_id AS "collegeId", b.name, b.code, b.created_at AS "createdAt", b.updated_at AS "updatedAt",
         (SELECT count(*)::int FROM master_students m WHERE m.branch_id = b.id) AS "studentCount"
  FROM branches b`;

router.post('/admin/colleges/:collegeId/branches', asyncHandler(async (req, res) => {
  const b = schemas.branch.parse(req.body);
  const c = await query('SELECT 1 FROM colleges WHERE id = $1', [req.params.collegeId]);
  if (!c.rowCount) throw notFound('College');
  const { rows } = await query('INSERT INTO branches (college_id, name, code) VALUES ($1, $2, $3) RETURNING id', [req.params.collegeId, b.name, b.code || null]);
  res.status(201).json({ branch: (await query(`${BRANCH_SELECT} WHERE b.id = $1`, [rows[0].id])).rows[0] });
}));

router.get('/admin/colleges/:collegeId/branches', asyncHandler(async (req, res) => {
  const c = await query('SELECT 1 FROM colleges WHERE id = $1', [req.params.collegeId]);
  if (!c.rowCount) throw notFound('College');
  res.json({ branches: (await query(`${BRANCH_SELECT} WHERE b.college_id = $1 ORDER BY b.name`, [req.params.collegeId])).rows });
}));

router.get('/admin/branches/:id', asyncHandler(async (req, res) => {
  const branch = (await query(`${BRANCH_SELECT} WHERE b.id = $1`, [req.params.id])).rows[0];
  if (!branch) throw notFound('Branch');
  res.json({ branch });
}));

router.patch('/admin/branches/:id', asyncHandler(async (req, res) => {
  const b = schemas.branchPatch.parse(req.body);
  const { sets, vals } = buildPatch(b, { name: 'name', code: 'code' });
  if (!sets.length) throw new ApiError(400, 'NO_CHANGES', 'Nothing to update');
  vals.push(req.params.id);
  const r = await query(`UPDATE branches SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length} RETURNING id`, vals);
  if (!r.rowCount) throw notFound('Branch');
  res.json({ branch: (await query(`${BRANCH_SELECT} WHERE b.id = $1`, [req.params.id])).rows[0] });
}));

router.delete('/admin/branches/:id', asyncHandler(async (req, res) => {
  const r = await query('DELETE FROM branches WHERE id = $1', [req.params.id]); // blocked (409) while students exist
  if (!r.rowCount) throw notFound('Branch');
  res.status(204).end();
}));

// ======================= Master students =======================
const STUDENT_SELECT = `
  SELECT ms.id, ms.college_id AS "collegeId", ms.branch_id AS "branchId", ms.roll_number AS "rollNumber",
         ms.full_name AS "fullName", ms.email, ms.phone,
         (u.id IS NOT NULL) AS registered, u.id AS "userId", u.status AS "accountStatus",
         ms.created_at AS "createdAt", ms.updated_at AS "updatedAt"
  FROM master_students ms LEFT JOIN users u ON u.master_student_id = ms.id`;

const getStudent = async (id) => (await query(`${STUDENT_SELECT} WHERE ms.id = $1`, [id])).rows[0];

// Single add
router.post('/admin/branches/:branchId/students', asyncHandler(async (req, res) => {
  const b = schemas.student.parse(req.body);
  const branch = (await query('SELECT id, college_id FROM branches WHERE id = $1', [req.params.branchId])).rows[0];
  if (!branch) throw notFound('Branch');
  const { rows } = await query(
    `INSERT INTO master_students (college_id, branch_id, roll_number, full_name, email, phone)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [branch.college_id, branch.id, b.rollNumber, b.fullName || null, b.email || null, b.phone || null],
  );
  res.status(201).json({ student: await getStudent(rows[0].id) });
}));

// Bulk add: CSV upload (multipart field "file") or JSON { "students": [...] }
// CSV columns: rollNumber (required), fullName, email, phone. Valid rows are saved; failures are reported per row.
router.post('/admin/branches/:branchId/students/bulk', upload.single('file'), asyncHandler(async (req, res) => {
  const branch = (await query('SELECT id, college_id FROM branches WHERE id = $1', [req.params.branchId])).rows[0];
  if (!branch) throw notFound('Branch');
  const rows = await readBulkRows(req, 'students', MAX_STUDENT_ROWS);

  const failed = [];
  const valid = [];
  const seen = new Set();
  rows.forEach((raw, i) => {
    const parsed = schemas.student.safeParse(raw);
    if (!parsed.success) {
      return failed.push({ row: i + 1, rollNumber: raw?.rollNumber ?? null, errors: parsed.error.issues.map((x) => ({ field: x.path.join('.'), code: 'INVALID', message: x.message })) });
    }
    const s = parsed.data;
    if (seen.has(s.rollNumber)) {
      return failed.push({ row: i + 1, rollNumber: s.rollNumber, errors: [{ field: 'rollNumber', code: 'DUPLICATE_IN_FILE', message: 'Roll number appears more than once in this upload' }] });
    }
    seen.add(s.rollNumber);
    valid.push({ ...s, row: i + 1 });
  });

  let inserted = 0;
  if (valid.length) {
    const r = await query(
      `INSERT INTO master_students (college_id, branch_id, roll_number, full_name, email, phone)
       SELECT $1, $2, t.roll, t.name, t.email, t.phone
       FROM unnest($3::text[], $4::text[], $5::text[], $6::text[]) AS t(roll, name, email, phone)
       ON CONFLICT (college_id, roll_number) DO NOTHING
       RETURNING roll_number`,
      [branch.college_id, branch.id, valid.map((v) => v.rollNumber), valid.map((v) => v.fullName ?? null), valid.map((v) => v.email ?? null), valid.map((v) => v.phone ?? null)],
    );
    inserted = r.rowCount;
    const saved = new Set(r.rows.map((x) => x.roll_number));
    for (const v of valid) {
      if (!saved.has(v.rollNumber)) failed.push({ row: v.row, rollNumber: v.rollNumber, errors: [{ field: 'rollNumber', code: 'ROLL_EXISTS', message: 'This roll number already exists in this college' }] });
    }
  }
  failed.sort((a, b) => a.row - b.row);
  res.status(failed.length && !inserted ? 422 : 201).json({ total: rows.length, inserted, failedCount: failed.length, failed });
}));

// List students of a branch (search by roll number / name / email, filter registered)
router.get('/admin/branches/:branchId/students', asyncHandler(async (req, res) => {
  const q = schemas.studentList.parse(req.query);
  const branch = await query('SELECT 1 FROM branches WHERE id = $1', [req.params.branchId]);
  if (!branch.rowCount) throw notFound('Branch');

  const where = ['ms.branch_id = $1'];
  const vals = [req.params.branchId];
  if (q.search) { vals.push(likeTerm(q.search)); where.push(`(ms.roll_number ILIKE $${vals.length} OR ms.full_name ILIKE $${vals.length} OR ms.email ILIKE $${vals.length})`); }
  if (q.registered) where.push(q.registered === 'true' ? 'u.id IS NOT NULL' : 'u.id IS NULL');
  const whereSql = where.join(' AND ');

  const total = (await query(`SELECT count(*)::int AS n FROM master_students ms LEFT JOIN users u ON u.master_student_id = ms.id WHERE ${whereSql}`, vals)).rows[0].n;
  const rows = (await query(`${STUDENT_SELECT} WHERE ${whereSql} ORDER BY ms.roll_number LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`, [...vals, q.limit, (q.page - 1) * q.limit])).rows;
  res.json({ students: rows, page: q.page, limit: q.limit, total });
}));

router.get('/admin/students/:id', asyncHandler(async (req, res) => {
  const student = await getStudent(req.params.id);
  if (!student) throw notFound('Student');
  res.json({ student });
}));

// Edit any detail of a student. If the student already signed up, the account details are kept in sync.
router.patch('/admin/students/:id', asyncHandler(async (req, res) => {
  const b = schemas.studentPatch.parse(req.body);
  await tx(async (db) => {
    const cur = (await db.query('SELECT * FROM master_students WHERE id = $1 FOR UPDATE', [req.params.id])).rows[0];
    if (!cur) throw notFound('Student');
    const data = { ...b };
    if (b.branchId) {
      const br = (await db.query('SELECT college_id FROM branches WHERE id = $1', [b.branchId])).rows[0];
      if (!br) throw notFound('Branch');
      if (br.college_id !== cur.college_id) throw new ApiError(400, 'BRANCH_COLLEGE_MISMATCH', 'The new branch belongs to a different college', [{ field: 'branchId', code: 'BRANCH_COLLEGE_MISMATCH', message: 'Branch must belong to the same college' }]);
    }
    const { sets, vals } = buildPatch(data, { rollNumber: 'roll_number', branchId: 'branch_id', fullName: 'full_name', email: 'email', phone: 'phone' });
    if (!sets.length) throw new ApiError(400, 'NO_CHANGES', 'Nothing to update');
    vals.push(req.params.id);
    await db.query(`UPDATE master_students SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length}`, vals);

    const u = buildPatch({ fullName: b.fullName ?? undefined, email: b.email, phone: b.phone }, { fullName: 'full_name', email: 'email', phone: 'phone' });
    if (u.sets.length) {
      u.vals.push(req.params.id);
      await db.query(`UPDATE users SET ${u.sets.join(', ')}, updated_at = now() WHERE master_student_id = $${u.vals.length}`, u.vals);
    }
  });
  res.json({ student: await getStudent(req.params.id) });
}));

// Deleting a student also deletes their login account (if they had signed up).
router.delete('/admin/students/:id', asyncHandler(async (req, res) => {
  const r = await query('DELETE FROM master_students WHERE id = $1', [req.params.id]);
  if (!r.rowCount) throw notFound('Student');
  res.status(204).end();
}));

// ======================= Users (staff + students' accounts) =======================
// Add one staff member. If "password" is omitted a temporary one is generated and returned once.
router.post('/admin/users', asyncHandler(async (req, res) => {
  const b = schemas.staff.parse(req.body);
  const result = await createStaffUser({ query }, { ...b, createdBy: req.user.id });
  res.status(201).json(result);
}));

// Bulk add staff: CSV (multipart "file") or JSON { "users": [...] }.  Columns: role, fullName, email, phone, password
router.post('/admin/users/bulk', upload.single('file'), asyncHandler(async (req, res) => {
  const rows = await readBulkRows(req, 'users', MAX_STAFF_ROWS);
  const created = [];
  const failed = [];
  for (const [i, raw] of rows.entries()) {
    try {
      const b = schemas.staff.parse(raw);
      const r = await createStaffUser({ query }, { ...b, createdBy: req.user.id });
      created.push({ row: i + 1, ...r });
    } catch (err) {
      const e = normalizeError(err);
      failed.push({ row: i + 1, email: raw?.email ?? null, errors: e.errors || [{ field: '', code: e.code, message: e.message }] });
    }
  }
  res.status(failed.length && !created.length ? 422 : 201).json({ total: rows.length, createdCount: created.length, failedCount: failed.length, created, failed });
}));

router.get('/admin/users', asyncHandler(async (req, res) => {
  const q = schemas.userList.parse(req.query);
  const where = ['true'];
  const vals = [];
  if (q.role) { vals.push(q.role); where.push(`u.role = $${vals.length}`); }
  if (q.status) { vals.push(q.status); where.push(`u.status = $${vals.length}`); }
  if (q.search) { vals.push(likeTerm(q.search)); where.push(`(u.full_name ILIKE $${vals.length} OR u.email ILIKE $${vals.length} OR ms.roll_number ILIKE $${vals.length})`); }
  const whereSql = where.join(' AND ');
  const total = (await query(`SELECT count(*)::int AS n FROM users u LEFT JOIN master_students ms ON ms.id = u.master_student_id WHERE ${whereSql}`, vals)).rows[0].n;
  const rows = (await query(`${USER_SELECT} WHERE ${whereSql} ORDER BY u.created_at DESC LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`, [...vals, q.limit, (q.page - 1) * q.limit])).rows;
  res.json({ users: rows.map(userDto), page: q.page, limit: q.limit, total });
}));

router.get('/admin/users/:id', asyncHandler(async (req, res) => {
  const u = await findUser({ query }, req.params.id);
  if (!u) throw notFound('User');
  res.json({ user: userDto(u) });
}));

router.patch('/admin/users/:id', asyncHandler(async (req, res) => {
  const b = schemas.userPatch.parse(req.body);
  const cur = await findUser({ query }, req.params.id);
  if (!cur) throw notFound('User');
  if (cur.role === 'student' && (b.fullName !== undefined || b.email !== undefined || b.phone !== undefined || b.role !== undefined)) {
    throw new ApiError(400, 'USE_STUDENT_ENDPOINT', 'Edit student details with PATCH /admin/students/:id (master data). Here you can only change status.');
  }
  if (cur.role === 'admin' && req.params.id !== req.user.id) throw new ApiError(403, 'FORBIDDEN', 'Other admin accounts cannot be modified');
  if (req.params.id === req.user.id && (b.status === 'disabled' || b.role)) throw new ApiError(400, 'SELF_CHANGE', 'You cannot disable or change the role of your own account');
  if (b.role) {
    const r = (await query('SELECT admin_creatable FROM roles WHERE key = $1', [b.role])).rows[0];
    if (!r || !r.admin_creatable) throw new ApiError(400, 'ROLE_NOT_ASSIGNABLE', `Role "${b.role}" cannot be assigned`, [{ field: 'role', code: 'ROLE_NOT_ASSIGNABLE', message: 'Role cannot be assigned' }]);
  }
  const { sets, vals } = buildPatch(b, { fullName: 'full_name', email: 'email', phone: 'phone', status: 'status', role: 'role' });
  if (!sets.length) throw new ApiError(400, 'NO_CHANGES', 'Nothing to update');
  vals.push(req.params.id);
  await tx(async (db) => {
    await db.query(`UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length}`, vals);
    if (b.status === 'disabled') await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [req.params.id]);
  });
  res.json({ user: userDto(await findUser({ query }, req.params.id)) });
}));

router.post('/admin/users/:id/reset-password', asyncHandler(async (req, res) => {
  const b = schemas.resetPassword.parse(req.body);
  const cur = await findUser({ query }, req.params.id);
  if (!cur) throw notFound('User');
  if (cur.role === 'admin' && cur.id !== req.user.id) throw new ApiError(403, 'FORBIDDEN', 'Other admin accounts cannot be modified');
  const temporaryPassword = b.password ? undefined : generatePassword();
  const hash = await hashPassword(b.password || temporaryPassword);
  await tx(async (db) => {
    await db.query('UPDATE users SET password_hash = $2, must_change_password = true, updated_at = now() WHERE id = $1', [cur.id, hash]);
    await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [cur.id]);
    // A new password lifts any pause from wrong tries, for both ways of signing in (email, or college and roll number).
    await db.query(
      `DELETE FROM login_failures WHERE account IN (
         SELECT lower(u.email) FROM users u WHERE u.id = $1 AND u.email IS NOT NULL
         UNION SELECT lower(ms.college_id::text || ':' || ms.roll_number) FROM users u JOIN master_students ms ON ms.id = u.master_student_id WHERE u.id = $1)`, [cur.id]);
  });
  res.json({ message: 'Password reset. The user must change it at next login.', ...(temporaryPassword ? { temporaryPassword } : {}) });
}));

// Deletes the login account only. For a student the master-data record stays, so they can sign up again.
router.delete('/admin/users/:id', asyncHandler(async (req, res) => {
  const cur = await findUser({ query }, req.params.id);
  if (!cur) throw notFound('User');
  if (cur.role === 'admin') throw new ApiError(403, 'FORBIDDEN', 'Admin accounts cannot be deleted');
  await query('DELETE FROM users WHERE id = $1', [req.params.id]);
  res.status(204).end();
}));

module.exports = router;
