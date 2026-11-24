const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { ApiError } = require('./errors');

// A user row joined with the student's master data (college / branch / roll).
const USER_SELECT = `
  SELECT u.id, u.role, u.email, u.full_name, u.phone, u.status, u.must_change_password,
         u.created_at, u.last_login_at, u.password_hash,
         u.mobile, u.dob, u.segment, u.goal, u.exam_date, u.hours_per_week, u.guardian_mobile, u.consent_status,
         ms.id AS master_student_id, ms.roll_number, ms.college_id, ms.branch_id,
         c.name AS college_name, b.name AS branch_name
  FROM users u
  LEFT JOIN master_students ms ON ms.id = u.master_student_id
  LEFT JOIN colleges c ON c.id = ms.college_id
  LEFT JOIN branches b ON b.id = ms.branch_id`;

function userDto(r) {
  return {
    id: r.id,
    role: r.role,
    fullName: r.full_name,
    email: r.email,
    phone: r.phone,
    status: r.status,
    mustChangePassword: r.must_change_password,
    mobile: r.mobile,
    consentStatus: r.consent_status,
    createdAt: r.created_at,
    lastLoginAt: r.last_login_at,
    ...(r.role === 'learner'
      ? { learner: { dob: r.dob, segment: r.segment, goal: r.goal, examDate: r.exam_date, hoursPerWeek: r.hours_per_week } }
      : {}),
    ...(r.role === 'student'
      ? {
          student: {
            masterStudentId: r.master_student_id,
            rollNumber: r.roll_number,
            collegeId: r.college_id,
            collegeName: r.college_name,
            branchId: r.branch_id,
            branchName: r.branch_name,
          },
        }
      : {}),
  };
}

async function findUser(db, id) {
  const { rows } = await db.query(`${USER_SELECT} WHERE u.id = $1`, [id]);
  return rows[0];
}

// userDto + the places (join codes) a learner belongs to.
async function fullUserDto(db, row) {
  const dto = userDto(row);
  if (row.role === 'learner' || row.role === 'student') {
    const { rows } = await db.query(
      `SELECT j.label, j.programme, to_char(j.valid_until, 'YYYY-MM-DD') AS "validUntil" FROM memberships m
       JOIN join_codes j ON j.id = m.join_code_id WHERE m.user_id = $1 ORDER BY m.joined_at`, [row.id]);
    dto.memberships = rows;
  }
  return dto;
}

const hashPassword = (pw) => bcrypt.hash(pw, 10);
const checkPassword = (pw, hash) => bcrypt.compare(pw, hash);

// Random temporary password that satisfies the password policy (shown to the admin once).
function generatePassword() {
  const pick = (chars) => chars[crypto.randomInt(chars.length)];
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ', lower = 'abcdefghijkmnpqrstuvwxyz', digits = '23456789';
  const all = upper + lower + digits;
  const chars = [pick(upper), pick(lower), pick(digits)];
  while (chars.length < 12) chars.push(pick(all));
  return chars.sort(() => crypto.randomInt(2) - 0.5).join('');
}

// Creates a non-student account (staff). Returns { user, temporaryPassword? }.
async function createStaffUser(db, { role, fullName, email, phone, password, createdBy }) {
  const { rows: roleRows } = await db.query('SELECT admin_creatable FROM roles WHERE key = $1', [role]);
  if (!roleRows[0]) throw new ApiError(400, 'UNKNOWN_ROLE', `Unknown role "${role}"`, [{ field: 'role', code: 'UNKNOWN_ROLE', message: `Unknown role "${role}"` }]);
  if (!roleRows[0].admin_creatable) {
    throw new ApiError(400, 'ROLE_NOT_CREATABLE', `Role "${role}" cannot be created by admin`, [{ field: 'role', code: 'ROLE_NOT_CREATABLE', message: `Role "${role}" cannot be created here` }]);
  }
  const temporaryPassword = password ? undefined : generatePassword();
  const hash = await hashPassword(password || temporaryPassword);
  const { rows } = await db.query(
    `INSERT INTO users (role, email, password_hash, full_name, phone, must_change_password, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [role, email, hash, fullName, phone || null, !password, createdBy || null],
  );
  const user = userDto(await findUser(db, rows[0].id));
  return { user, ...(temporaryPassword ? { temporaryPassword } : {}) };
}

module.exports = { USER_SELECT, userDto, fullUserDto, findUser, hashPassword, checkPassword, generatePassword, createStaffUser };
