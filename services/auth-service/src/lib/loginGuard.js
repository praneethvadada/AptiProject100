// Password guessing: after too many wrong tries an account is paused for a while.
//   From one address: 10 wrong passwords in 15 minutes pauses that account for that address only, so someone guessing from
//   elsewhere cannot lock the real person out.
//   From everywhere together: 50 in 15 minutes pauses the account for everyone (guessing spread over many addresses).
// Unknown accounts are counted the same way, so the replies do not reveal which accounts exist.
const { query } = require('../db');
const { ApiError } = require('./errors');

const WINDOW = "interval '15 minutes'";
const PER_ADDRESS = 10;
const PER_ACCOUNT = 50;

const accountOf = (body) => (body.email ? String(body.email) : `${body.collegeId}:${body.rollNumber}`).trim().toLowerCase().slice(0, 200);
const addressOf = (req) => String(req.headers['x-client-ip'] || req.ip || 'unknown').slice(0, 64);

async function assertNotPaused(account, address) {
  const r = (await query(
    `SELECT count(*) FILTER (WHERE address = $2)::int AS here, count(*)::int AS anywhere FROM login_failures WHERE account = $1 AND at > now() - ${WINDOW}`, [account, address])).rows[0];
  if (r.here >= PER_ADDRESS || r.anywhere >= PER_ACCOUNT) throw new ApiError(429, 'ACCOUNT_LOCKED', 'Too many wrong passwords. Try again in 15 minutes, or ask your administrator to reset the password.');
}
async function recordFailure(account, address) {
  await query('INSERT INTO login_failures (account, address) VALUES ($1, $2)', [account, address]);
  await query("DELETE FROM login_failures WHERE account = $1 AND at < now() - interval '1 day'", [account]);
}
const clearFailures = (account, address) => (address
  ? query('DELETE FROM login_failures WHERE account = $1 AND address = $2', [account, address])
  : query('DELETE FROM login_failures WHERE account = $1', [account]));

module.exports = { accountOf, addressOf, assertNotPaused, recordFailure, clearFailures, PER_ADDRESS, PER_ACCOUNT };
