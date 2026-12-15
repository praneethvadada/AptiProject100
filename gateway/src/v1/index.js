// The nebriqo web app's /v1 API, served by the gateway on top of our microservices.
// It keeps the web app's contract (cookies, error shape, field names) and translates each call into calls
// to the auth, content and analyticsprogress services over the private network.
const express = require('express');
const crypto = require('crypto');
const { Readable } = require('stream');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const config = require('../config');

const SECRET = config.jwtSecret;
const INTERNAL_KEY = process.env.INTERNAL_KEY || 'dev-internal-key';
const DEV = process.env.OTP_DEV_MODE !== 'false';
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';
const AT = 'nbq_at', RT = 'nbq_rt';
const FREE_TOPICS_PER_WEEK = 2, ENDING_NOTICE_DAYS = 14, DAY = 86_400_000;
const urlOf = (name) => config.services.find((s) => s.name === name).target;

// ------------------------------------------------------------------ helpers
class V1Error extends Error { constructor(status, code, message, details) { super(message); Object.assign(this, { status, code, details }); } }
const bad = (field, message) => new V1Error(400, 'validation_failed', message, { fields: { [field]: message } });

async function call(service, path, { method = 'GET', body } = {}) {
  const r = await fetch(urlOf(service) + path, {
    method, signal: AbortSignal.timeout(8000),
    headers: { 'x-internal-key': INTERNAL_KEY, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await r.json().catch(() => null);
  return { ok: r.ok, status: r.status, json };
}
// Same call, but a failure is re-thrown in the web app's error shape.
async function must(service, path, opts) {
  const r = await call(service, path, opts);
  if (!r.ok) throw new V1Error(r.status, r.json?.error ?? 'internal_error', r.json?.message ?? 'Something went wrong. Please try again.', r.json?.details);
  return r.json;
}

// A call made for the signed-in student. The services trust these headers only because they are reachable from the gateway alone.
// Their errors look like { error: message, code }; they are turned into the web app's { error: code, message }.
async function asUser(user, service, path, { method = 'GET', body } = {}) {
  const r = await fetch(urlOf(service) + path, {
    method, signal: AbortSignal.timeout(12000),
    headers: { 'x-user-id': user.id, 'x-user-role': user.role, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new V1Error(r.status, String(json?.code ?? 'internal_error').toLowerCase(), json?.error ?? 'Something went wrong. Please try again.');
  return json;
}

const parseCookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim()).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]; }));
function setAuthCookies(res, t) {
  const base = { httpOnly: true, secure: COOKIE_SECURE, sameSite: 'lax', path: '/' };
  res.cookie(AT, t.accessToken, { ...base, maxAge: 15 * 60 * 1000 });
  res.cookie(RT, t.refreshToken, { ...base, maxAge: 7 * DAY });
}
const clearAuthCookies = (res) => { for (const n of [AT, RT]) res.clearCookie(n, { httpOnly: true, secure: COOKIE_SECURE, sameSite: 'lax', path: '/' }); };

function userFromRequest(req) {
  const token = parseCookies(req)[AT] || (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!token) return null;
  try { const c = jwt.verify(token, SECRET); return { id: c.sub, role: c.role }; } catch { return null; }
}
function authed(req, _res, next) {
  const u = userFromRequest(req);
  if (!u) return next(new V1Error(401, 'unauthenticated', 'Please sign in.'));
  req.user = u;
  next();
}

const parse = (schema, data) => {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const fields = {};
  for (const i of r.error.issues) fields[i.path.join('.') || 'body'] ??= i.message;
  throw new V1Error(400, 'validation_failed', r.error.issues[0].message, { fields });
};

// ------------------------------------------------------------------ contract (same rules as the web app's shared package)
const Otp = z.object({ channel: z.enum(['sms', 'whatsapp', 'email']), destination: z.string().min(3).max(120), deviceId: z.string().max(64).optional() });
const Verify = z.object({ challengeId: z.string().min(10), code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.'), deviceLabel: z.string().max(80).optional() });
const CATEGORIES = ['school', 'college', 'graduate', 'competitive'];
const Onboarding = z.object({
  name: z.string().trim().min(2, 'Enter your name as you want it shown.').max(80),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter your date of birth.'),
  category: z.enum(CATEGORIES),
  goalId: z.string().min(1, 'Choose a goal.').optional(), institutionText: z.string().trim().max(120).optional(), classOrYear: z.string().trim().max(40).optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), hoursPerWeek: z.number().int().min(1).max(40).optional(),
  joinCode: z.string().max(20).optional(), registrationNumber: z.string().max(40).optional(),
});
const AddCode = z.object({ code: z.string().min(4).max(20), registrationNumber: z.string().max(40).optional() });
const Bookmark = z.object({ note: z.string().trim().max(500, 'Keep the note under 500 characters.').optional() });
const Progress = z.object({ chunkOrder: z.number().int().min(0), completed: z.boolean().optional() });
const Enquiry = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80), organisation: z.string().trim().min(3, 'Write the full name of your organisation.').max(160),
  mobile: z.string().trim().min(10, 'Enter a 10-digit mobile number.').max(16), learners: z.number().int().min(1).max(1_000_000).optional(),
  message: z.string().trim().max(1000).optional(), website: z.string().max(0).optional(),
});

const normaliseMobile = (s) => { const m = s.replace(/[^\d+]/g, '').match(/^(?:\+?91|0)?([6-9]\d{9})$/); return m ? `+91${m[1]}` : null; };
const normaliseEmail = (s) => { const e = s.trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null; };
const maskMobile = (e) => { const d = e.replace(/^\+91/, ''); return `${d.slice(0, 5)} •• ${d.slice(7)}`; };
const maskEmail = (e) => { const [u = '', d = ''] = e.split('@'); return `${u.slice(0, 2)}••••@${d}`; };

// ------------------------------------------------------------------ access (places from join codes, free plan)
function grantState(endsAt, graceDays, now = Date.now()) {
  if (!endsAt) return { state: 'active', daysLeft: null };
  const toEnd = new Date(endsAt).getTime() - now;
  if (toEnd > ENDING_NOTICE_DAYS * DAY) return { state: 'active', daysLeft: Math.ceil(toEnd / DAY) };
  if (toEnd > 0) return { state: 'ending', daysLeft: Math.ceil(toEnd / DAY) };
  const toGraceEnd = toEnd + graceDays * DAY;
  if (toGraceEnd > 0) return { state: 'grace', daysLeft: Math.ceil(toGraceEnd / DAY) };
  return { state: 'ended', daysLeft: 0 };
}

function grantsOf(p) {
  const seats = p.memberships.map((m) => ({
    id: m.id, sourceType: 'seat', orgName: m.institutionName, cohortName: m.cohortName, startsAt: new Date(m.joinedAt).toISOString(),
    endsAt: m.endsAt ? new Date(m.endsAt).toISOString() : null, graceDays: m.graceDays, ...grantState(m.endsAt, m.graceDays), noticeSeen: m.noticeSeen,
  })).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  const free = p.onboarded ? [{ id: `free-${p.id}`, sourceType: 'free', orgName: null, cohortName: null, startsAt: new Date(p.createdAt).toISOString(), endsAt: null, graceDays: 0, state: 'active', daysLeft: null, noticeSeen: false }] : [];
  return [...seats, ...free];
}
function featuresOf(p) {
  const gs = grantsOf(p);
  const full = gs.some((g) => g.sourceType !== 'free' && g.state !== 'ended');
  const lasting = gs.filter((g) => g.sourceType !== 'free' && g.state === 'active');
  const attention = lasting.length ? null
    : gs.find((g) => g.sourceType !== 'free' && (g.state === 'ending' || g.state === 'grace'))
      ?? gs.find((g) => g.sourceType !== 'free' && g.state === 'ended' && !g.noticeSeen && g.endsAt && Date.now() - new Date(g.endsAt).getTime() < 90 * DAY) ?? null;
  return { plan: full ? 'full' : 'free', topicsPerWeek: full ? null : FREE_TOPICS_PER_WEEK, grants: gs, attention };
}
const publicGrant = ({ noticeSeen, ...g }) => g;

const person = (id) => must('auth', `/internal/v1/people/${id}`);
function requireConsent(p) {
  if (p.consentState === 'pending') throw new V1Error(403, 'guardian_consent_required', 'A parent or guardian needs to agree before we keep your learning.');
  if (p.consentState === 'withdrawn') throw new V1Error(403, 'consent_withdrawn', 'Your guardian has withdrawn their agreement, so your access has paused.');
}

function toMe(p) {
  const gs = grantsOf(p);
  const activeIds = new Set(gs.filter((g) => g.sourceType !== 'free' && g.state !== 'ended').map((g) => g.id));
  const inst = p.memberships.find((m) => activeIds.has(m.id));
  const goal = p.profile ? p.goals.find((g) => g.id === p.profile.goalId) : undefined;
  return {
    id: p.id, displayName: p.displayName, firstName: p.displayName ? p.displayName.split(/\s+/)[0] : null,
    mobileMasked: p.mobile ? maskMobile(p.mobile) : null, emailMasked: p.email ? maskEmail(p.email) : null,
    ageBand: p.ageBand, consentState: p.consentState, onboarded: p.onboarded,
    roles: p.memberships.map((m) => ({ role: 'learner', orgId: m.orgId, orgName: m.institutionName })),
    profile: p.profile ? { category: p.profile.category, goalId: p.profile.goalId, goalName: goal?.name ?? p.profile.goalId, hoursPerWeek: p.profile.hoursPerWeek, targetDate: p.profile.targetDate } : null,
    institution: inst ? { name: inst.institutionName, cohortName: inst.cohortName } : null,
  };
}

// ------------------------------------------------------------------ OTP errors in the web app's words
function otpError(r, channel) {
  const code = r.json?.code || r.json?.error;
  const d = r.json?.details || {};
  switch (code) {
    case 'OTP_RESEND_WAIT': return new V1Error(429, 'otp_resend_too_soon', `You can ask for a new code in ${r.json.retryAfterSec} seconds.`, { retryAfterSeconds: r.json.retryAfterSec });
    case 'OTP_TOO_MANY_SENDS': return new V1Error(429, 'otp_limit_reached', `We have sent several codes to this ${channel === 'email' ? 'email' : 'number'}. For your safety, try again in an hour, or use another way to sign in.`);
    case 'OTP_WRONG': { const left = d.attemptsLeft ?? 0; return new V1Error(400, 'otp_wrong_code', `That code does not match. Check the ${channel === 'email' ? 'email' : 'SMS'} and try again. You have ${left} ${left === 1 ? 'try' : 'tries'} left for this code.`, { triesLeft: left }); }
    case 'OTP_EXPIRED': return new V1Error(400, 'otp_expired', 'That code has expired. Codes work for 5 minutes. Ask for a new one.');
    case 'OTP_LOCKED': return new V1Error(429, 'otp_locked', `For your safety, sign-in by code is paused for a while. You can sign in with ${channel === 'email' ? 'your mobile number' : 'Google or an email code'} now, or ask for a new code in a few minutes.`, { channel });
    default: return new V1Error(r.status || 500, r.json?.error && /^[a-z_]+$/.test(r.json.error) ? r.json.error : 'internal_error', r.json?.message ?? 'Something went wrong. Please try again.');
  }
}

// ------------------------------------------------------------------ router
const router = express.Router();
router.use(express.json({ limit: '1mb' }));
const lastOtp = new Map();       // dev only: so tests and developers can read the code without an SMS provider
const idem = new Map();          // repeat requests with the same Idempotency-Key get the first reply back (24 h)
async function idempotent(req, route, fn) {
  const key = req.headers['idempotency-key'];
  if (!key) return fn();
  const k = `${req.user.id}|${route}|${key}`;
  const hit = idem.get(k);
  if (hit && Date.now() - hit.at < DAY) return hit.value;
  const value = await fn();
  idem.set(k, { at: Date.now(), value });
  return value;
}
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

router.get('/health', (_req, res) => res.json({ status: 'ok' }));
router.get('/auth/config', (_req, res) => res.json({ google: false }));

router.post('/auth/otp', h(async (req, res) => {
  const b = parse(Otp, req.body);
  const channel = b.channel === 'email' ? 'email' : 'mobile';
  const target = channel === 'email' ? normaliseEmail(b.destination) : normaliseMobile(b.destination);
  if (!target) throw bad('destination', channel === 'email' ? 'Enter a valid email address, like name@example.com.' : 'Enter a 10-digit mobile number.');
  if (channel === 'email') {                                   // students sign in with a college email
    const ok = await must('auth', '/internal/v1/email-allowed', { method: 'POST', body: { email: target } });
    if (!ok.allowed) throw bad('destination', 'Please use your college email address. If yours is not accepted, ask your administrator to add your college’s email domain.');
  }
  const r = await call('auth', '/otp/send', { method: 'POST', body: { channel, target } });
  if (!r.ok) throw otpError(r, channel);
  if (DEV && r.json.devOtp) { lastOtp.set(target, r.json.devOtp); console.log(`[v1] sign-in code for ${target}: ${r.json.devOtp}`); }
  res.json({
    challengeId: jwt.sign({ ch: channel, t: target, n: crypto.randomBytes(6).toString('hex') }, `${SECRET}:otp`, { expiresIn: '10m' }),
    masked: channel === 'email' ? maskEmail(target) : maskMobile(target), expiresInSeconds: r.json.expiresInSec, resendAfterSeconds: r.json.resendAfterSec,
    // Development only (OTP_DEV_MODE): there is no SMS provider, so the sign-in screen can show the code itself.
    ...(DEV && r.json.devOtp ? { devCode: r.json.devOtp } : {}),
  });
}));

router.post('/auth/verify', h(async (req, res) => {
  const b = parse(Verify, req.body);
  let ch;
  try { ch = jwt.verify(b.challengeId, `${SECRET}:otp`); } catch { throw new V1Error(400, 'otp_expired', 'That code has expired. Codes work for 5 minutes. Ask for a new one.'); }
  const chk = await call('auth', '/internal/v1/otp/check', { method: 'POST', body: { channel: ch.ch, target: ch.t, code: b.code } });
  if (!chk.ok) throw otpError(chk, ch.ch);

  const signedIn = userFromRequest(req);
  if (signedIn && ch.ch !== 'email') {                       // adding a mobile number to the account while joining
    await must('auth', '/internal/v1/attach-mobile', { method: 'POST', body: { userId: signedIn.id, mobile: ch.t } });
    const p = await person(signedIn.id);
    return res.json({ isNew: false, onboarded: p.onboarded, next: p.onboarded ? 'home' : 'about' });
  }
  const s = await must('auth', '/internal/v1/signin', { method: 'POST', body: { channel: ch.ch, target: ch.t } });
  setAuthCookies(res, s.tokens);
  res.json({ isNew: s.isNew, onboarded: s.onboarded, next: s.onboarded ? 'home' : 'about' });
}));

router.post('/auth/google', (_req, _res, next) => next(new V1Error(400, 'google_not_configured', 'Google sign-in is not set up yet. Use a mobile code or an email code.')));

router.post('/auth/refresh', h(async (req, res) => {
  const rt = parseCookies(req)[RT];
  if (!rt) throw new V1Error(401, 'session_expired', 'Please sign in again.');
  const r = await call('auth', '/refresh', { method: 'POST', body: { refreshToken: rt } });
  if (!r.ok) { clearAuthCookies(res); throw new V1Error(401, 'session_expired', 'Please sign in again.'); }
  setAuthCookies(res, r.json);
  res.json({ ok: true, accessExpiresAt: r.json.accessTokenExpiresAt });
}));

router.post('/auth/signout', h(async (req, res) => {
  const rt = parseCookies(req)[RT];
  if (rt) await call('auth', '/logout', { method: 'POST', body: { refreshToken: rt } }).catch(() => {});
  clearAuthCookies(res);
  res.json({ ok: true });
}));

if (DEV) router.get('/dev/last-otp', (req, res) => {
  const t = normaliseMobile(String(req.query.destination || '')) || normaliseEmail(String(req.query.destination || ''));
  const code = t && lastOtp.get(t);
  return code ? res.json({ code }) : res.status(404).json({ error: 'not_found', message: 'No code has been sent to that destination.' });
});

// ---- under 18: asking a parent or guardian, and the guardian's own page (wireframes J4 to J6) ----
const lastLink = new Map();      // dev only: the link each guardian number was sent, in place of an SMS
const GuardianNumber = z.object({ guardianMobile: z.string().max(20).optional() });
const GuardianAnswer = z.object({ agree: z.boolean(), confirmAdult: z.boolean().optional(), code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.').optional() });
const GuardianCode = z.object({ code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.') });
router.get('/guardian/request', authed, h(async (req, res) => res.json(await must('auth', `/internal/v1/guardian/${req.user.id}`))));
router.post('/guardian/request', authed, h(async (req, res) => {
  const r = await call('auth', `/internal/v1/guardian/${req.user.id}`, { method: 'POST', body: parse(GuardianNumber, req.body) });
  if (!r.ok) throw new V1Error(r.status, String(r.json?.error ?? 'internal_error').toLowerCase(), r.json?.message ?? 'Something went wrong. Please try again.', r.json?.details);
  const { devTarget, devLink, ...sent } = r.json;       // the link is the guardian's: it never goes to the learner's screen
  if (DEV && devLink) { lastLink.set(devTarget, devLink); console.log(`[v1] guardian link for ${devTarget}: ${devLink}`); }
  res.json(sent);
}));
if (DEV) router.get('/dev/last-guardian-link', (req, res) => {
  const link = lastLink.get(normaliseMobile(String(req.query.destination || '')));
  return link ? res.json({ link }) : res.status(404).json({ error: 'not_found', message: 'No request has been sent to that number.' });
});
// No sign-in here: the link names the request, and a code to the guardian's own phone is what counts.
async function consentCall(req, rest = '', options) {
  const r = await call('auth', `/guardian/consent/${encodeURIComponent(req.params.token)}${rest}`, options);
  if (r.ok) return r.json;
  const { code = 'internal_error', error: message, attemptsLeft, retryAfterSec } = r.json ?? {};
  if (code === 'OTP_WRONG') throw new V1Error(400, 'otp_wrong_code', `That code does not match. You have ${attemptsLeft ?? 0} ${attemptsLeft === 1 ? 'try' : 'tries'} left for this code.`);
  if (code === 'OTP_EXPIRED') throw new V1Error(400, 'otp_expired', 'That code has expired. Codes work for 5 minutes. Ask for a new one.');
  if (code === 'OTP_LOCKED') throw new V1Error(429, 'otp_locked', 'Too many wrong tries. Ask for a new code.');
  if (code === 'OTP_RESEND_WAIT') throw new V1Error(429, 'otp_resend_too_soon', `You can ask for a new code in ${retryAfterSec} seconds.`, { retryAfterSeconds: retryAfterSec });
  if (code === 'OTP_TOO_MANY_SENDS') throw new V1Error(429, 'otp_limit_reached', 'Several codes have been sent to this number. Try again in an hour.');
  throw new V1Error(r.status, String(code).toLowerCase(), message ?? 'Something went wrong. Please try again.');
}
router.get('/guardian/consent/:token', h(async (req, res) => { res.set('Cache-Control', 'no-store'); res.json(await consentCall(req)); }));
router.post('/guardian/consent/:token/code', h(async (req, res) => {
  const sent = await consentCall(req, '/otp', { method: 'POST', body: {} });
  if (DEV && sent.devOtp) { lastOtp.set(sent.devTarget, sent.devOtp); console.log(`[v1] agreement code for ${sent.devTarget}: ${sent.devOtp}`); }
  res.json({ maskedTarget: sent.maskedTarget, resendAfterSeconds: sent.resendAfterSec });
}));
router.post('/guardian/consent/:token/respond', h(async (req, res) => res.json(await consentCall(req, '/respond', { method: 'POST', body: parse(GuardianAnswer, req.body) }))));
router.post('/guardian/consent/:token/withdraw', h(async (req, res) => res.json(await consentCall(req, '/withdraw', { method: 'POST', body: parse(GuardianCode, req.body) }))));

// ---- the signed-in person ----
router.get('/me', authed, h(async (req, res) => res.json(toMe(await person(req.user.id)))));

router.post('/join/preview', authed, h(async (req, res) => {
  const b = parse(AddCode, req.body);
  res.json(await must('auth', '/internal/v1/join/preview', { method: 'POST', body: { userId: req.user.id, code: b.code, registrationNumber: b.registrationNumber } }));
}));

router.post('/onboarding', authed, h(async (req, res) => {
  const b = parse(Onboarding, req.body);
  res.json(await idempotent(req, 'onboarding', () => must('auth', '/internal/v1/onboarding', { method: 'POST', body: { userId: req.user.id, ...b } })));
}));

router.post('/join', authed, h(async (req, res) => {
  const b = parse(AddCode, req.body);
  res.json(await idempotent(req, 'join', () => must('auth', '/internal/v1/join', { method: 'POST', body: { userId: req.user.id, code: b.code, registrationNumber: b.registrationNumber } })));
}));

router.get('/access/summary', authed, h(async (req, res) => {
  const p = await person(req.user.id);
  const f = featuresOf(p);
  const st = await must('analyticsprogress', `/internal/v1/state/${req.user.id}`);
  res.json({ plan: f.plan, topicsPerWeek: f.topicsPerWeek, topicsStartedThisWeek: st.startedThisWeek, weekResetsOn: st.weekResetsOn, grants: f.grants.map(publicGrant), attention: f.attention ? publicGrant(f.attention) : null });
}));

router.post('/access/grants/:id/notice-seen', authed, h(async (req, res) => {
  await must('auth', `/internal/v1/access/${req.user.id}/notice-seen`, { method: 'POST', body: { grantId: req.params.id } });
  res.json({ ok: true });
}));

// ---- lessons ----
const topicList = () => must('content', '/internal/v1/topics');
const lessonOf = (id) => must('content', `/internal/v1/topics/${encodeURIComponent(id)}`);

// Locks (R-05): which topics wait for their prerequisites, and which a trainer opened early. The list and roadmap always say so; lessons are
// only refused when V1_ENFORCE_LOCKS=true. Practice itself (below) always refuses a locked topic.
const ENFORCE_LOCKS = process.env.V1_ENFORCE_LOCKS === 'true';
const locksOf = (userId) => must('analyticsprogress', `/internal/v1/locks/${userId}`).catch((e) => { console.warn(`[v1] locks unavailable: ${e.message}`); return { topics: {} }; });

router.get('/content/topics', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [topics, st, locks] = await Promise.all([topicList(), must('analyticsprogress', `/internal/v1/state/${req.user.id}`), locksOf(req.user.id)]);
  const mine = new Map(st.progress.map((p) => [p.topicId, p]));
  const started = new Set(st.started);
  res.json(topics.map((t) => {
    const p = mine.get(t.id);
    const lk = locks.topics[t.id];
    return { id: t.id, name: t.name, track: t.track, week: t.week, lessonStatus: t.lessonStatus, startedByMe: started.has(t.id),
      locked: !!lk?.locked, lock: lk ? { needs: lk.needs.map((n) => ({ id: n.slug, name: n.name, status: n.status })), openedEarly: lk.openedEarly ? { reason: lk.openedEarly.reason } : null } : null,
      chunksRead: p ? (p.completed ? t.chunksTotal : Math.min(t.chunksTotal, p.lastChunkOrder + 1)) : 0, chunksTotal: t.chunksTotal };
  }));
}));

// The roadmap (LP-10): every topic with its track, week, what it needs and opens, the student's level in it, and why it is locked.
// Level = mastery from practice (analytics); a topic whose lesson was opened counts as Learning.
router.get('/roadmap', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [rm, locks, st, counts] = await Promise.all([must('content', '/internal/v1/roadmap'), locksOf(req.user.id), must('analyticsprogress', `/internal/v1/state/${req.user.id}`), questionCounts()]);
  const started = new Set(st.started);
  const trackName = new Map(rm.tracks.map((t) => [t.code, t.name]));
  const opens = new Map();
  for (const t of rm.topics) for (const p of t.prerequisites) opens.set(p, [...(opens.get(p) ?? []), t.slug]);
  const topics = rm.topics.map((t) => {
    let status = locks.statuses?.[t.slug] ?? 'not_started';
    const reading = status === 'not_started' && started.has(t.slug);   // opened its lesson here: Learning, and a started topic is never locked
    if (reading) status = 'learning';
    const lk = locks.topics?.[t.slug];
    const locked = !!lk?.locked && !reading;
    return {
      id: t.slug, code: t.code, name: t.name, track: trackName.get(t.trackCode) ?? t.trackCode, trackCode: t.trackCode, week: t.week, position: t.position,
      targetSeconds: t.drill ? null : t.targetSeconds, fluencyTarget: t.fluencyTarget ?? null, lessonStatus: t.status === 'ready' ? 'published' : 'in_preparation', status,
      locked, lock: lk && (locked || lk.openedEarly) ? { needs: lk.needs.map((n) => ({ id: n.slug, code: n.code, name: n.name, status: n.status })), openedEarly: lk.openedEarly ? { reason: lk.openedEarly.reason } : null } : null,
      prerequisites: t.prerequisites, opens: opens.get(t.slug) ?? [], questionCount: counts.get(t.slug)?.questionCount ?? 0,
    };
  });
  const count = (f) => topics.filter(f).length;
  res.json({
    requiredLevel: locks.requiredLevel ?? 'practised',
    tracks: rm.tracks.map((t) => ({ code: t.code, name: t.name, total: count((x) => x.trackCode === t.code), practised: count((x) => x.trackCode === t.code && ['practised', 'mastered', 'retained'].includes(x.status)) })),
    phases: rm.phases,
    summary: { total: topics.length, notStarted: count((x) => x.status === 'not_started' && !x.locked), locked: count((x) => x.locked), learning: count((x) => x.status === 'learning'),
      practised: count((x) => x.status === 'practised'), mastered: count((x) => x.status === 'mastered'), retained: count((x) => x.status === 'retained') },
    topics,
  });
}));

// ---- practice (R-11, PC-01..05) ----
const questionCounts = () => must('quizpractice', '/internal/practice/summary').then((r) => new Map(r.topics.map((t) => [t.topicSlug, t])))
  .catch((e) => { console.warn(`[v1] practice counts unavailable: ${e.message}`); return new Map(); });
const topicOf = async (id) => {
  const r = await call('content', `/internal/topics/${encodeURIComponent(id)}`);
  if (r.status === 404) throw new V1Error(404, 'topic_not_found', 'We could not find that topic. It may have moved.');
  if (!r.ok) throw new V1Error(503, 'internal_error', 'Topics are not available just now. Please try again shortly.');
  return r.json.topic;
};
// kind: one topic (the default), today's mixed review, the mistakes that are due, or the contrast set of a remedial lesson.
// A short topic session (count) is the lesson's quick check (LN-07).
const Start = z.preprocess((v) => (v && typeof v === 'object' && !v.kind ? { ...v, kind: 'topic' } : v), z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('topic'), topicId: z.string().min(1).max(80), level: z.number().int().min(1).max(3).nullable().optional(), count: z.number().int().min(1).max(10).optional() }),
  z.object({ kind: z.literal('review') }),
  z.object({ kind: z.literal('mistakes') }),
  z.object({ kind: z.literal('warmup') }),
  z.object({ kind: z.literal('contrast'), remedialId: z.string().uuid() }),
]));
const SESSION_NAMES = { review: 'Mixed review', mistakes: 'My mistakes', contrast: 'Contrast set', warmup: 'Warm-up' };
const mixed = (kind) => ({ id: 'mixed', code: null, name: SESSION_NAMES[kind] ?? 'Practice' });
// Topic id -> { id, code, name }, for lists that span several topics.
async function topicNames() {
  const rm = await must('content', '/internal/v1/roadmap');
  const map = new Map(rm.topics.map((t) => [t.slug, { id: t.slug, code: t.code, name: t.name }]));
  return (slug) => map.get(slug) ?? { id: slug, code: null, name: slug };
}
const Answer = z.object({ questionId: z.string().uuid(), optionKey: z.enum(['A', 'B', 'C', 'D', 'E']), sure: z.boolean(), seconds: z.number().int().min(0).max(3600), answeredAt: z.string().datetime().optional() });
const sessionId = (req) => encodeURIComponent(req.params.sid);

// What a student sees before practising a topic: where they are, what Practised needs, their pace and how many questions there are.
router.get('/practice/topics/:id', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const t = await topicOf(req.params.id);
  const [p, counts] = await Promise.all([asUser(req.user, 'analyticsprogress', `/progress/topics/${encodeURIComponent(t.slug)}`), questionCounts()]);
  const c = counts.get(t.slug);
  res.json({
    id: t.slug, code: t.code ?? null, name: t.name, track: t.subject, week: t.week, lessonStatus: t.status === 'ready' ? 'published' : 'in_preparation',
    targetSeconds: t.drill ? null : t.targetSeconds, status: p.status, locked: p.locked,
    lock: p.lock ? { needs: p.lock.needs.map((n) => ({ id: n.slug, code: n.code, name: n.name, status: n.status })), openedEarly: p.lock.openedEarly ? { reason: p.lock.openedEarly.reason } : null } : null,
    requirement: p.requirement, masteredRequirement: p.masteredRequirement, answered: p.answered, recentAccuracyPercent: p.recentAccuracyPercent, recentWindow: p.recentWindow,
    pace: { stage: p.pace.stage, label: p.pace.label, limitSeconds: p.pace.stage === 'learning' ? null : p.pace.limitSeconds, toNext: p.pace.toNext },
    questions: { total: c?.questionCount ?? 0, easy: c?.easy ?? 0, medium: c?.medium ?? 0, hard: c?.hard ?? 0 },
  });
}));

router.post('/practice/sessions', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const b = parse(Start, req.body);
  const body = b.kind === 'topic' ? { kind: 'topic', topicSlug: b.topicId, level: b.level ?? null, ...(b.count ? { count: b.count } : {}) } : b;
  res.status(201).json(await asUser(req.user, 'quizpractice', '/practice/sessions', { method: 'POST', body }));
}));

// A session with its topic (or topics) named.
async function sessionNamed(s) {
  if (s.session.kind !== 'topic') {
    const name = await topicNames();
    return { ...s, topic: mixed(s.session.kind), questions: s.questions.map((q) => ({ ...q, topic: name(q.topicSlug) })) };
  }
  const t = await topicOf(s.session.topicSlug);
  return { ...s, topic: { id: t.slug, code: t.code ?? null, name: t.name } };
}
// `pack` adds the answer key, so the phone can show feedback while offline (R-16).
for (const [path, upstream] of [['/practice/sessions/:sid', ''], ['/practice/sessions/:sid/pack', '/pack']]) {
  router.get(path, authed, h(async (req, res) => {
    requireConsent(await person(req.user.id));
    res.json(await sessionNamed(await asUser(req.user, 'quizpractice', `/practice/sessions/${sessionId(req)}${upstream}`)));
  }));
}

router.post('/practice/sessions/:sid/answers', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const b = parse(Answer, req.body);
  res.json(await asUser(req.user, 'quizpractice', `/practice/sessions/${sessionId(req)}/answer`, { method: 'POST', body: b }));
}));

// Results with the topics named. If the names cannot be fetched the results are still given.
async function resultView(r) {
  const name = await topicNames().catch(() => (slug) => ({ id: slug, code: null, name: slug }));
  const topics = (r.topics ?? []).map((x) => ({ ...x, topic: name(x.slug) }));
  return { ...r, topics, topic: r.topicSlug === 'mixed' ? mixed(r.kind) : name(r.topicSlug) };
}

router.post('/practice/sessions/:sid/finish', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  res.json(await resultView(await asUser(req.user, 'quizpractice', `/practice/sessions/${sessionId(req)}/complete`, { method: 'POST', body: {} })));
}));

router.get('/practice/sessions/:sid/results', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  res.json(await resultView(await asUser(req.user, 'quizpractice', `/practice/sessions/${sessionId(req)}/results`)));
}));

// ---- review (R-12, R-13; LP-08/09, PC-06, MC-04) ----
// Everything waiting for the student: topics due for spaced review, mistakes due, and remedial lessons.
router.get('/review', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [reviews, summary, counts, name] = await Promise.all([
    must('analyticsprogress', `/internal/v1/reviews/${req.user.id}`), asUser(req.user, 'quizpractice', '/practice/review-summary'), questionCounts(), topicNames()]);
  const view = (x) => ({ topic: name(x.topicSlug), status: x.status, dueOn: x.dueOn, lastPassed: x.lastPassed, reviewsDone: x.reviewsDone, hasQuestions: (counts.get(x.topicSlug)?.questionCount ?? 0) > 0 });
  res.json({
    today: reviews.today, due: reviews.due.map(view), upcoming: reviews.upcoming.slice(0, 10).map(view),
    mixTopics: reviews.mix.filter((slug) => counts.get(slug)?.questionCount).length,
    mistakes: summary.mistakes, remedials: summary.remedials.map(({ topicSlug, ...r }) => ({ ...r, topic: name(topicSlug) })),
  });
}));

router.get('/practice/mistakes', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [r, name] = await Promise.all([asUser(req.user, 'quizpractice', '/practice/mistakes'), topicNames()]);
  res.json({ steps: r.steps, mistakes: r.mistakes.map(({ topicSlug, ...m }) => ({ ...m, topic: name(topicSlug) })) });
}));

router.get('/practice/remedials/:id', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [r, name] = await Promise.all([asUser(req.user, 'quizpractice', `/practice/remedials/${encodeURIComponent(req.params.id)}`), topicNames()]);
  const { topicSlug, ...rest } = r;
  res.json({ ...rest, topic: name(topicSlug) });
}));

// ---- tests made by staff, taken by students (R-18; AS-04, AS-05) ----
const ExamSave = z.object({
  deviceId: z.string().min(8).max(64), attemptId: z.string().uuid().optional(), stage: z.number().int().min(1).max(10),
  changes: z.array(z.object({ questionId: z.string().uuid(), optionKey: z.enum(['A', 'B', 'C', 'D', 'E']).nullable(), flagged: z.boolean(), seconds: z.number().int().min(0).max(36_000), at: z.number().int().positive() })).max(200),
  events: z.array(z.object({ id: z.string().uuid(), kind: z.enum(['left', 'fullscreen_exit']), at: z.number().int().positive(), seconds: z.number().int().min(0).max(36_000) })).max(100).optional(),
});
const exam = (method, path, schema, to) => router[method](path, authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const body = schema ? parse(schema(), req.body) : undefined;
  res.json(await asUser(req.user, 'assessment', to(req), { method: method.toUpperCase(), body }));
}));
const testPath = (rest = '') => (req) => `/my/tests/${encodeURIComponent(req.params.id)}${rest}`;
exam('get', '/tests', null, () => '/my/tests');
exam('get', '/tests/:id', null, testPath());
exam('post', '/tests/:id/start', () => Device.extend({ newAttempt: z.boolean().optional() }), testPath('/start'));
exam('get', '/tests/:id/attempt', null, (req) => `${testPath('/attempt')(req)}${req.query.deviceId ? `?deviceId=${encodeURIComponent(String(req.query.deviceId))}` : ''}`);
exam('post', '/tests/:id/take', () => Device, testPath('/take'));
exam('put', '/tests/:id/answers', () => ExamSave, testPath('/answers'));
exam('post', '/tests/:id/parts/:stage/submit', () => Device, (req) => testPath(`/parts/${Number(req.params.stage)}/submit`)(req));
// Results and solutions (R-19), with the topics named. ?attempt=n picks an earlier attempt.
const attemptQuery = (req) => (req.query.attempt === undefined ? '' : `?attempt=${Number(req.query.attempt) || 0}`);
router.get('/tests/:id/result', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [r, name] = await Promise.all([asUser(req.user, 'assessment', `${testPath('/result')(req)}${attemptQuery(req)}`), topicNames()]);
  res.json({ ...r, topics: r.topics.map(({ slug, ...t }) => ({ topic: name(slug), ...t })), workOn: r.workOn.map(({ slug, why }) => ({ topic: name(slug), why })) });
}));
router.get('/tests/:id/solutions', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [r, name] = await Promise.all([asUser(req.user, 'assessment', `${testPath('/solutions')(req)}${attemptQuery(req)}`), topicNames()]);
  res.json({ ...r, sections: r.sections.map((s) => ({ ...s, questions: s.questions.map(({ topicSlug, ...q }) => ({ ...q, topic: name(topicSlug) })) })) });
}));

// ---- live classroom (R-22; LC-01, LC-02): join with the code, read the class, vote, and hear of changes ----
const LiveJoin = z.object({ code: z.string().min(1).max(20) });
const LiveVote = z.object({ no: z.number().int().min(1).max(100), optionKey: z.enum(['A', 'B', 'C', 'D', 'E']) });
const livePath = (req, rest = '') => `/my/sessions/${encodeURIComponent(req.params.id)}${rest}`;
// The batch a live class would be for. Joining goes by the batch, however the student came to be in it.
router.get('/live', authed, h(async (req, res) => {
  const scope = await call('auth', `/internal/scope/${req.user.id}`);
  const id = req.user.role === 'student' ? scope.json?.batchIds?.[0] : null;
  const found = id ? await call('auth', `/internal/batches/${id}`) : null;
  if (!scope.ok || (found && !found.ok)) throw new V1Error(503, 'internal_error', 'Your batch cannot be read just now. Please try again.');
  const b = found?.json.batch;
  res.json({ batch: b ? { name: b.name, collegeName: b.collegeName } : null });
}));
router.post('/live/join', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  res.json(await asUser(req.user, 'live-classroom', '/my/join', { method: 'POST', body: parse(LiveJoin, req.body) }));
}));
router.get('/live/:id', authed, h(async (req, res) => res.json(await asUser(req.user, 'live-classroom', livePath(req)))));
router.put('/live/:id/vote', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  res.json(await asUser(req.user, 'live-classroom', livePath(req, '/vote'), { method: 'PUT', body: parse(LiveVote, req.body) }));
}));
// Server-sent events: passed through as they come, and let go of when the phone goes.
router.get('/live/:id/events', authed, h(async (req, res) => {
  const stop = new AbortController();
  res.on('close', () => stop.abort());
  const r = await fetch(urlOf('live-classroom') + livePath(req, '/events'), { headers: { 'x-user-id': req.user.id, 'x-user-role': req.user.role }, signal: stop.signal });
  if (!r.ok) { const j = await r.json().catch(() => null); throw new V1Error(r.status, String(j?.code ?? 'internal_error').toLowerCase(), j?.error ?? 'Something went wrong. Please try again.'); }
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
  const body = Readable.fromWeb(r.body);
  body.on('error', () => res.end());       // the service ended it, or the phone left
  body.pipe(res);
}));

// ---- baseline test (R-06; BT-01, BT-02, BT-04) ----
// One test per student. The assessment service keeps the clock and the answers; the app sends them as they are given.
const Device = z.object({ deviceId: z.string().min(8).max(64) });
const Save = Device.extend({
  stage: z.number().int().min(1).max(2),
  changes: z.array(z.object({ questionId: z.string().uuid(), optionKey: z.enum(['A', 'B', 'C', 'D', 'E']).nullable(), flagged: z.boolean(), seconds: z.number().int().min(0).max(7200), at: z.number().int().positive() })).max(120),
});
const baseline = (method, path, schema, to = () => path) => router[method](path, authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const body = schema ? parse(schema, req.body) : undefined;
  res.json(await asUser(req.user, 'assessment', to(req), { method: method.toUpperCase(), body }));
}));
baseline('get', '/baseline');
baseline('post', '/baseline/start', Device);
baseline('get', '/baseline/attempt', null, (req) => `/baseline/attempt${req.query.deviceId ? `?deviceId=${encodeURIComponent(String(req.query.deviceId))}` : ''}`);
baseline('post', '/baseline/take', Device);
baseline('put', '/baseline/answers', Save);
baseline('post', '/baseline/parts/:stage/start', Device, (req) => `/baseline/parts/${Number(req.params.stage)}/start`);
baseline('post', '/baseline/parts/:stage/submit', Device, (req) => `/baseline/parts/${Number(req.params.stage)}/submit`);
baseline('get', '/baseline/result');

// ---- placement and study plan (R-07; BT-03, LP-04/05, FD-04) ----
const named = (name) => ({ slug, ...rest }) => ({ ...name(slug), ...rest });
async function planView(view) {
  if (!view.built) return view;
  const name = await topicNames();
  return { ...view, weeks: view.weeks.map((w) => ({ ...w, topics: w.topics.map(named(name)) })), testedOut: view.testedOut.map(named(name)) };
}
router.get('/placement', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [r, name] = await Promise.all([asUser(req.user, 'analyticsprogress', '/placement'), topicNames()]);
  res.json({ ...r, clusters: r.clusters.map((k) => ({ ...k, topics: k.topics.map((slug) => name(slug)) })) });
}));
router.get('/plan', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  res.json(await planView(await asUser(req.user, 'analyticsprogress', '/plan')));
}));
router.post('/plan', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const b = parse(z.object({ skipFoundations: z.boolean().default(false) }), req.body ?? {});
  res.json(await planView(await asUser(req.user, 'analyticsprogress', '/plan', { method: 'POST', body: b })));
}));

// ---- the daily plan (R-08; LP-06, FD-02) ----
router.get('/today', authed, h(async (req, res) => {
  const p = await person(req.user.id);
  requireConsent(p);
  const limit = featuresOf(p).topicsPerWeek;   // the free plan's limit on starting lessons
  const [day, name] = await Promise.all([asUser(req.user, 'analyticsprogress', `/today${limit === null ? '' : `?topicsPerWeek=${limit}`}`), topicNames()]);
  const topic = day.topic ? (({ slug, ...rest }) => ({ ...name(slug), ...rest }))(day.topic) : null;
  res.json({ ...day, topic, warmup: { focus: day.warmup.focus.map((slug) => name(slug)) } });
}));

// ---- speed drills and the speed report (R-14; SP-05/06) ----
const Drill = z.object({ kind: z.enum(['sprint', 'calculation', 'shortcut', 'recognition']), skill: z.string().max(40).nullable().optional() });
const DrillAnswers = z.object({ answers: z.array(z.object({ n: z.number().int().min(1), value: z.number().int().nullable().optional(), topic: z.string().max(80).optional(), step: z.string().max(200).optional(), ms: z.number().int().min(0).max(3_600_000) })).max(200) });
const drill = (method, path, schema, to) => router[method](path, authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const body = schema ? parse(schema, req.body) : undefined;
  res.status(method === 'post' && path === '/drills' ? 201 : 200).json(await asUser(req.user, 'quizpractice', to(req), { method: method.toUpperCase(), body }));
}));
drill('get', '/drills', null, () => '/drills');
drill('post', '/drills', Drill, () => '/drills');
drill('get', '/drills/:id', null, (req) => `/drills/${encodeURIComponent(req.params.id)}`);
drill('post', '/drills/:id/finish', DrillAnswers, (req) => `/drills/${encodeURIComponent(req.params.id)}/finish`);
router.get('/speed', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [r, name] = await Promise.all([asUser(req.user, 'analyticsprogress', '/speed'), topicNames()]);
  res.json({ ...r, topics: r.topics.map(({ slug, ...t }) => ({ topic: name(slug), ...t })) });
}));

// ---- the progress page (R-15; RP-01) and reporting a problem with a question (RA-04) ----
router.get('/dashboard', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [d, summary, name] = await Promise.all([asUser(req.user, 'analyticsprogress', '/dashboard'),
    asUser(req.user, 'quizpractice', '/practice/review-summary').catch((e) => { console.warn(`[v1] mistake book unavailable: ${e.message}`); return null; }), topicNames()]);
  res.json({
    ...d, speed: d.speed.map(({ slug, ...t }) => ({ topic: name(slug), ...t })),
    mistakes: { ...d.mistakes, common: d.mistakes.common.map(({ slug, ...m }) => ({ ...m, topic: name(slug) })), book: summary?.mistakes.open ?? null, lessons: summary?.remedials.length ?? null },
  });
}));
const Report = z.object({ reason: z.enum(['wrong_answer', 'unclear', 'missing_figure', 'other']), note: z.string().trim().max(500, 'Keep the note under 500 characters.').nullable().optional() });
router.post('/practice/sessions/:sid/questions/:qid/report', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const b = parse(Report, req.body);
  res.status(201).json(await asUser(req.user, 'quizpractice', `/practice/sessions/${sessionId(req)}/questions/${encodeURIComponent(req.params.qid)}/report`, { method: 'POST', body: b }));
}));

// The lesson, once this student may read it.
async function lessonFor(req) {
  const p = await person(req.user.id);
  requireConsent(p);
  const lesson = await lessonOf(req.params.id);
  if (ENFORCE_LOCKS) {
    const lk = (await locksOf(req.user.id)).topics[req.params.id];
    if (lk?.locked) throw new V1Error(423, 'topic_locked', `${lesson.topicName} opens after you practise ${lk.needs.map((n) => n.name).join(' and ')}.`);
  }
  const st = await must('analyticsprogress', `/internal/v1/state/${req.user.id}/${encodeURIComponent(req.params.id)}`);
  const f = featuresOf(p);
  if (lesson.status === 'published' && !st.started && f.topicsPerWeek !== null) {
    await must('analyticsprogress', `/internal/v1/limit/${req.user.id}/${encodeURIComponent(req.params.id)}?limit=${f.topicsPerWeek}&topicName=${encodeURIComponent(lesson.topicName)}`);
  }
  return { ...lesson, progress: st.progress, notifyRequested: st.watching, bookmarks: st.bookmarks };
}

// Light mode (R-16): pictures are left out of the lesson and fetched one at a time, only when asked for.
const kilobytes = (dataUrl) => Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
const withoutPictures = (lesson) => ({ ...lesson, chunks: lesson.chunks.map((c) => (c.diagram ? { ...c, diagram: { src: '', alt: c.diagram.alt, later: true, kb: kilobytes(c.diagram.src) } } : c)) });
router.get('/content/topics/:id/lesson', authed, h(async (req, res) => {
  const lesson = await lessonFor(req);
  res.json(req.query.light === '1' ? withoutPictures(lesson) : lesson);
}));
router.get('/content/topics/:id/parts/:order/diagram', authed, h(async (req, res) => {
  const part = (await lessonFor(req)).chunks.find((c) => c.order === Number(req.params.order));
  if (!part?.diagram) throw new V1Error(404, 'not_found', 'That picture could not be found.');
  res.json(part.diagram);
}));

router.get('/content/bookmarks', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const marks = await must('analyticsprogress', `/internal/v1/bookmarks/${req.user.id}`);
  const lessons = new Map(await Promise.all([...new Set(marks.map((m) => m.topicId))].map(async (id) => [id, await lessonOf(id).catch(() => null)])));
  res.json(marks.flatMap((m) => {
    const l = lessons.get(m.topicId);
    const part = l?.chunks.find((c) => c.order === m.partOrder);
    return l && part ? [{ topicId: l.topicId, topicName: l.topicName, partOrder: m.partOrder, partTitle: part.title, note: m.note, updatedAt: new Date(m.updatedAt).toISOString() }] : [];
  }));
}));

router.put('/content/topics/:id/parts/:order/bookmark', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const b = parse(Bookmark, req.body);
  const order = Number(req.params.order);
  const l = await lessonOf(req.params.id);
  if (!l.chunks.some((c) => c.order === order)) throw new V1Error(404, 'not_found', 'That part of the lesson could not be found.');
  res.json(await must('analyticsprogress', `/internal/v1/bookmarks/${req.user.id}/${encodeURIComponent(req.params.id)}/${order}`, { method: 'PUT', body: { note: b.note || null } }));
}));

router.delete('/content/topics/:id/parts/:order/bookmark', authed, h(async (req, res) => {
  res.json(await must('analyticsprogress', `/internal/v1/bookmarks/${req.user.id}/${encodeURIComponent(req.params.id)}/${Number(req.params.order)}`, { method: 'DELETE' }));
}));

router.post('/content/topics/:id/progress', authed, h(async (req, res) => {
  const p = await person(req.user.id);
  requireConsent(p);
  const b = parse(Progress, req.body);
  const l = await lessonOf(req.params.id);
  if (l.status !== 'published') throw new V1Error(409, 'lesson_in_preparation', 'This lesson is still being prepared.');
  if (b.chunkOrder >= l.chunks.length) throw new V1Error(400, 'validation_failed', 'That part of the lesson could not be found.', { fields: { chunkOrder: `This lesson has ${l.chunks.length} parts.` } });
  res.json(await must('analyticsprogress', `/internal/v1/progress/${req.user.id}/${encodeURIComponent(req.params.id)}`, {
    method: 'POST', body: { chunkOrder: b.chunkOrder, completed: !!b.completed, limit: featuresOf(p).topicsPerWeek, topicName: l.topicName },
  }));
}));

router.post('/content/topics/:id/notify', authed, h(async (req, res) => {
  await lessonOf(req.params.id);
  res.json(await must('analyticsprogress', `/internal/v1/notify/${req.user.id}/${encodeURIComponent(req.params.id)}`, { method: 'POST', body: {} }));
}));
router.delete('/content/topics/:id/notify', authed, h(async (req, res) => {
  res.json(await must('analyticsprogress', `/internal/v1/notify/${req.user.id}/${encodeURIComponent(req.params.id)}`, { method: 'DELETE' }));
}));

// ---- public ----
router.post('/enquiries', h(async (req, res) => {
  const b = parse(Enquiry, req.body);
  if (b.website) return res.status(201).json({ ok: true });     // honeypot: a person leaves it empty
  const mobile = normaliseMobile(b.mobile);
  if (!mobile) throw bad('mobile', 'Enter a 10-digit mobile number.');
  const r = await call('auth', '/enquiries', { method: 'POST', body: { name: b.name, organisation: b.organisation, mobile, learners: b.learners ? String(b.learners) : undefined, message: b.message } });
  if (!r.ok) throw new V1Error(r.status, 'validation_failed', r.json?.error ?? 'Please check the details and try again.');
  res.status(201).json({ ok: true });
}));

router.use((_req, res) => res.status(404).json({ error: 'not_found', message: 'That could not be found.' }));
router.use((err, _req, res, _next) => {
  if (err instanceof V1Error) return res.status(err.status).json({ error: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'validation_failed', message: 'That request could not be read.' });
  if (err.name === 'TimeoutError' || err.cause?.code === 'ECONNREFUSED') return res.status(503).json({ error: 'internal_error', message: 'NEBRIQO could not be reached. Check your connection and try again.' });
  console.error('[v1]', err);
  res.status(500).json({ error: 'internal_error', message: 'Something went wrong. Please try again.' });
});

module.exports = router;
