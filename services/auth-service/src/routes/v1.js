// Internal endpoints behind the nebriqo web app's /v1 API. Only the gateway calls these (shared INTERNAL_KEY);
// the gateway never forwards /internal paths from outside. Errors use the web app's shape: { error, message, details }.
const router = require('express').Router();
const { query, tx } = require('../db');
const { issueTokens } = require('../lib/tokens');
const { checkOtp, maskTarget, DEV_MODE } = require('../lib/otp');
const { CONSENT_DAYS, effectiveStatus, createConsentRequest } = require('../lib/guardian');
const schemas = require('../lib/schemas');
const { ApiError } = require('../lib/errors');

const INTERNAL_KEY = process.env.INTERNAL_KEY || 'dev-internal-key';
router.use('/internal/v1', (req, res, next) => (req.headers['x-internal-key'] === INTERNAL_KEY ? next() : res.status(403).json({ error: 'forbidden', message: 'Internal endpoint' })));

class V1Error extends Error { constructor(status, code, message, details) { super(message); Object.assign(this, { status, code, details }); } }
const field = (name, message) => new V1Error(400, 'validation_failed', message, { fields: { [name]: message } });
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
// The goals offered in "About you" (same list as the web app).
const GOALS = [
  { id: 'reasoning-foundations', name: 'Reasoning foundations', category: 'school', weeks: 16 },
  { id: 'class10-foundations', name: 'Class 10 foundations', category: 'school', weeks: 16 },
  { id: 'cuet-general', name: 'CUET General Test', category: 'school', weeks: 12 },
  { id: 'nda-aptitude', name: 'NDA aptitude', category: 'school', weeks: 12 },
  { id: 'campus-placements', name: 'Campus placements', category: 'college', weeks: 12 },
  { id: 'off-campus-it', name: 'Off-campus IT jobs', category: 'college', weeks: 12 },
  { id: 'higher-studies', name: 'GATE and higher studies aptitude', category: 'college', weeks: 16 },
  { id: 'off-campus-it-grad', name: 'Off-campus IT jobs', category: 'graduate', weeks: 12 },
  { id: 'bank-po-clerk-grad', name: 'Bank PO and Clerk', category: 'graduate', weeks: 16 },
  { id: 'ssc-grad', name: 'SSC CGL and CHSL', category: 'graduate', weeks: 16 },
  { id: 'bank-po-clerk', name: 'Bank PO and Clerk', category: 'competitive', weeks: 16 },
  { id: 'ssc-cgl-chsl', name: 'SSC CGL and CHSL', category: 'competitive', weeks: 16 },
  { id: 'railways', name: 'Railways', category: 'competitive', weeks: 16 },
  { id: 'cat', name: 'CAT', category: 'competitive', weeks: 24 },
];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const CONSENT = { not_required: 'not_needed', granted: 'given', pending: 'pending', declined: 'withdrawn', withdrawn: 'withdrawn' };
// A learner who was never agreed to and is refused stays at the guardian step; one who had started is paused.
const consentState = (u) => (u.consent_status === 'declined' && !u.onboarded_at ? 'pending' : CONSENT[u.consent_status] ?? 'not_needed');
const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
const endOfDayIST = (iso) => (iso ? new Date(`${iso}T23:59:59+05:30`) : null);
const names = (j) => {
  const parts = j.label.split(',');
  const institution = parts[0].trim();
  return { institution, cohort: parts.slice(1).join(',').trim() || j.programme || institution };
};
const ageOn = (dob, now = new Date()) => { const d = new Date(`${dob}T00:00:00Z`); let a = now.getUTCFullYear() - d.getUTCFullYear(); if (now < new Date(Date.UTC(now.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))) a--; return a; };

// ---------------------------------------------------------------- sign in
router.post('/internal/v1/otp/check', h(async (req, res) => {
  const { channel, target, code } = req.body;
  await checkOtp(channel, target, code);
  res.json({ ok: true });
}));

// May this email receive a sign-in code? Yes if it is on a college's email domain, or it already belongs to an account
// or to a student on a college's roll list. STUDENT_EMAIL_MODE=any switches the rule off.
router.post('/internal/v1/email-allowed', h(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase();
  if ((process.env.STUDENT_EMAIL_MODE || 'college') === 'any') return res.json({ allowed: true });
  const domain = email.split('@')[1] || '';
  const hit = await query(
    `SELECT 1 WHERE EXISTS (SELECT 1 FROM colleges WHERE $1 = ANY(email_domains))
        OR EXISTS (SELECT 1 FROM users WHERE email = $2)
        OR EXISTS (SELECT 1 FROM master_students WHERE lower(email) = $2)`, [domain, email]);
  res.json({ allowed: hit.rowCount > 0 });
}));

// Finds the learner for a verified mobile/email, creating the account the first time. Returns tokens.
router.post('/internal/v1/signin', h(async (req, res) => {
  const { channel, target } = req.body;
  const col = channel === 'email' ? 'email' : 'mobile';
  const out = await tx(async (db) => {
    let u = (await db.query(`SELECT id, role, status, onboarded_at FROM users WHERE ${col} = $1`, [target])).rows[0];
    let isNew = false;
    if (!u) {
      u = (await db.query(`INSERT INTO users (role, ${col}) VALUES ('student', $1) RETURNING id, role, status, onboarded_at`, [target])).rows[0];
      isNew = true;
    }
    if (u.role !== 'student') throw new V1Error(403, 'forbidden', 'This is a staff account. Staff sign in with an email and password.');
    if (u.status !== 'active') throw new V1Error(403, 'account_deactivated', 'This account has been deactivated. Contact your institution or NEBRIQO support.');
    await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [u.id]);
    return { isNew, onboarded: !!u.onboarded_at, id: u.id, tokens: await issueTokens(db, u) };
  });
  res.json(out);
}));

// Adds a verified mobile number to a signed-in account.
router.post('/internal/v1/attach-mobile', h(async (req, res) => {
  const { userId, mobile } = req.body;
  const other = (await query('SELECT id FROM users WHERE mobile = $1 AND id <> $2', [mobile, userId])).rows[0];
  if (other) throw new V1Error(409, 'validation_failed', 'That mobile number already belongs to another NEBRIQO account. Sign in with it instead.');
  await query('UPDATE users SET mobile = $2, updated_at = now() WHERE id = $1', [userId, mobile]);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- the person
async function personView(db, id) {
  const u = (await db.query(`SELECT id, role, status, mobile, email, full_name, dob::text AS dob, consent_status, onboarded_at, segment, goal, exam_date::text AS exam_date,
                                    hours_per_week, class_or_year, institution_text, created_at FROM users WHERE id = $1`, [id])).rows[0];
  if (!u) return null;
  const ms = (await db.query(
    `SELECT m.id, m.joined_at, m.notice_seen, j.id AS code_id, j.label, j.programme, j.grace_days, to_char(j.valid_until, 'YYYY-MM-DD') AS valid_until
     FROM memberships m JOIN join_codes j ON j.id = m.join_code_id WHERE m.user_id = $1 ORDER BY m.joined_at`, [id])).rows;
  return {
    id: u.id, role: u.role, status: u.status, createdAt: u.created_at, displayName: u.full_name, mobile: u.mobile, email: u.email, dob: u.dob,
    ageBand: u.dob ? (ageOn(u.dob) < 18 ? 'under18' : 'adult') : null,
    consentState: consentState(u), onboarded: !!u.onboarded_at,
    profile: u.onboarded_at && u.segment ? { category: u.segment, goalId: u.goal, hoursPerWeek: u.hours_per_week ?? 5, targetDate: u.exam_date, classOrYear: u.class_or_year, institutionText: u.institution_text } : null,
    memberships: ms.map((m) => {
      const n = names(m);
      return { id: m.id, orgId: m.code_id, institutionName: n.institution, cohortName: n.cohort, joinedAt: m.joined_at, endsAt: endOfDayIST(m.valid_until), graceDays: m.grace_days, noticeSeen: m.notice_seen };
    }),
    goals: GOALS,
  };
}
router.get('/internal/v1/people/:id', h(async (req, res) => {
  const p = await personView({ query }, req.params.id);
  if (!p) throw new V1Error(404, 'not_found', 'We could not find that account.');
  res.json(p);
}));
router.post('/internal/v1/access/:id/notice-seen', h(async (req, res) => {
  await query('UPDATE memberships SET notice_seen = true WHERE id = $1 AND user_id = $2', [req.body.grantId, req.params.id]);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- join codes
const codeKey = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');

async function loadCode(db, raw) {
  const jc = (await db.query(
    `SELECT j.*, to_char(j.valid_until, 'YYYY-MM-DD') AS valid_until_s, (j.valid_until IS NOT NULL AND j.valid_until < current_date) AS expired,
            (SELECT count(*)::int FROM memberships m WHERE m.join_code_id = j.id) AS used,
            c.name AS college_name, b.name AS branch_name
     FROM join_codes j LEFT JOIN colleges c ON c.id = j.college_id LEFT JOIN branches b ON b.id = j.branch_id
     WHERE regexp_replace(upper(j.code), '[^A-Z0-9]', '', 'g') = $1`, [codeKey(raw)])).rows[0];
  if (!jc) throw new V1Error(404, 'join_code_not_found', 'We could not find that join code. Check the code with your institution. Codes look like NEB-VJA-27B.');
  return jc;
}

async function checkEligible(db, jc, userId, registrationNumber) {
  const reg = String(registrationNumber).trim().toUpperCase();
  const params = [jc.college_id, reg];
  let sql = 'SELECT id FROM master_students WHERE college_id = $1 AND roll_number = $2';
  if (jc.branch_id) { params.push(jc.branch_id); sql += ' AND branch_id = $3'; }
  const m = jc.college_id ? (await db.query(sql, params)).rows[0] : null;
  const prog = jc.programme || names(jc).institution;
  const notEligible = () => new V1Error(403, 'not_eligible', `We could not match you to this programme’s list. ${prog} admits learners on its list. Check that your registration number matches what you gave the programme.`);
  if (!m) throw notEligible();
  const taken = (await db.query('SELECT id FROM users WHERE master_student_id = $1 AND id <> $2', [m.id, userId])).rows[0];
  if (taken) throw notEligible();
  return m.id;
}

async function preview(db, userId, raw, registrationNumber) {
  const jc = await loadCode(db, raw);
  const n = names(jc);
  const endsAt = endOfDayIST(jc.valid_until_s);
  if (!jc.active || jc.expired) {
    throw new V1Error(410, 'join_code_ended', `The code ${jc.code} closed${jc.valid_until_s ? ` on ${fmtDate(endsAt)}` : ''}. Ask your institution for the current code.`, { code: jc.code, endedOn: endsAt ? endsAt.toISOString() : null });
  }
  if (jc.capacity && jc.used >= jc.capacity) {
    throw new V1Error(409, 'seat_pool_full', `All places for this code are in use. Ask ${n.institution} for another code. You can start on the free plan now and add the code later; your progress carries over.`, { institutionName: n.institution });
  }
  const mine = (await db.query('SELECT 1 FROM memberships WHERE user_id = $1 AND join_code_id = $2', [userId, jc.id])).rowCount;
  if (mine) throw new V1Error(409, 'already_joined', `Your account already has a place in ${n.cohort}. Nothing more to do.`, { cohortName: n.cohort });
  if (jc.requires_registration && registrationNumber) await checkEligible(db, jc, userId, registrationNumber);
  const preset = jc.goal_name ? (GOALS.find((g) => g.name === jc.goal_name && g.category === jc.goal_segment) || { id: slug(jc.goal_name), name: jc.goal_name, weeks: 12 }) : null;
  return {
    jc,
    view: {
      code: jc.code, institutionName: n.institution, cohortName: n.cohort, programmeName: jc.programme || null, placeEndsAt: endsAt ? endsAt.toISOString() : null,
      needsRegistrationNumber: !!jc.requires_registration,
      goal: preset ? { id: preset.id, name: preset.name, weeks: preset.weeks, hoursPerWeek: 5 } : null,
    },
  };
}

async function takePlace(db, userId, raw, registrationNumber) {
  const { jc, view } = await preview(db, userId, raw, registrationNumber);
  if (view.needsRegistrationNumber && !registrationNumber) throw field('registrationNumber', 'Enter your registration number as you gave it to the programme.');
  const lock = await db.query('SELECT capacity FROM join_codes WHERE id = $1 FOR UPDATE', [jc.id]); // so a batch is never over-filled
  if (lock.rows[0].capacity) {
    const used = (await db.query('SELECT count(*)::int AS n FROM memberships WHERE join_code_id = $1', [jc.id])).rows[0].n;
    if (used >= lock.rows[0].capacity) throw new V1Error(409, 'seat_pool_full', `All places for this code are in use. Ask ${view.institutionName} for another code. You can start on the free plan now and add the code later; your progress carries over.`, { institutionName: view.institutionName });
  }
  const masterId = view.needsRegistrationNumber ? await checkEligible(db, jc, userId, registrationNumber) : null;
  await db.query('INSERT INTO memberships (user_id, join_code_id, registration_number) VALUES ($1,$2,$3)', [userId, jc.id, registrationNumber ? String(registrationNumber).trim().toUpperCase() : null]);
  if (masterId) await db.query('UPDATE users SET master_student_id = $2, updated_at = now() WHERE id = $1', [userId, masterId]);
  // The student's batch: from the join code, or from the roll list the admin organised into batches.
  if (jc.batch_id) {
    await db.query('UPDATE users SET batch_id = $2 WHERE id = $1', [userId, jc.batch_id]);
    if (masterId) await db.query('UPDATE master_students SET batch_id = $2 WHERE id = $1 AND batch_id IS NULL', [masterId, jc.batch_id]);
  } else if (masterId) {
    await db.query('UPDATE users SET batch_id = (SELECT batch_id FROM master_students WHERE id = $2) WHERE id = $1 AND batch_id IS NULL', [userId, masterId]);
  }
  return { ...view, goalId: view.goal?.id, hoursPerWeek: view.goal?.hoursPerWeek };
}

router.post('/internal/v1/join/preview', h(async (req, res) => {
  const { userId, code, registrationNumber } = req.body;
  res.json((await preview({ query }, userId, code, registrationNumber)).view);
}));

router.post('/internal/v1/join', h(async (req, res) => {
  const { userId, code, registrationNumber } = req.body;
  const me = await personView({ query }, userId);
  if (!me.onboarded) throw new V1Error(409, 'validation_failed', 'Tell us about yourself first, then add your code.');
  const j = await tx((db) => takePlace(db, userId, code, registrationNumber));
  if (j.goalId) {
    await query('UPDATE users SET goal = $2, institution_text = $3, exam_date = NULL, hours_per_week = COALESCE($4, hours_per_week), updated_at = now() WHERE id = $1', [userId, j.goalId, j.institutionName, j.hoursPerWeek]);
  }
  res.json({ institutionName: j.institutionName, cohortName: j.cohortName });
}));

// ---------------------------------------------------------------- About you
const CATEGORIES = ['school', 'college', 'graduate', 'competitive'];
const realDate = (s) => { const d = new Date(`${s}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? d : null; };

const ALLOW_SELF_SIGNUP = process.env.ALLOW_SELF_SIGNUP === 'true';
router.post('/internal/v1/onboarding', h(async (req, res) => {
  const { userId, ...b } = req.body;
  if (!b.joinCode && !ALLOW_SELF_SIGNUP) throw field('joinCode', 'NEBRIQO is open to college students for now. Ask your college for a join code.');
  const out = await tx(async (db) => {
    const cur = (await db.query('SELECT onboarded_at, consent_status FROM users WHERE id = $1 FOR UPDATE', [userId])).rows[0];
    if (cur.onboarded_at) return { next: 'home', joined: null }; // back button or a second tab changes nothing
    const dob = realDate(b.dateOfBirth);
    if (!dob) throw field('dateOfBirth', 'That date does not exist. Check the day and month.');
    if (dob > new Date()) throw field('dateOfBirth', 'Enter your date of birth.');
    const age = ageOn(b.dateOfBirth);
    if (age < 10) throw field('dateOfBirth', 'NEBRIQO is for learners aged 10 and over. Check the year you entered.');
    if (age > 100) throw field('dateOfBirth', 'Check the year you entered.');
    if (!CATEGORIES.includes(b.category)) throw field('category', 'Choose who you are.');
    const pv = b.joinCode ? await preview(db, userId, b.joinCode, b.registrationNumber) : null;
    if (!pv && !GOALS.find((g) => g.id === b.goalId && g.category === b.category)) throw field('goalId', 'Choose a goal.');
    if (b.targetDate) {
      const t = realDate(b.targetDate);
      if (!t) throw field('targetDate', 'That date does not exist. Check the day and month.');
      if (t <= new Date()) throw field('targetDate', 'Choose a date in the future, or leave it empty.');
    }
    const minor = age < 18;
    const consent = minor ? (cur.consent_status === 'granted' ? 'granted' : 'pending') : 'not_required';
    await db.query('UPDATE users SET full_name = $2, dob = $3, consent_status = $4, updated_at = now() WHERE id = $1', [userId, b.name.trim(), b.dateOfBirth, consent]);
    if (minor && consent !== 'granted') {
      // Nothing about learning is kept until a guardian agrees. These answers wait, and no place is taken yet.
      const { name: _n, dateOfBirth: _d, ...waiting } = b;
      await db.query('UPDATE users SET pending_join = $2::jsonb WHERE id = $1', [userId, JSON.stringify(waiting)]);
      return { next: 'guardian', joined: null };
    }
    const j = await finishJoin(db, userId, b);
    return { next: 'home', joined: j ? { institutionName: j.institutionName, cohortName: j.cohortName } : null };
  });
  res.json(out);
}));

/** Takes the place (if there is a join code) and completes "About you". Run inside a transaction. */
async function finishJoin(db, userId, b) {
  const j = b.joinCode ? await takePlace(db, userId, b.joinCode, b.registrationNumber) : null;
  await db.query(
    `UPDATE users SET segment = $2, goal = $3, class_or_year = $4, institution_text = $5, exam_date = $6, hours_per_week = $7, pending_join = NULL, onboarded_at = now(), updated_at = now() WHERE id = $1`,
    [userId, b.category, j?.goalId ?? b.goalId, b.classOrYear ?? null, j ? j.institutionName : b.institutionText ?? null, j ? null : b.targetDate ?? null, j?.hoursPerWeek ?? b.hoursPerWeek ?? 5]);
  return j;
}

// ---------------------------------------------------------------- the learner's guardian request (J4, J5)
async function guardianView(db, userId) {
  const u = (await db.query('SELECT consent_status, onboarded_at, guardian_mobile FROM users WHERE id = $1', [userId])).rows[0];
  if (!u) throw new V1Error(404, 'not_found', 'We could not find that account.');
  const c = (await db.query('SELECT * FROM guardian_consents WHERE learner_id = $1 ORDER BY created_at DESC LIMIT 1', [userId])).rows[0];
  // none: nothing sent yet. A number typed earlier and never answered reads from the latest request.
  const state = u.consent_status === 'not_required' ? 'not_needed' : u.consent_status === 'granted' ? 'granted' : !c ? 'none' : effectiveStatus(c);
  return { state, onboarded: !!u.onboarded_at, days: CONSENT_DAYS, guardianMobileMasked: c ? maskTarget('mobile', c.guardian_mobile) : null,
    requestedAt: c?.created_at ?? null, expiresAt: c?.expires_at ?? null, respondedAt: c?.responded_at ?? null };
}
router.get('/internal/v1/guardian/:userId', h(async (req, res) => res.json(await guardianView({ query }, req.params.userId))));
// Sends the request, again or to another number.
router.post('/internal/v1/guardian/:userId', h(async (req, res) => {
  const parsed = schemas.guardianNumber.safeParse(req.body ?? {});
  if (!parsed.success) throw field('guardianMobile', 'Enter a 10-digit mobile number.');
  const sent = await tx(async (db) => {
    const u = (await db.query('SELECT consent_status, guardian_mobile FROM users WHERE id = $1', [req.params.userId])).rows[0];
    if (!u || u.consent_status === 'not_required') throw new V1Error(409, 'validation_failed', 'No guardian agreement is needed for this account.');
    const to = parsed.data.guardianMobile || u.guardian_mobile;
    if (!to) throw field('guardianMobile', 'Enter your parent’s or guardian’s mobile number.');
    return { to, ...(await createConsentRequest(db, req.params.userId, to)) };
  });
  res.json({ ...(await guardianView({ query }, req.params.userId)), ...(DEV_MODE ? { devTarget: sent.to, devLink: sent.link } : {}) });
}));

// (error handling must come after the routes)
router.use('/internal/v1', (err, _req, res, next) => {
  if (err instanceof V1Error) return res.status(err.status).json({ error: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) });
  if (err instanceof ApiError) {
    if (err.code === 'GUARDIAN_SAME_NUMBER') return res.status(400).json({ error: 'validation_failed', message: err.message, details: { fields: { guardianMobile: err.message } } });
    return res.status(err.status).json({ error: err.code, message: err.message, details: { attemptsLeft: err.attemptsLeft, retryAfterSec: err.retryAfterSec } });
  }
  if (err.code === '22P02') return res.status(400).json({ error: 'validation_failed', message: 'Invalid id' });
  return next(err);
});

module.exports = router;
module.exports.GOALS = GOALS;
module.exports.finishJoin = finishJoin;
