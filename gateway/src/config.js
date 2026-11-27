// Single source of truth for downstream services.
// URLs come from env (docker service names in compose, localhost for local dev).
const url = (envKey, fallbackPort) => process.env[envKey] || `http://localhost:${fallbackPort}`;

const services = [
  { name: 'auth',              prefix: '/api/auth',              target: url('AUTH_SERVICE_URL', 4001) },
  { name: 'content',           prefix: '/api/content',           target: url('CONTENT_SERVICE_URL', 4002) },
  { name: 'author-editing',    prefix: '/api/author-editing',    target: url('AUTHOR_EDITING_SERVICE_URL', 4003) },
  { name: 'quizpractice',      prefix: '/api/quizpractice',      target: url('QUIZPRACTICE_SERVICE_URL', 4004) },
  { name: 'assessment',        prefix: '/api/assessment',        target: url('ASSESSMENT_SERVICE_URL', 4005) },
  { name: 'live-classroom',    prefix: '/api/live-classroom',    target: url('LIVE_CLASSROOM_SERVICE_URL', 4006) },
  { name: 'analyticsprogress', prefix: '/api/analyticsprogress', target: url('ANALYTICSPROGRESS_SERVICE_URL', 4007) },
];

// Routes that do NOT need a JWT. Everything else under /api requires one.
// Matched against "<METHOD> <path-after-/api>".
const publicRoutes = [
  /^GET \/[^/]+\/health(\/ready)?$/, // health checks of every service
  /^GET \/auth\/public\/.+$/,                         // signup dropdowns (colleges, branches)
  /^POST \/auth\/(signup|login|refresh|logout)$/,
  /^POST \/auth\/otp\/(send|verify)$/,                // mobile / email one-time codes
  /^POST \/auth\/join-codes\/check$/,
  /^POST \/auth\/learners\/register$/,
  /^GET \/auth\/guardian\/consent\/[^/]+$/,         // guardian opens the link from the SMS
  /^POST \/auth\/guardian\/consent\/[^/]+\/(otp|respond)$/,
  /^POST \/auth\/enquiries$/,
];

// Role-based rules (checked after authentication). First match wins.
const roleRules = [
  { pattern: /^\/auth\/admin(\/|$)/, roles: ['admin'] },
  { pattern: /^\/auth\/trainer(\/|$)/, roles: ['trainer', 'admin'] },
  { pattern: /^\/content\/admin(\/|$)/, roles: ['admin'] },
  { pattern: /^\/analyticsprogress\/openings(\/|$)/, roles: ['trainer', 'admin'] },
  { pattern: /^\/assessment\/tests(\/|$)/, roles: ['trainer', 'admin'] },
  { pattern: /^\/assessment\/batch-results(\/|$)/, roles: ['trainer', 'admin'] },
  { pattern: /^\/live-classroom\/(sessions|question-bank)(\/|$)/, roles: ['trainer', 'admin'] },
  { pattern: /^\/author-editing(\/|$)/, roles: ['content_author', 'content_reviewer', 'admin'] },
];

module.exports = {
  port: Number(process.env.PORT || 8080),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-change-me',
  // Shared with the two web apps, so only they can say which visitor a request comes from.
  proxyKey: process.env.PROXY_KEY || 'dev-proxy-key',
  corsOrigins: (process.env.CORS_ORIGINS || '*').split(',').map((s) => s.trim()),
  services,
  publicRoutes,
  roleRules,
};
