const { query } = require('./db');
const { hashPassword } = require('./lib/users');

// Admins cannot sign up. The first admin is created from ADMIN_EMAIL / ADMIN_PASSWORD (+ ADMIN_NAME) on startup.
// Idempotent: does nothing if that email already exists, and never overwrites an existing password.
async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    const { rowCount } = await query("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1");
    if (!rowCount) console.warn('[auth-service] No admin exists. Set ADMIN_EMAIL and ADMIN_PASSWORD to create one.');
    return;
  }
  const exists = await query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (exists.rowCount) return;
  await query(
    "INSERT INTO users (role, email, password_hash, full_name) VALUES ('admin', $1, $2, $3)",
    [email, await hashPassword(password), process.env.ADMIN_NAME || 'Administrator'],
  );
  console.log(`[auth-service] Created admin account ${email}`);
}

module.exports = { ensureAdmin };
