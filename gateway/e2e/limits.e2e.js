// Request limits and sign-in protection (stack must be running):  node e2e/limits.e2e.js
// Starts a second gateway with tiny limits next to the real one, so every limit can be reached quickly, then removes it.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const LIVE = 'http://localhost:18080', TEST = 'http://localhost:18099', NAME = 'aptiproject-limits-test';
const KEY = env.PROXY_KEY || 'dev-proxy-key';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 400)}`); };
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const psql = (sql) => sh('docker', ['compose', 'exec', '-T', 'auth-service-db', 'psql', '-U', 'postgres', '-d', 'auth_db', '-At', '-F', '|', '-c', sql]);
const call = async (base, url, { method = 'GET', token, body, from, key = KEY, headers = {} } = {}) => {
  const r = await fetch(base + url, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(from ? { 'x-client-ip': from, 'x-proxy-key': key } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), retry: r.headers.get('retry-after') };
};
const many = async (n, fn) => { const out = []; for (let i = 0; i < n; i++) out.push(await fn(i)); return out; };
const statuses = (list) => [...new Set(list.map((r) => r.status))].join();
const stamp = `lim${Date.now().toString().slice(-7)}`;

(async () => {
  let userId = null;
  try { sh('docker', ['rm', '-f', NAME]); } catch { /* not there */ }
  try {
    sh('docker', ['compose', 'run', '-d', '--no-deps', '--name', NAME, '-p', '18099:8080', '-e', 'USER_RATE_LIMIT=5', '-e', 'ANON_RATE_LIMIT=40', '-e', 'LOGIN_RATE_LIMIT=15', '-e', 'OTP_RATE_LIMIT=4', '-e', 'FORM_RATE_LIMIT=2', 'api-gateway']);
    for (let i = 0; i < 40; i++) { try { if ((await fetch(`${TEST}/health`)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 500)); }
    const login = async (email, password) => (await call(LIVE, '/api/auth/login', { method: 'POST', body: { email, password } })).json.accessToken;
    const ADMIN = await login(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
    const password = `L!${crypto.randomBytes(9).toString('base64url')}7a`, email = `limits.${stamp}@apti.local`;
    const made = await call(LIVE, '/api/auth/admin/users', { method: 'POST', token: ADMIN, body: { role: 'trainer', fullName: `Limits ${stamp}`, email, password } });
    userId = made.json.user.id;
    const OTHER = await login(email, password);

    // ---- everyday traffic: per signed-in person ----
    let r = await many(5, () => call(TEST, '/api/auth/me', { token: ADMIN, from: '10.0.0.1' }));
    check('a signed-in person gets their allowance', statuses(r) === '200', statuses(r));
    r = await call(TEST, '/api/auth/me', { token: ADMIN, from: '10.0.0.1' });
    check('and is stopped after it, with a retry time', r.status === 429 && r.json.code === 'RATE_LIMITED' && Number(r.retry) > 0, r);
    check('changing address does not give the same person more', (await call(TEST, '/api/auth/me', { token: ADMIN, from: '10.0.0.2' })).status === 429);
    r = await many(5, () => call(TEST, '/api/auth/me', { token: OTHER, from: '10.0.0.1' }));
    check('another person at the same address has their own allowance (a whole college behind one address)', statuses(r) === '200', statuses(r));

    // ---- not signed in: per address ----
    r = await many(40, () => call(TEST, '/v1/auth/config', { from: '10.1.1.1' }));
    check('visitors who are not signed in share an allowance per address', statuses(r) === '200', statuses(r));
    r = await call(TEST, '/v1/auth/config', { from: '10.1.1.1' });
    check('the student app gets its own error shape', r.status === 429 && r.json.error === 'rate_limited' && r.json.message, r.json);
    check('a different address is not affected', (await call(TEST, '/v1/auth/config', { from: '10.1.1.2' })).status === 200);
    check('a forged sign-in counts as not signed in', (await call(TEST, '/v1/auth/config', { token: 'not.a.token', from: '10.1.1.1' })).status === 429);
    await many(20, () => call(TEST, '/v1/auth/config', { from: '2001:db8:1:1::1' }));
    await many(20, () => call(TEST, '/v1/auth/config', { from: '2001:db8:1:1:ffff::2' }));
    check('IPv6 addresses of one block are counted together', (await call(TEST, '/v1/auth/config', { from: '2001:db8:1:1::3' })).status === 429 && (await call(TEST, '/v1/auth/config', { from: '2001:db8:1:2::1' })).status === 200);

    // ---- nobody can claim another address ----
    r = await many(40, (i) => call(TEST, '/v1/auth/config', { headers: { 'x-client-ip': `10.9.${i}.1` } }));
    check('(without the shared key the claimed address is ignored)', statuses(r) === '200', statuses(r));
    check('inventing addresses without the key does not dodge the limit', (await call(TEST, '/v1/auth/config', { headers: { 'x-client-ip': '10.9.200.1' } })).status === 429);
    check('nor does a wrong key', (await call(TEST, '/v1/auth/config', { from: '10.9.201.1', key: 'guess' })).status === 429);
    r = await many(60, () => call(TEST, '/health', {}));
    check('health checks are never limited', statuses(r) === '200', statuses(r));

    // ---- guessing and abuse ----
    r = await many(15, (i) => call(TEST, '/api/auth/login', { method: 'POST', from: '10.2.0.1', body: { email: `nobody${i}.${stamp}@apti.local`, password: 'wrong-pass-1' } }));
    check('password attempts: allowed up to the limit', statuses(r) === '401', statuses(r));
    r = await call(TEST, '/api/auth/login', { method: 'POST', from: '10.2.0.1', body: { email: `nobody99.${stamp}@apti.local`, password: 'wrong-pass-1' } });
    check('then that address is stopped, whatever account it tries', r.status === 429 && r.json.code === 'RATE_LIMITED', r.json);
    r = await many(4, () => call(TEST, '/v1/auth/verify', { method: 'POST', from: '10.3.0.1', body: { challengeId: 'x', code: '1' } }));
    check('one-time codes: allowed up to the limit', statuses(r) === '400', statuses(r));
    check('then stopped for that address only', (await call(TEST, '/v1/auth/verify', { method: 'POST', from: '10.3.0.1', body: { challengeId: 'x', code: '1' } })).status === 429
      && (await call(TEST, '/v1/auth/verify', { method: 'POST', from: '10.3.0.2', body: { challengeId: 'x', code: '1' } })).status === 400);
    r = await many(3, () => call(TEST, '/v1/enquiries', { method: 'POST', from: '10.4.0.1', body: {} }));
    check('public forms are limited per address', r.map((x) => x.status).join() === '400,400,429', r.map((x) => x.status));

    // ---- account lockout (auth service) ----
    const attempt = (from, pass, who = email) => call(TEST, '/api/auth/login', { method: 'POST', from, body: { email: who, password: pass } });
    r = await many(10, () => attempt('10.5.0.1', 'wrong-pass-1'));
    check('ten wrong passwords are refused as usual', statuses(r) === '401', statuses(r));
    r = await attempt('10.5.0.1', password);
    check('then the account is paused for that address, even with the right password', r.status === 429 && r.json.code === 'ACCOUNT_LOCKED' && /15 minutes/.test(r.json.error), r.json);
    check('the real person elsewhere can still sign in', (await attempt('10.5.0.2', password)).status === 200);
    check('the visitor address reached the auth service', psql(`select count(*) from login_failures where account='${email}' and address='10.5.0.1'`) === '10');
    const ghost = `ghost.${stamp}@apti.local`;
    await many(10, () => attempt('10.5.0.3', 'wrong-pass-1', ghost));
    check('an account that does not exist behaves the same way', (await attempt('10.5.0.3', 'x-pass-123', ghost)).json.code === 'ACCOUNT_LOCKED');
    for (const n of [4, 5, 6, 7]) await many(10, () => attempt(`10.5.0.${n}`, 'wrong-pass-1'));
    r = await attempt('10.5.0.99', password);
    check('guessing spread over many addresses pauses the account for everyone', r.status === 429 && r.json.code === 'ACCOUNT_LOCKED', r.json);
    await call(LIVE, `/api/auth/admin/users/${userId}/reset-password`, { method: 'POST', token: ADMIN, body: { password: `${password}Z` } });
    check('an administrator resetting the password lifts the pause', (await attempt('10.5.0.99', `${password}Z`)).status === 200 && psql(`select count(*) from login_failures where account='${email}'`) === '0');

    // ---- the console's upload size matches the import limit ----
    const upload = async (mb) => { const form = new FormData(); form.append('file', new Blob([Buffer.alloc(mb * 1024 * 1024)]), 'big.xlsx');
      const res = await fetch('http://localhost:13001/api/author-editing/import', { method: 'POST', headers: { Authorization: `Bearer ${ADMIN}` }, body: form }); return { status: res.status, json: await res.json().catch(() => null) }; };
    r = await upload(7);
    check('a 7 MB question file gets through the console to the studio', r.status === 400 && r.json?.code === 'BAD_FILE', r);
    r = await upload(11);
    check('an 11 MB file is refused by the studio with a clear message', r.status === 413 && /10 MB/.test(r.json?.error ?? ''), r);
  } finally {
    try { sh('docker', ['rm', '-f', NAME]); } catch { /* already gone */ }
    psql(`delete from login_failures where account like '%${stamp}%'`);
    if (userId) psql(`delete from refresh_tokens where user_id='${userId}'; delete from users where id='${userId}'`);
  }
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
