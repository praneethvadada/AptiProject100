const jwt = require('jsonwebtoken');
const { jwtSecret, publicRoutes, roleRules } = require('../config');

// Authentication + authorization at the edge.
// Mounted at /api, so req.path is the path after /api.
module.exports = function auth(req, res, next) {
  // Never trust identity headers coming from the outside world.
  delete req.headers['x-user-id'];
  delete req.headers['x-user-role'];

  // Service-to-service endpoints are never reachable from outside.
  if (/(^|\/)internal(\/|$)/.test(req.path)) return res.status(404).json({ error: 'Route not found' });

  const key = `${req.method} ${req.path}`;
  if (publicRoutes.some((re) => re.test(key))) return next();

  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'Missing bearer token' });

  let claims;
  try {
    claims = jwt.verify(token, jwtSecret);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  const rule = roleRules.find((r) => r.pattern.test(req.path));
  if (rule && !rule.roles.includes(claims.role)) return res.status(403).json({ error: 'Forbidden' });

  // Downstream services trust these headers (only the gateway can reach them).
  req.headers['x-user-id'] = String(claims.sub);
  req.headers['x-user-role'] = String(claims.role || '');
  next();
};
