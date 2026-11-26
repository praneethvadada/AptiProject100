const router = require('express').Router();
const { query, tx } = require('../db');
const { ApiError, asyncHandler } = require('../lib/errors');
const schemas = require('../lib/schemas');
const { issueTokens, hashToken } = require('../lib/tokens');
const { USER_SELECT, userDto, findUser, hashPassword, checkPassword } = require('../lib/users');
const guard = require('../lib/loginGuard');

// ---------- Dropdown data for the signup form ----------
router.get('/public/colleges', asyncHandler(async (_req, res) => {
  const { rows } = await query('SELECT id, name, code FROM colleges ORDER BY name');
  res.json({ colleges: rows });
}));

router.get('/public/colleges/:collegeId/branches', asyncHandler(async (req, res) => {
  const { rows: c } = await query('SELECT id FROM colleges WHERE id = $1', [req.params.collegeId]);
  if (!c[0]) throw new ApiError(404, 'COLLEGE_NOT_FOUND', 'College not found');
  const { rows } = await query('SELECT id, name, code FROM branches WHERE college_id = $1 ORDER BY name', [req.params.collegeId]);
  res.json({ branches: rows });
}));

// ---------- Student signup (auto-approval against master data) ----------
const norm = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
const digits = (s) => String(s).replace(/\D/g, '').slice(-10);

router.post('/signup', asyncHandler(async (req, res) => {
  const body = schemas.signup.parse(req.body);
  const errors = [];
  const add = (field, code, message) => errors.push({ field, code, message });

  const college = (await query('SELECT id, name FROM colleges WHERE id = $1', [body.collegeId])).rows[0];
  if (!college) add('collegeId', 'COLLEGE_NOT_FOUND', 'Selected college does not exist');

  let branch;
  if (college) {
    branch = (await query('SELECT id, name, college_id FROM branches WHERE id = $1', [body.branchId])).rows[0];
    if (!branch) add('branchId', 'BRANCH_NOT_FOUND', 'Selected branch does not exist');
    else if (branch.college_id !== college.id) {
      add('branchId', 'BRANCH_COLLEGE_MISMATCH', `Selected branch does not belong to ${college.name}`);
      branch = undefined;
    }
  }

  let master;
  if (college) {
    master = (await query('SELECT * FROM master_students WHERE college_id = $1 AND roll_number = $2', [college.id, body.rollNumber])).rows[0];
    if (!master) add('rollNumber', 'ROLL_NOT_FOUND', `Roll number ${body.rollNumber} was not found for ${college.name}`);
    else if (branch && master.branch_id !== branch.id) {
      add('branchId', 'BRANCH_MISMATCH', `Roll number ${body.rollNumber} is not registered under ${branch.name}`);
    }
  }

  // If the admin recorded these details, the student must match them. Anything missing in master data is accepted.
  if (master) {
    if (master.full_name && norm(master.full_name) !== norm(body.fullName)) add('fullName', 'NAME_MISMATCH', 'Name does not match the college records');
    if (master.email && body.email && master.email !== body.email) add('email', 'EMAIL_MISMATCH', 'Email does not match the college records');
    if (master.phone && body.phone && digits(master.phone) !== digits(body.phone)) add('phone', 'PHONE_MISMATCH', 'Phone number does not match the college records');
  }

  if (errors.length) throw new ApiError(422, 'SIGNUP_REJECTED', 'Signup details do not match the college records', errors);

  const passwordHash = await hashPassword(body.password);

  const result = await tx(async (db) => {
    const existing = await db.query('SELECT 1 FROM users WHERE master_student_id = $1', [master.id]);
    if (existing.rowCount) throw new ApiError(409, 'ALREADY_REGISTERED', 'This roll number has already signed up. Please log in.', [{ field: 'rollNumber', code: 'ALREADY_REGISTERED', message: 'This roll number has already signed up' }]);

    const fullName = master.full_name || body.fullName;
    const email = master.email || body.email || null;
    const phone = master.phone || body.phone || null;
    const { rows } = await db.query(
      `INSERT INTO users (role, email, password_hash, full_name, phone, master_student_id)
       VALUES ('student', $1, $2, $3, $4, $5) RETURNING id`,
      [email, passwordHash, fullName, phone, master.id],
    );
    // Details the admin left blank are filled in from the signup and then locked (only admin can edit).
    await db.query(
      `UPDATE master_students SET full_name = COALESCE(full_name, $2), email = COALESCE(email, $3),
              phone = COALESCE(phone, $4), updated_at = now() WHERE id = $1`,
      [master.id, fullName, email, phone],
    );
    const user = await findUser(db, rows[0].id);
    const tokens = await issueTokens(db, user);
    return { user: userDto(user), ...tokens };
  });

  res.status(201).json({ status: 'APPROVED', message: 'Signup approved', ...result });
}));

// ---------- Login (all roles) ----------
// Staff/admin: { email, password }    Student: { collegeId, rollNumber, password } or { email, password }
// Compared against when the user does not exist, so response time doesn't reveal which accounts exist.
const DUMMY_HASH = require('bcryptjs').hashSync('not-a-real-password', 10);

router.post('/login', asyncHandler(async (req, res) => {
  const body = schemas.login.parse(req.body);
  const account = guard.accountOf(body), address = guard.addressOf(req);
  await guard.assertNotPaused(account, address);
  let row;
  if (body.email) {
    row = (await query(`${USER_SELECT} WHERE u.email = $1`, [body.email])).rows[0];
  } else {
    row = (await query(`${USER_SELECT} WHERE u.role = 'student' AND ms.college_id = $1 AND ms.roll_number = $2`, [body.collegeId, body.rollNumber])).rows[0];
  }

  const ok = await checkPassword(body.password, row && row.password_hash ? row.password_hash : DUMMY_HASH);
  if (!row || !row.password_hash || !ok) {
    await guard.recordFailure(account, address);
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
  }
  await guard.clearFailures(account, address);
  if (row.status !== 'active') throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account is disabled. Contact your administrator.');

  const result = await tx(async (db) => {
    await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [row.id]);
    return issueTokens(db, row);
  });
  res.json({ user: userDto(row), ...result });
}));

// ---------- Refresh (rotating) & logout ----------
router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = schemas.refresh.parse(req.body);
  const hash = hashToken(refreshToken);

  const result = await tx(async (db) => {
    const { rows } = await db.query('SELECT id, user_id, revoked_at, expires_at FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE', [hash]);
    const t = rows[0];
    if (!t) throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
    if (t.revoked_at) {
      // A used token being replayed suggests theft: end all sessions of this user.
      // (returned, not thrown: throwing would roll the revocation back)
      await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [t.user_id]);
      return { reused: true };
    }
    if (new Date(t.expires_at) < new Date()) throw new ApiError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token expired. Please log in again.');

    const user = await findUser(db, t.user_id);
    if (!user || user.status !== 'active') throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account is disabled');
    await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1', [t.id]);
    return { user: userDto(user), ...(await issueTokens(db, user)) };
  });
  if (result.reused) throw new ApiError(401, 'REFRESH_TOKEN_REUSED', 'Refresh token already used. Please log in again.');
  res.json(result);
}));

router.post('/logout', asyncHandler(async (req, res) => {
  const { refreshToken } = schemas.refresh.parse(req.body);
  await query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [hashToken(refreshToken)]);
  res.status(204).end();
}));

module.exports = router;
