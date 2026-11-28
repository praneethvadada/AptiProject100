// Request limits.
//   Everyday traffic is counted per signed-in person, so a whole college behind one internet address, or the web apps passing
//   requests on from their own server, never share one allowance. Only people who are not signed in are counted by address.
//   Guessing and abuse (passwords, one-time codes, public forms) are also limited per address, on top of the per-account rules
//   in auth-service.
// Counts are kept in this process: running several gateways needs a shared store (for example Redis).
const crypto = require('crypto');
const net = require('net');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const config = require('./config');

const MINUTE = 60_000;
const num = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : fallback);

const sameKey = (a, b) => { const x = Buffer.from(String(a ?? '')), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// The visitor's address. The two web apps pass requests on from their own servers and send the visitor's address with a shared
// key. Without that key whatever the request claims is ignored, so nobody can dodge a limit by inventing addresses.
function visitorAddress(req) {
  const claimed = String(req.headers['x-client-ip'] ?? '').split(',')[0].trim();
  if (sameKey(req.headers['x-proxy-key'], config.proxyKey) && net.isIP(claimed)) return claimed;
  return req.socket.remoteAddress || 'unknown';
}

// One IPv6 customer usually holds a whole /64 block, so the block is counted, not each address in it.
function addressKey(ip) {
  if (net.isIP(ip) !== 6 || ip.startsWith('::ffff:')) return ip;
  const [head, tail = ''] = ip.split('::');
  const left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const full = ip.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return `${full.slice(0, 4).join(':')}::/64`;
}

// The signed-in person, only if the token is genuine and current.
function signedInUser(req) {
  const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
  const cookie = /(?:^|;\s*)nbq_at=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
  for (const token of [bearer, cookie && decodeURIComponent(cookie)]) {
    if (!token) continue;
    try { return String(jwt.verify(token, config.jwtSecret).sub); } catch { /* not signed in with this one */ }
  }
  return null;
}

// Runs first. Services receive the checked address in x-client-ip; the proxy key never goes further.
function identify(req, _res, next) {
  req.clientIp = visitorAddress(req);
  delete req.headers['x-proxy-key'];
  req.headers['x-client-ip'] = req.clientIp;
  req.caller = signedInUser(req);
  next();
}

// The student app expects { error: code, message }; the other APIs use { error: message, code }.
const refuse = (message) => (req, res) => res.status(429).json(req.originalUrl.startsWith('/v1') ? { error: 'rate_limited', message } : { error: message, code: 'RATE_LIMITED' });
const limiter = (options) => rateLimit({ standardHeaders: true, legacyHeaders: false, validate: false, ...options });
const byAddress = (name, windowMs, limit, message) => limiter({ windowMs, limit, keyGenerator: (req) => `${name}:${addressKey(req.clientIp)}`, handler: refuse(message) });

function limits(env = process.env) {
  const perPerson = num(env.USER_RATE_LIMIT, 300);        // a minute, for one signed-in person
  const perAddress = num(env.ANON_RATE_LIMIT, 600);       // a minute, for everyone at one address who is not signed in
  const quarter = 15 * MINUTE;
  return {
    general: limiter({
      windowMs: MINUTE,
      limit: (req) => (req.caller ? perPerson : perAddress),
      keyGenerator: (req) => (req.caller ? `person:${req.caller}` : `address:${addressKey(req.clientIp)}`),
      skip: (req) => req.path === '/health' || req.path === '/health/services',
      handler: refuse('You are going too fast. Wait a minute and try again.'),
    }),
    // Passwords: auth-service also locks an account after repeated wrong tries.
    passwords: byAddress('password', quarter, num(env.LOGIN_RATE_LIMIT ?? env.AUTH_RATE_LIMIT, 100), 'Too many sign-in attempts from this network. Try again in 15 minutes.'),
    // One-time codes (sending and checking). Generous, because a classroom signs in together; auth-service limits each number and email.
    codes: byAddress('code', quarter, num(env.OTP_RATE_LIMIT, 600), 'Too many code requests from this network. Try again in 15 minutes.'),
    forms: byAddress('form', quarter, num(env.FORM_RATE_LIMIT, 30), 'Too many messages from this network. Try again later.'),
  };
}

function useLimits(app) {
  const l = limits();
  app.use(identify);
  app.use(l.general);
  app.use(['/api/auth/login', '/api/auth/signup', '/api/auth/learners/register'], l.passwords);
  app.use(['/api/auth/otp', '/v1/auth/otp', '/v1/auth/verify', /^\/api\/auth\/guardian\/consent\/[^/]+\/(otp|respond|withdraw)$/, /^\/v1\/guardian\/consent\/[^/]+\/(code|respond|withdraw)$/], l.codes);
  app.use(['/api/auth/enquiries', '/v1/enquiries'], l.forms);
}

module.exports = { useLimits, identify, addressKey, visitorAddress };
