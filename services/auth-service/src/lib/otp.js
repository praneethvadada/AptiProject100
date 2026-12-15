const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { query } = require('../db');
const { ApiError } = require('./errors');

const SECRET = process.env.JWT_SECRET || 'dev-only-change-me';
const OTP_TTL_SEC = 300;       // "valid for 5 minutes"
const RESEND_AFTER_SEC = 30;   // "Resend in 0:24"
const MAX_SENDS_PER_HOUR = 5;
const MAX_ATTEMPTS = 3;
// No SMS/email provider is wired yet: in dev mode the code is logged and returned to the caller as `devOtp`.
const DEV_MODE = process.env.OTP_DEV_MODE !== 'false';

const hash = (channel, target, code) => crypto.createHmac('sha256', SECRET).update(`${channel}:${target}:${code}`).digest('hex');

function maskTarget(channel, target) {
  if (channel === 'email') {
    const [u, d] = target.split('@');
    return `${u.slice(0, 2)}${'•'.repeat(Math.max(u.length - 2, 1))}@${d}`;
  }
  const d = target.replace(/\D/g, '').slice(-10);
  return `${d.slice(0, 5)} •• ${d.slice(-3)}`; // 98480 •• 345
}

// Replace this with a real provider (MSG91, Twilio, SES...) before going live.
async function deliver(channel, target, text) {
  console.log(`[otp:${channel}] to ${target}: ${text}`);
}

async function sendOtp(channel, target, text = (c) => `Your NEBRIQO code is ${c}. It is valid for 5 minutes.`) {
  const last = (await query(
    'SELECT created_at FROM otp_codes WHERE channel=$1 AND target=$2 ORDER BY created_at DESC LIMIT 1', [channel, target])).rows[0];
  if (last) {
    const wait = RESEND_AFTER_SEC - Math.floor((Date.now() - new Date(last.created_at).getTime()) / 1000);
    if (wait > 0) throw Object.assign(new ApiError(429, 'OTP_RESEND_WAIT', `Please wait ${wait}s before asking for another code`), { retryAfterSec: wait });
  }
  const sent = (await query(
    "SELECT count(*)::int AS n FROM otp_codes WHERE channel=$1 AND target=$2 AND created_at > now() - interval '1 hour'", [channel, target])).rows[0].n;
  // The hourly cap protects SMS cost and people's phones; in development mode nothing is sent, so a demo is not held up by it.
  if (!DEV_MODE && sent >= MAX_SENDS_PER_HOUR) throw new ApiError(429, 'OTP_TOO_MANY_SENDS', 'Too many codes requested. Try again in an hour.');

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await query('UPDATE otp_codes SET consumed_at = now() WHERE channel=$1 AND target=$2 AND consumed_at IS NULL', [channel, target]);
  await query(
    `INSERT INTO otp_codes (channel, target, code_hash, expires_at) VALUES ($1,$2,$3, now() + make_interval(secs => $4))`,
    [channel, target, hash(channel, target, code), OTP_TTL_SEC]);
  await deliver(channel, target, text(code));
  return {
    sent: true, maskedTarget: maskTarget(channel, target), expiresInSec: OTP_TTL_SEC, resendAfterSec: RESEND_AFTER_SEC,
    ...(DEV_MODE ? { devOtp: code } : {}),
  };
}

// Throws ApiError unless `code` is the live code for (channel, target). Consumes it on success.
async function checkOtp(channel, target, code) {
  const row = (await query(
    `SELECT id, code_hash, attempts, expires_at FROM otp_codes
     WHERE channel=$1 AND target=$2 AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1`, [channel, target])).rows[0];
  if (!row || new Date(row.expires_at) < new Date()) throw new ApiError(400, 'OTP_EXPIRED', 'This code has expired. Ask for a new one.');
  if (row.attempts >= MAX_ATTEMPTS) throw new ApiError(429, 'OTP_LOCKED', 'Too many wrong tries. Ask for a new code.');
  if (hash(channel, target, code) !== row.code_hash) {
    const attempts = (await query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id=$1 RETURNING attempts', [row.id])).rows[0].attempts;
    if (attempts >= MAX_ATTEMPTS) throw new ApiError(429, 'OTP_LOCKED', 'Too many wrong tries. Ask for a new code.');
    throw Object.assign(new ApiError(400, 'OTP_WRONG', 'That code is not right', [{ field: 'code', code: 'OTP_WRONG', message: 'That code is not right' }]), { attemptsLeft: MAX_ATTEMPTS - attempts });
  }
  await query('UPDATE otp_codes SET consumed_at = now() WHERE id=$1', [row.id]);
}

// Proof (30 min) that a mobile/email was verified; exchanged for an account at /learners/register.
const signSignupToken = (channel, target) => jwt.sign({ purpose: 'signup', channel, target }, SECRET, { expiresIn: '30m' });
function readSignupToken(token) {
  try {
    const p = jwt.verify(token, SECRET);
    if (p.purpose !== 'signup') throw new Error('wrong purpose');
    return { channel: p.channel, target: p.target };
  } catch {
    throw new ApiError(401, 'SIGNUP_TOKEN_INVALID', 'Your verification has expired. Please verify your number again.');
  }
}

module.exports = { deliver, DEV_MODE, sendOtp, checkOtp, maskTarget, signSignupToken, readSignupToken, RESEND_AFTER_SEC };
