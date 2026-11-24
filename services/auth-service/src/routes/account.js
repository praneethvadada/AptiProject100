const router = require('express').Router();
const { query, tx } = require('../db');
const { ApiError, asyncHandler } = require('../lib/errors');
const schemas = require('../lib/schemas');
const { requireAuth } = require('../lib/helpers');
const { issueTokens } = require('../lib/tokens');
const { userDto, fullUserDto, findUser, hashPassword, checkPassword } = require('../lib/users');

// Profile page data for the logged-in user (any role). Read-only: only the admin can edit profile details.
router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await findUser({ query }, req.user.id);
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  if (user.status !== 'active') throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account is disabled');
  res.json({ user: await fullUserDto({ query }, user) });
}));

router.post('/change-password', requireAuth, asyncHandler(async (req, res) => {
  const body = schemas.changePassword.parse(req.body);
  const user = await findUser({ query }, req.user.id);
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  if (!user.password_hash) throw new ApiError(400, 'NO_PASSWORD', 'This account signs in with a code and has no password');
  if (!(await checkPassword(body.currentPassword, user.password_hash))) {
    throw new ApiError(400, 'WRONG_PASSWORD', 'Current password is incorrect', [{ field: 'currentPassword', code: 'WRONG_PASSWORD', message: 'Current password is incorrect' }]);
  }
  const hash = await hashPassword(body.newPassword);
  const tokens = await tx(async (db) => {
    await db.query('UPDATE users SET password_hash = $2, must_change_password = false, updated_at = now() WHERE id = $1', [user.id, hash]);
    // sign out every other session, then hand back a fresh one
    await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [user.id]);
    return issueTokens(db, user);
  });
  res.json({ message: 'Password changed', ...tokens });
}));

module.exports = router;
