const { parse: parseCsvSync } = require('csv-parse/sync');
const ExcelJS = require('exceljs');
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

const requireRoles = (...roles) => (req, _res, next) => {
  try {
    req.user = requireUser(req);
    if (!roles.includes(req.user.role)) throw new ApiError(403, 'FORBIDDEN', 'Not allowed for your role');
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

// Excel (.xlsx): first sheet, first row is the header (same column names as the CSV).
async function parseXlsx(buffer) {
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const text = (c) => { const v = c.value; if (v === null || v === undefined) return ''; if (typeof v === 'object') return String(v.text ?? v.result ?? (v.richText ? v.richText.map((r) => r.text).join('') : '')); return String(v); };
    const header = ws.getRow(1).values.slice(1).map((h) => canon(h ?? ''));
    const rows = [];
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      if (n === 1) return;
      const obj = {};
      header.forEach((key, i) => { if (key) { const v = text(row.getCell(i + 1)).trim(); if (v !== '') obj[key] = v; } });
      if (Object.keys(obj).length) rows.push(obj);
    });
    return rows;
  } catch (e) {
    throw new ApiError(400, 'INVALID_XLSX', `Could not read the Excel file: ${e.message}`);
  }
}
const isXlsx = (f) => /\.xlsx$/i.test(f.originalname || '') || (f.buffer && f.buffer[0] === 0x50 && f.buffer[1] === 0x4b);   // zip magic "PK"

// Rows come from an uploaded Excel or CSV file (multipart field "file") or JSON body { [jsonKey]: [...] }.
async function readBulkRows(req, jsonKey, max) {
  let rows;
  if (req.file) rows = isXlsx(req.file) ? await parseXlsx(req.file.buffer) : parseCsv(req.file.buffer);
  else if (Array.isArray(req.body?.[jsonKey])) rows = req.body[jsonKey];
  else throw new ApiError(400, 'NO_DATA', `Upload an Excel or CSV file in form field "file" or send JSON { "${jsonKey}": [...] }`);
  if (rows.length === 0) throw new ApiError(400, 'NO_DATA', 'No rows found');
  if (rows.length > max) throw new ApiError(400, 'TOO_MANY_ROWS', `At most ${max} rows per upload`);
  return rows;
}

const likeTerm = (s) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

module.exports = { buildPatch, requireAuth, requireAdmin, requireRoles, readBulkRows, likeTerm };
