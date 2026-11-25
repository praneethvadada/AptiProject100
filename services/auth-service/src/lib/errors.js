const { ZodError } = require('zod');

class ApiError extends Error {
  constructor(status, code, message, errors) {
    super(message);
    this.status = status;
    this.code = code;
    this.errors = errors; // optional per-field list: [{ field, code, message }]
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Unique-constraint name -> friendly error
const CONSTRAINTS = {
  colleges_name_uniq: ['COLLEGE_EXISTS', 'A college with this name already exists', 'name'],
  branches_college_name_uniq: ['BRANCH_EXISTS', 'This college already has a branch with this name', 'name'],
  master_students_college_roll_uniq: ['ROLL_EXISTS', 'This roll number already exists in this college', 'rollNumber'],
  users_email_uniq: ['EMAIL_TAKEN', 'This email is already in use', 'email'],
  batches_college_name_uniq: ['BATCH_EXISTS', 'This college already has a batch with this name', 'name'],
  users_mobile_uniq: ['MOBILE_TAKEN', 'This mobile number already has an account', 'mobile'],
  join_codes_code_uniq: ['JOIN_CODE_EXISTS', 'This join code already exists', 'code'],
  memberships_user_code_uniq: ['ALREADY_IN_BATCH', 'You are already in this batch', 'joinCode'],
  users_master_student_uniq: ['ALREADY_REGISTERED', 'This roll number has already signed up', 'rollNumber'],
};

// Turns any thrown error (ApiError, zod, postgres, multer, bad JSON) into { status, code, message, errors }.
function normalizeError(err) {
  if (err instanceof ApiError) return { status: err.status, code: err.code, message: err.message, errors: err.errors };
  if (err instanceof ZodError) {
    const errors = err.issues.map((i) => ({ field: i.path.join('.'), code: 'INVALID', message: i.message }));
    return { status: 400, code: 'VALIDATION_ERROR', message: 'Invalid request', errors };
  }
  if (err.code === '23505') {
    const [code, message, field] = CONSTRAINTS[err.constraint] || ['DUPLICATE', 'Duplicate value', undefined];
    return { status: 409, code, message, errors: field ? [{ field, code, message }] : undefined };
  }
  if (err.code === '23503') {
    return { status: 409, code: 'IN_USE', message: 'This record is still referenced by other records (branches, students or accounts). Remove those first.' };
  }
  if (err.code === '22P02') return { status: 400, code: 'INVALID_ID', message: 'Invalid id format' };
  if (err.type === 'entity.parse.failed') return { status: 400, code: 'INVALID_JSON', message: 'Request body is not valid JSON' };
  if (err.name === 'MulterError') return { status: 400, code: 'UPLOAD_ERROR', message: err.code === 'LIMIT_FILE_SIZE' ? 'File too large (max 2 MB)' : err.message };
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong' };
}

function errorHandler(err, _req, res, _next) {
  const e = normalizeError(err);
  if (e.status === 500) console.error(err);
  const extra = {};
  if (err.attemptsLeft !== undefined) extra.attemptsLeft = err.attemptsLeft;
  if (err.retryAfterSec !== undefined) extra.retryAfterSec = err.retryAfterSec;
  res.status(e.status).json({ error: e.message, code: e.code, ...(e.errors ? { errors: e.errors } : {}), ...extra });
}

module.exports = { ApiError, asyncHandler, normalizeError, errorHandler };
