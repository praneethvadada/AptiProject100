const crypto = require('crypto');
const router = require('express').Router();
const { query } = require('../db');
const { ApiError, asyncHandler } = require('../lib/errors');
const schemas = require('../lib/schemas');
const { buildPatch, requireAdmin } = require('../lib/helpers');

router.use('/admin/join-codes', requireAdmin);
router.use('/admin/enquiries', requireAdmin);

const SELECT = `
  SELECT j.id, j.code, j.label, j.programme, j.college_id AS "collegeId", j.branch_id AS "branchId",
         to_char(j.valid_until, 'YYYY-MM-DD') AS "validUntil", j.capacity,
         j.requires_registration AS "requiresRegistration", j.batch_id AS "batchId", j.goal_segment AS "goalSegment", j.goal_name AS "goalName",
         j.active, j.created_at AS "createdAt",
         (SELECT count(*)::int FROM memberships m WHERE m.join_code_id = j.id) AS "used"
  FROM join_codes j`;

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const generateCode = () => `NEB-${Array.from({ length: 3 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('')}-${String(crypto.randomInt(100)).padStart(2, '0')}`;

router.post('/admin/join-codes', asyncHandler(async (req, res) => {
  const b = schemas.joinCodeAdmin.parse(req.body);
  if (b.batchId) {                                          // a batch fixes the college
    const bt = (await query('SELECT college_id FROM batches WHERE id = $1', [b.batchId])).rows[0];
    if (!bt) throw new ApiError(404, 'BATCH_NOT_FOUND', 'Batch not found');
    if (b.collegeId && b.collegeId !== bt.college_id) throw new ApiError(400, 'BATCH_COLLEGE_MISMATCH', 'The batch belongs to a different college');
    b.collegeId = bt.college_id;
  }
  if (b.requiresRegistration && !b.collegeId) {
    throw new ApiError(400, 'COLLEGE_REQUIRED', 'A code that checks the roll list must be linked to a college', [{ field: 'collegeId', code: 'COLLEGE_REQUIRED', message: 'Choose a college' }]);
  }
  if (b.branchId) {
    const br = (await query('SELECT college_id FROM branches WHERE id = $1', [b.branchId])).rows[0];
    if (!br || (b.collegeId && br.college_id !== b.collegeId)) throw new ApiError(400, 'BRANCH_COLLEGE_MISMATCH', 'The branch does not belong to that college');
  }
  for (let attempt = 0; ; attempt++) {
    const code = b.code || generateCode();
    try {
      const { rows } = await query(
        `INSERT INTO join_codes (code, label, programme, college_id, branch_id, valid_until, capacity, requires_registration, goal_segment, goal_name, active, batch_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [code, b.label, b.programme || null, b.collegeId || null, b.branchId || null, b.validUntil || null, b.capacity || null, b.requiresRegistration, b.goalSegment || null, b.goalName || null, b.active, b.batchId || null]);
      return res.status(201).json({ joinCode: (await query(`${SELECT} WHERE j.id = $1`, [rows[0].id])).rows[0] });
    } catch (e) {
      if (e.constraint === 'join_codes_code_uniq' && !b.code && attempt < 5) continue; // generated code collided: try another
      throw e;
    }
  }
}));

router.get('/admin/join-codes', asyncHandler(async (_req, res) => {
  res.json({ joinCodes: (await query(`${SELECT} ORDER BY j.created_at DESC`)).rows });
}));

router.patch('/admin/join-codes/:id', asyncHandler(async (req, res) => {
  const b = schemas.joinCodePatch.parse(req.body);
  const { sets, vals } = buildPatch(b, { label: 'label', programme: 'programme', validUntil: 'valid_until', capacity: 'capacity', requiresRegistration: 'requires_registration', active: 'active' });
  if (!sets.length) throw new ApiError(400, 'NO_CHANGES', 'Nothing to update');
  vals.push(req.params.id);
  const r = await query(`UPDATE join_codes SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length} RETURNING id`, vals);
  if (!r.rowCount) throw new ApiError(404, 'JOIN_CODE_NOT_FOUND', 'Join code not found');
  res.json({ joinCode: (await query(`${SELECT} WHERE j.id = $1`, [req.params.id])).rows[0] });
}));

router.delete('/admin/join-codes/:id', asyncHandler(async (req, res) => {
  const r = await query('DELETE FROM join_codes WHERE id = $1', [req.params.id]); // also removes memberships
  if (!r.rowCount) throw new ApiError(404, 'JOIN_CODE_NOT_FOUND', 'Join code not found');
  res.status(204).end();
}));

router.get('/admin/enquiries', asyncHandler(async (_req, res) => {
  const { rows } = await query('SELECT id, name, organisation, mobile, learners, message, created_at AS "createdAt" FROM enquiries ORDER BY created_at DESC LIMIT 200');
  res.json({ enquiries: rows });
}));

module.exports = router;
