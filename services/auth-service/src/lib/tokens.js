const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'dev-only-change-me'; // must equal the gateway's JWT_SECRET
const ACCESS_TTL = process.env.ACCESS_TOKEN_TTL || '15m';
const REFRESH_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7);

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

// Creates a new access JWT (verified by the gateway) + an opaque refresh token (hash stored in DB).
async function issueTokens(client, user) {
  const accessToken = jwt.sign({ sub: user.id, role: user.role }, SECRET, { expiresIn: ACCESS_TTL });
  const refreshToken = crypto.randomBytes(48).toString('base64url');
  await client.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [user.id, hashToken(refreshToken), REFRESH_DAYS],
  );
  const { exp } = jwt.decode(accessToken);
  return { tokenType: 'Bearer', accessToken, accessTokenExpiresAt: new Date(exp * 1000).toISOString(), refreshToken };
}

module.exports = { issueTokens, hashToken };
