// Guardian agreement for learners under 18 (DPDP Act 2023; wireframes J4 to J6).
const crypto = require('crypto');
const { ApiError } = require('./errors');
const { hashToken } = require('./tokens');
const otp = require('./otp');

const WEB_URL = (process.env.PUBLIC_WEB_URL || 'http://localhost:13000').replace(/\/+$/, '');
const CONSENT_DAYS = 7;
// A learner chooses the number that is messaged, so requests are held back: nobody should be able to pester a number.
const WAIT_SECONDS = 60, PER_DAY = 5;

/** pending | expired | granted | declined | withdrawn. A request replaced by a newer one reads as expired. */
const effectiveStatus = (row) => (row.status === 'superseded' || (row.status === 'pending' && new Date(row.expires_at) < new Date()) ? 'expired' : row.status);

const refuse = (status, code, message, field) => new ApiError(status, code, message, field ? [{ field, code, message }] : undefined);

/** Sends (or sends again) a request to `guardianMobile`. Run inside a transaction. */
async function createConsentRequest(db, learnerId, guardianMobile) {
  const learner = (await db.query('SELECT id, full_name, mobile, consent_status FROM users WHERE id = $1 FOR UPDATE', [learnerId])).rows[0];
  if (!learner) throw refuse(404, 'USER_NOT_FOUND', 'User not found');
  if (learner.consent_status === 'granted') throw refuse(409, 'CONSENT_ALREADY_GIVEN', 'Your guardian has already agreed.');
  if (guardianMobile === learner.mobile) throw refuse(422, 'GUARDIAN_SAME_NUMBER', 'This is your own number. Enter your parent’s or guardian’s number.', 'guardianMobile');

  const seen = (await db.query(
    `SELECT extract(epoch FROM now() - max(created_at) FILTER (WHERE learner_id = $1))::int AS since,
            count(*) FILTER (WHERE learner_id = $1 AND created_at > now() - interval '1 day')::int AS mine,
            count(*) FILTER (WHERE guardian_mobile = $2 AND created_at > now() - interval '1 day')::int AS theirs
     FROM guardian_consents WHERE learner_id = $1 OR guardian_mobile = $2`, [learnerId, guardianMobile])).rows[0];
  if (seen.since !== null && seen.since < WAIT_SECONDS) {
    const wait = WAIT_SECONDS - seen.since;
    throw Object.assign(refuse(429, 'GUARDIAN_WAIT', `Please wait ${wait} seconds before sending it again.`), { retryAfterSec: wait });
  }
  if (seen.mine >= PER_DAY) throw refuse(429, 'GUARDIAN_LIMIT', 'You have sent several requests today. Try again tomorrow.');
  if (seen.theirs >= PER_DAY) throw refuse(429, 'GUARDIAN_LIMIT', 'That number has had several requests today. Try again tomorrow.');

  await db.query("UPDATE guardian_consents SET status = 'superseded' WHERE learner_id = $1 AND status = 'pending'", [learnerId]);
  const token = crypto.randomBytes(32).toString('base64url');
  await db.query(
    `INSERT INTO guardian_consents (learner_id, guardian_mobile, token_hash, expires_at)
     VALUES ($1,$2,$3, now() + make_interval(days => $4))`, [learnerId, guardianMobile, hashToken(token), CONSENT_DAYS]);
  await db.query("UPDATE users SET guardian_mobile = $2, consent_status = 'pending', updated_at = now() WHERE id = $1", [learnerId, guardianMobile]);
  const link = `${WEB_URL}/g/${token}`;
  await otp.deliver('mobile', guardianMobile, `${learner.full_name} has asked for your agreement to use NEBRIQO. Read and agree: ${link}`);
  return { link, requestedAt: new Date().toISOString(), expiresInDays: CONSENT_DAYS };
}

module.exports = { CONSENT_DAYS, WAIT_SECONDS, PER_DAY, effectiveStatus, createConsentRequest };
