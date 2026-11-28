const crypto = require('crypto');
const router = require('express').Router();
const { query, tx } = require('../db');
const { ApiError, asyncHandler } = require('../lib/errors');
const schemas = require('../lib/schemas');
const { requireAuth } = require('../lib/helpers');
const { issueTokens, hashToken } = require('../lib/tokens');
const { USER_SELECT, findUser, fullUserDto } = require('../lib/users');
const otp = require('../lib/otp');
const { CONSENT_DAYS, effectiveStatus, createConsentRequest } = require('../lib/guardian');
const { finishJoin } = require('./v1');

// Release 1 has no public sign-up: a student must join with a code from their college (spec 6.2).
const ALLOW_SELF_SIGNUP = process.env.ALLOW_SELF_SIGNUP === 'true';
const fieldErr = (status, code, message, field) => new ApiError(status, code, message, field ? [{ field, code, message }] : undefined);

// ======================= OTP (sign in / join) =======================
router.post('/otp/send', asyncHandler(async (req, res) => {
  const b = schemas.otpSend.parse(req.body);
  const target = schemas.normalizeTarget(b.channel, b.target);
  res.json(await otp.sendOtp(b.channel, target));
}));

// Correct code: an existing learner is signed in; a new person gets a signupToken for /learners/register.
router.post('/otp/verify', asyncHandler(async (req, res) => {
  const b = schemas.otpVerify.parse(req.body);
  const target = schemas.normalizeTarget(b.channel, b.target);
  await otp.checkOtp(b.channel, target, b.code);

  const row = (await query(`${USER_SELECT} WHERE ${b.channel === 'mobile' ? 'u.mobile' : 'u.email'} = $1`, [target])).rows[0];
  if (!row) return res.json({ status: 'NEW_ACCOUNT', signupToken: otp.signSignupToken(b.channel, target), maskedTarget: otp.maskTarget(b.channel, target) });

  if (row.role !== 'student') throw new ApiError(403, 'USE_PASSWORD', 'This account signs in with an email and password.');
  if (row.status !== 'active') throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account has been deactivated. Contact your administrator.');
  const tokens = await tx(async (db) => {
    await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [row.id]);
    return issueTokens(db, row);
  });
  res.json({ status: 'SIGNED_IN', user: await fullUserDto({ query }, row), ...tokens });
}));

// ======================= Join codes =======================
const JOIN_SELECT = `
  SELECT j.*, to_char(j.valid_until, 'YYYY-MM-DD') AS valid_until_s,
         (j.valid_until IS NOT NULL AND j.valid_until < current_date) AS expired,
         (SELECT count(*)::int FROM memberships m WHERE m.join_code_id = j.id) AS used
  FROM join_codes j`;

async function loadJoinCode(db, code) {
  const jc = (await db.query(`${JOIN_SELECT} WHERE upper(j.code) = $1`, [code])).rows[0];
  if (!jc) throw fieldErr(404, 'JOIN_CODE_NOT_FOUND', 'We could not find this code. Check it with whoever gave it to you.', 'joinCode');
  if (!jc.active || jc.expired) throw fieldErr(410, 'JOIN_CODE_ENDED', 'This join code has ended. Ask for a new one.', 'joinCode');
  if (jc.capacity && jc.used >= jc.capacity) throw fieldErr(409, 'JOIN_PLACES_FULL', 'All the places for this code are taken. Ask whoever gave it to you.', 'joinCode');
  return jc;
}

const joinDto = (jc) => ({
  code: jc.code, label: jc.label, programme: jc.programme, validUntil: jc.valid_until_s,
  requiresRegistration: jc.requires_registration,
  goalPreset: jc.goal_segment ? { segment: jc.goal_segment, goal: jc.goal_name } : null,
});

router.post('/join-codes/check', asyncHandler(async (req, res) => {
  const { code, registrationNumber } = schemas.joinCheck.parse(req.body);
  const jc = await loadJoinCode({ query }, code);
  // Optional: also check the registration number against the programme's list (live feedback while typing)
  if (registrationNumber) await matchRegistration({ query }, jc, registrationNumber);
  res.json({ joinCode: joinDto(jc), ...(registrationNumber && jc.requires_registration ? { registrationMatched: true } : {}) });
}));

// When the code is tied to a master roll list the registration number must be on it.
async function matchRegistration(db, jc, registrationNumber) {
  if (!jc.requires_registration) return null;
  if (!registrationNumber) throw fieldErr(422, 'JOIN_REGISTRATION_REQUIRED', 'Enter your registration number', 'registrationNumber');
  const params = [jc.college_id, registrationNumber];
  let sql = 'SELECT id FROM master_students WHERE college_id = $1 AND roll_number = $2';
  if (jc.branch_id) { params.push(jc.branch_id); sql += ' AND branch_id = $3'; }
  const m = jc.college_id ? (await db.query(sql, params)).rows[0] : null;
  if (!m) throw fieldErr(422, 'JOIN_NOT_ON_LIST', 'We could not match you to this programme’s list. Check that your registration number matches what you gave the programme.', 'registrationNumber');
  const taken = await db.query('SELECT 1 FROM users WHERE master_student_id = $1', [m.id]);
  if (taken.rowCount) throw fieldErr(409, 'REGISTRATION_IN_USE', 'This registration number already has an account.', 'registrationNumber');
  return m.id;
}

async function joinBatch(db, userId, jc, registrationNumber) {
  const masterId = await matchRegistration(db, jc, registrationNumber);
  await db.query('INSERT INTO memberships (user_id, join_code_id, registration_number) VALUES ($1,$2,$3)', [userId, jc.id, registrationNumber || null]);
  if (masterId) await db.query('UPDATE users SET master_student_id = $2, updated_at = now() WHERE id = $1', [userId, masterId]);
  // The student's batch: from the join code, or from the roll list the admin organised into batches.
  if (jc.batch_id) {
    await db.query('UPDATE users SET batch_id = $2 WHERE id = $1', [userId, jc.batch_id]);
    if (masterId) await db.query('UPDATE master_students SET batch_id = $2 WHERE id = $1 AND batch_id IS NULL', [masterId, jc.batch_id]);
  } else if (masterId) {
    await db.query('UPDATE users SET batch_id = (SELECT batch_id FROM master_students WHERE id = $2) WHERE id = $1 AND batch_id IS NULL', [userId, masterId]);
  }
}

// ======================= Learner registration =======================
const ageOn = (dob) => {
  const d = new Date(dob), n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
  return a;
};

router.post('/learners/register', asyncHandler(async (req, res) => {
  const b = schemas.learnerRegister.parse(req.body);
  if (!b.joinCode && !ALLOW_SELF_SIGNUP) throw fieldErr(403, 'SELF_SIGNUP_CLOSED', 'NEBRIQO is open to college students for now. Ask your college for a join code.', 'joinCode');
  const { channel, target } = otp.readSignupToken(b.signupToken);
  const mobile = channel === 'mobile' ? target : null;
  const email = channel === 'email' ? target : b.email || null;

  const age = ageOn(b.dob);
  if (age < 5 || age > 100) throw fieldErr(400, 'DOB_INVALID', 'Check the date of birth', 'dob');
  const minor = age < 18;
  if (minor) {
    if (!b.guardianMobile) throw fieldErr(422, 'GUARDIAN_REQUIRED', 'A parent or guardian’s mobile number is needed for learners under 18', 'guardianMobile');
    if (b.guardianMobile === mobile) throw fieldErr(422, 'GUARDIAN_SAME_NUMBER', 'This is your own number. Enter your parent or guardian’s number.', 'guardianMobile');
  }

  const result = await tx(async (db) => {
    const jc = b.joinCode ? await loadJoinCode(db, b.joinCode) : null;
    const { rows } = await db.query(
      `INSERT INTO users (role, email, mobile, full_name, dob, segment, goal, exam_date, hours_per_week)
       VALUES ('student',$1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [email, mobile, b.fullName, b.dob, b.segment, b.goal, b.examDate || null, b.hoursPerWeek]);
    const id = rows[0].id;
    if (jc) await joinBatch(db, id, jc, b.registrationNumber);
    const learner = await findUser(db, id);
    const consent = minor ? await createConsentRequest(db, learner.id, b.guardianMobile) : null;
    const user = await findUser(db, id);
    return { user: await fullUserDto(db, user), consent, ...(await issueTokens(db, user)) };
  });
  res.status(201).json({
    status: 'CREATED', user: result.user, tokenType: result.tokenType, accessToken: result.accessToken,
    accessTokenExpiresAt: result.accessTokenExpiresAt, refreshToken: result.refreshToken,
    consent: result.consent && { status: 'pending', ...(otp.DEV_MODE ? { devLink: result.consent.link } : {}) },
  });
}));

// An existing learner adds another join code (second membership, joining later from the account page).
router.post('/me/join-code', requireAuth, asyncHandler(async (req, res) => {
  const b = schemas.addJoinCode.parse(req.body);
  const user = await tx(async (db) => {
    const jc = await loadJoinCode(db, b.joinCode);
    await joinBatch(db, req.user.id, jc, b.registrationNumber);
    return fullUserDto(db, await findUser(db, req.user.id));
  });
  res.status(201).json({ user });
}));

// ======================= Learner's view of the guardian request =======================
router.get('/me/consent', requireAuth, asyncHandler(async (req, res) => {
  const user = await findUser({ query }, req.user.id);
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  if (user.consent_status === 'not_required') return res.json({ status: 'not_required' });
  const c = (await query('SELECT * FROM guardian_consents WHERE learner_id = $1 ORDER BY created_at DESC LIMIT 1', [user.id])).rows[0];
  res.json({
    status: c ? effectiveStatus(c) : user.consent_status,
    guardianMobileMasked: c ? otp.maskTarget('mobile', c.guardian_mobile) : null,
    requestedAt: c?.created_at, expiresAt: c?.expires_at, respondedAt: c?.responded_at,
  });
}));

// "Send again" / "Change number" / request expired
router.post('/me/consent/resend', requireAuth, asyncHandler(async (req, res) => {
  const b = schemas.guardianNumber.parse(req.body);
  const out = await tx(async (db) => {
    const user = await findUser(db, req.user.id);
    if (!user || user.consent_status === 'not_required') throw new ApiError(400, 'NO_CONSENT_NEEDED', 'No guardian agreement is needed');
    const to = b.guardianMobile || user.guardian_mobile;
    if (!to) throw fieldErr(422, 'GUARDIAN_REQUIRED', 'Enter your parent or guardian’s number', 'guardianMobile');
    if (to === user.mobile) throw fieldErr(422, 'GUARDIAN_SAME_NUMBER', 'This is your own number. Enter your parent or guardian’s number.', 'guardianMobile');
    return createConsentRequest(db, user.id, to);
  });
  res.json({ status: 'pending', ...(otp.DEV_MODE ? { devLink: out.link } : {}) });
}));

// ======================= Guardian (public, by link token) =======================
// The college is known from the join the learner is waiting to complete, or from the place they already hold.
async function loadConsent(token) {
  const c = (await query(
    `SELECT g.*, u.full_name AS learner_name,
            coalesce((SELECT j.label FROM memberships m JOIN join_codes j ON j.id = m.join_code_id WHERE m.user_id = u.id ORDER BY m.joined_at LIMIT 1),
                     (SELECT j.label FROM join_codes j WHERE regexp_replace(upper(j.code), '[^A-Z0-9]', '', 'g') = regexp_replace(upper(u.pending_join->>'joinCode'), '[^A-Z0-9]', '', 'g'))) AS org
     FROM guardian_consents g JOIN users u ON u.id = g.learner_id WHERE g.token_hash = $1`, [hashToken(token)])).rows[0];
  if (!c) throw new ApiError(404, 'CONSENT_LINK_NOT_FOUND', 'This link is not valid.');
  return c;
}

router.get('/guardian/consent/:token', asyncHandler(async (req, res) => {
  const c = await loadConsent(req.params.token);
  res.json({
    status: effectiveStatus(c),
    learnerName: c.learner_name,
    context: `${c.org ? `${c.org} · ` : ''}NEBRIQO aptitude learning`,
    institution: c.org ? c.org.split(',')[0].trim() : null,
    guardianMobileMasked: otp.maskTarget('mobile', c.guardian_mobile),
    days: CONSENT_DAYS,
  });
}));

// A code to the guardian's phone: to agree, or later to withdraw.
router.post('/guardian/consent/:token/otp', asyncHandler(async (req, res) => {
  const c = await loadConsent(req.params.token);
  if (!['pending', 'granted'].includes(effectiveStatus(c))) throw new ApiError(409, 'CONSENT_NOT_PENDING', 'This request is no longer open.');
  const sent = await otp.sendOtp('mobile', c.guardian_mobile, (code) => `Your NEBRIQO agreement code is ${code}. It is valid for 5 minutes.`);
  res.json({ ...sent, ...(otp.DEV_MODE ? { devTarget: c.guardian_mobile } : {}) });
}));

const tellLearner = async (learnerId, text) => {
  const u = (await query('SELECT mobile, email FROM users WHERE id = $1', [learnerId])).rows[0];
  if (u?.mobile || u?.email) await otp.deliver(u.mobile ? 'mobile' : 'email', u.mobile || u.email, text);
};

router.post('/guardian/consent/:token/respond', asyncHandler(async (req, res) => {
  const b = schemas.guardianRespond.parse(req.body);
  const c = await loadConsent(req.params.token);
  const answered = (st) => new ApiError(409, 'CONSENT_ALREADY_ANSWERED', st === 'granted' ? 'You have already agreed.' : 'You have already answered this request.');
  const st = effectiveStatus(c);
  if (st === 'expired') throw new ApiError(410, 'CONSENT_EXPIRED', 'This link has expired. Ask the learner to send a new request.');
  if (st !== 'pending') throw answered(st);

  if (b.agree) {
    if (!b.confirmAdult) throw fieldErr(422, 'ADULT_CONFIRMATION_REQUIRED', 'Please confirm you are the parent or guardian and 18 or older', 'confirmAdult');
    if (!b.code) throw fieldErr(422, 'CODE_REQUIRED', 'Enter the code we sent you', 'code');
    await otp.checkOtp('mobile', c.guardian_mobile, b.code);
  }
  const status = b.agree ? 'granted' : 'declined';
  await tx(async (db) => {
    const r = await db.query("UPDATE guardian_consents SET status = $2, responded_at = now() WHERE id = $1 AND status = 'pending'", [c.id, status]);
    if (!r.rowCount) throw answered('answered');
    const u = (await db.query('SELECT pending_join, onboarded_at FROM users WHERE id = $1 FOR UPDATE', [c.learner_id])).rows[0];
    // What was waiting is used now, or forgotten.
    await db.query('UPDATE users SET consent_status = $2, pending_join = NULL, updated_at = now() WHERE id = $1', [c.learner_id, status]);
    if (b.agree && u.pending_join && !u.onboarded_at) {
      // The join code may have closed or filled up meanwhile. The agreement still stands; the learner enters a code again.
      await db.query('SAVEPOINT place');
      try { await finishJoin(db, c.learner_id, u.pending_join); }
      catch (e) { await db.query('ROLLBACK TO SAVEPOINT place'); console.warn(`[auth] a place could not be given after agreement: ${e.message}`); }
    }
  });
  await tellLearner(c.learner_id, b.agree ? 'Your parent or guardian has agreed. Sign in to NEBRIQO to continue.' : 'Your parent or guardian did not agree. NEBRIQO cannot keep your learning yet.');
  res.json({ status, learnerName: c.learner_name });
}));

// The guardian changes their mind: the same link, with a fresh code to the same phone.
router.post('/guardian/consent/:token/withdraw', asyncHandler(async (req, res) => {
  const b = schemas.guardianWithdraw.parse(req.body);
  const c = await loadConsent(req.params.token);
  if (effectiveStatus(c) !== 'granted') throw new ApiError(409, 'CONSENT_NOT_GIVEN', 'There is no agreement to withdraw on this link.');
  await otp.checkOtp('mobile', c.guardian_mobile, b.code);
  await tx(async (db) => {
    await db.query("UPDATE guardian_consents SET status = 'withdrawn', responded_at = now() WHERE id = $1", [c.id]);
    await db.query("UPDATE users SET consent_status = 'withdrawn', updated_at = now() WHERE id = $1", [c.learner_id]);
  });
  await tellLearner(c.learner_id, 'Your parent or guardian has withdrawn their agreement. Your NEBRIQO access has paused.');
  res.json({ status: 'withdrawn', learnerName: c.learner_name });
}));

// ======================= Institution enquiries (public) =======================
router.post('/enquiries', asyncHandler(async (req, res) => {
  const b = schemas.enquiry.parse(req.body);
  await query('INSERT INTO enquiries (name, organisation, mobile, learners, message) VALUES ($1,$2,$3,$4,$5)',
    [b.name, b.organisation, b.mobile, b.learners || null, b.message || null]);
  res.status(201).json({ status: 'SENT' });
}));

module.exports = router;
