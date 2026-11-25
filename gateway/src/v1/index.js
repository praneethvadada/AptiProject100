// The nebriqo web app's /v1 API, served by the gateway on top of our microservices.
// It keeps the web app's contract (cookies, error shape, field names) and translates each call into calls
// to the auth, content and analyticsprogress services over the private network.
const express = require('express');
const crypto = require('crypto');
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

router.get('/content/topics', authed, h(async (req, res) => {
  requireConsent(await person(req.user.id));
  const [topics, st] = await Promise.all([topicList(), must('analyticsprogress', `/internal/v1/state/${req.user.id}`)]);
  const mine = new Map(st.progress.map((p) => [p.topicId, p]));
  const started = new Set(st.started);
  res.json(topics.map((t) => {
    const p = mine.get(t.id);
    return { id: t.id, name: t.name, track: t.track, week: t.week, lessonStatus: t.lessonStatus, startedByMe: started.has(t.id),
      chunksRead: p ? (p.completed ? t.chunksTotal : Math.min(t.chunksTotal, p.lastChunkOrder + 1)) : 0, chunksTotal: t.chunksTotal };
  }));
}));

router.get('/content/topics/:id/lesson', authed, h(async (req, res) => {
  const p = await person(req.user.id);
  requireConsent(p);
  const lesson = await lessonOf(req.params.id);
  const st = await must('analyticsprogress', `/internal/v1/state/${req.user.id}/${encodeURIComponent(req.params.id)}`);
  const f = featuresOf(p);
  if (lesson.status === 'published' && !st.started && f.topicsPerWeek !== null) {
    await must('analyticsprogress', `/internal/v1/limit/${req.user.id}/${encodeURIComponent(req.params.id)}?limit=${f.topicsPerWeek}&topicName=${encodeURIComponent(lesson.topicName)}`);
  }
  res.json({ ...lesson, progress: st.progress, notifyRequested: st.watching, bookmarks: st.bookmarks });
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
