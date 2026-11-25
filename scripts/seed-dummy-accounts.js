// Creates DUMMY accounts for trying out each role in development. Safe to run again.
// Usage: node scripts/seed-dummy-accounts.js        (needs the stack running and ADMIN_* in .env)
const fs = require('fs');
const path = require('path');
const env = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1)]));
const BASE = `http://localhost:${env.GATEWAY_PORT || 18080}/api/auth`;
const PASSWORD = 'Demo@12345'; // dummy, development only

const api = async (method, p, token, body) => {
  const r = await fetch(BASE + p, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};

(async () => {
  const login = await api('POST', '/login', null, { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD });
  if (login.status !== 200) throw new Error('Admin login failed. Is the stack running and .env correct?');
  const A = login.json.accessToken;

  const staff = [
    ['content_author', 'Dummy Author', 'author@apti.local'],
    ['content_reviewer', 'Dummy Reviewer', 'reviewer@apti.local'],
    ['programme_coordinator', 'Dummy Coordinator', 'coordinator@apti.local'],
    ['trainer', 'Dummy Trainer', 'trainer@apti.local'],
  ];
  for (const [role, fullName, email] of staff) {
    const r = await api('POST', '/admin/users', A, { role, fullName, email, password: PASSWORD });
    console.log(`${role.padEnd(22)} ${email.padEnd(24)} ${r.status === 201 ? 'created' : r.json.code === 'EMAIL_TAKEN' ? 'already there' : `FAILED ${r.status} ${r.json.error}`}`);
  }

  // A dummy student: roll number on the college's list, then signed up with a password (college + roll number sign-in).
  let colleges = (await api('GET', '/admin/colleges', A)).json.colleges;
  let college = colleges.find((c) => c.name === 'Campus Vijayawada') || (await api('POST', '/admin/colleges', A, { name: 'Campus Vijayawada' })).json.college;
  let branches = (await api('GET', `/admin/colleges/${college.id}/branches`, A)).json.branches;
  let branch = branches.find((b) => b.name === 'PO-2027 Section B') || (await api('POST', `/admin/colleges/${college.id}/branches`, A, { name: 'PO-2027 Section B' })).json.branch;
  await api('POST', `/admin/branches/${branch.id}/students`, A, { rollNumber: 'DEMO-001', fullName: 'Dummy Student' });
  const s = await api('POST', '/signup', null, { collegeId: college.id, branchId: branch.id, rollNumber: 'DEMO-001', fullName: 'Dummy Student', password: PASSWORD });
  console.log(`student                DEMO-001 @ ${college.name}   ${s.status === 201 ? 'created' : s.json.code === 'ALREADY_REGISTERED' ? 'already there' : `FAILED ${s.status} ${s.json.error}`}`);
  console.log(`\nAll dummy passwords: ${PASSWORD}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
