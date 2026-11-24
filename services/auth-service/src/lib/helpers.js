const { parse: parseCsvSync } = require('csv-parse/sync');
const { ApiError } = require('./errors');

// Build "col = $n" fragments from the keys present (not undefined) in data.
// map: { camelCaseKey: 'column_name' }
function buildPatch(data, map) {
  const sets = [];
  const vals = [];
  for (const [key, col] of Object.entries(map)) {
    if (data[key] !== undefined) {
      vals.push(data[key]);
      sets.push(`${col} = $${vals.length}`);
    }
  }
  return { sets, vals };
}

function requireUser(req) {
  // Set by the gateway from the verified JWT. Services are not reachable from outside.
  const id = req.headers['x-user-id'];
  if (!id) throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication required');
  return { id, role: req.headers['x-user-role'] };
}

const requireAuth = (req, _res, next) => {
  try { req.user = requireUser(req); next(); } catch (e) { next(e); }
};
const requireAdmin = (req, _res, next) => {
  try {
    req.user = requireUser(req);
    if (req.user.role !== 'admin') throw new ApiError(403, 'FORBIDDEN', 'Admin only');
    next();
  } catch (e) { next(e); }
};

// ---- CSV ----
// Header aliases so "Roll No", "roll_number", "Name" etc. all work.
const ALIASES = {
  rollnumber: 'rollNumber', rollno: 'rollNumber', roll: 'rollNumber', rollnum: 'rollNumber',
  fullname: 'fullName', name: 'fullName', studentname: 'fullName',
  email: 'email', emailid: 'email', mail: 'email',
  phone: 'phone', mobile: 'phone', phonenumber: 'phone', mobilenumber: 'phone',
  role: 'role', password: 'password',
};
const canon = (h) => { const k = String(h).toLowerCase().replace(/[^a-z0-9]/g, ''); return ALIASES[k] || k; };

function parseCsv(buffer) {
  try {
    return parseCsvSync(buffer, { columns: (hdr) => hdr.map(canon), skip_empty_lines: true, trim: true, bom: true, relax_column_count: true });
  } catch (e) {
    throw new ApiError(400, 'INVALID_CSV', `Could not read CSV: ${e.message}`);
  }
}

// Rows come from an uploaded CSV (multipart field "file") or JSON body { [jsonKey]: [...] }.
function readBulkRows(req, jsonKey, max) {
  let rows;
  if (req.file) rows = parseCsv(req.file.buffer);
  else if (Array.isArray(req.body?.[jsonKey])) rows = req.body[jsonKey];
  else throw new ApiError(400, 'NO_DATA', `Upload a CSV in form field "file" or send JSON { "${jsonKey}": [...] }`);
  if (rows.length === 0) throw new ApiError(400, 'NO_DATA', 'No rows found');
  if (rows.length > max) throw new ApiError(400, 'TOO_MANY_ROWS', `At most ${max} rows per upload`);
  return rows;
}

const likeTerm = (s) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

module.exports = { buildPatch, requireAuth, requireAdmin, readBulkRows, likeTerm };
