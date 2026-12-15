// Creates DUMMY accounts for trying out each role in development: staff, and a demo college batch with the dummy
// trainer and one student (roll DEMO-001), who joins as real students do. Safe to run again.
// Usage: node scripts/seed-dummy-accounts.js        (needs the stack running and ADMIN_* in .env)
const fs = require('fs');
const path = require('path');
const env = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1)]));
const GATEWAY = `http://localhost:${env.GATEWAY_PORT || 18080}`;
const BASE = `${GATEWAY}/api/auth`;
const DEMO = { college: 'Campus Vijayawada', branch: 'PO-2027 Section B', batch: 'PO-2027 Section B', roll: 'DEMO-001', name: 'Dummy Student', mobile: '9000000001', born: '2004-05-10' };
const { PASSWORDS, STAFF } = require('./dummy-accounts');

const api = async (method, p, token, body) => {
  const r = await fetch(BASE + p, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};

(async () => {
  const login = await api('POST', '/login', null, { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD });
  if (login.status !== 200) throw new Error('Admin login failed. Is the stack running and .env correct?');
  const A = login.json.accessToken;

  const staff = [
    ['content_author', 'Dummy Author', STAFF.author, 'author'],
    ['content_reviewer', 'Dummy Reviewer', STAFF.reviewer, 'reviewer'],
    ['programme_coordinator', 'Dummy Coordinator', STAFF.coordinator, 'coordinator'],
    ['trainer', 'Dummy Trainer', STAFF.trainer, 'trainer'],
  ];
  for (const [role, fullName, email, key] of staff) {
    const r = await api('POST', '/admin/users', A, { role, fullName, email, password: PASSWORDS[key] });
    console.log(`${role.padEnd(22)} ${email.padEnd(24)} ${r.status === 201 ? 'created' : r.json.code === 'EMAIL_TAKEN' ? 'already there' : `FAILED ${r.status} ${r.json.error}`}`);
  }

  // A demo college, its batch with the dummy trainer, and a join code, so tests, results and live classes have a batch.
  const must = (r, what) => { if (r.status >= 300) throw new Error(`${what}: ${r.status} ${r.json.error || r.json.message || ''}`); return r.json; };
  const get = async (p) => must(await api('GET', p, A), p);
  const make = async (p, body) => must(await api('POST', p, A, body), p);
  const college = (await get('/admin/colleges')).colleges.find((c) => c.name === DEMO.college) ?? (await make('/admin/colleges', { name: DEMO.college })).college;
  const branch = (await get(`/admin/colleges/${college.id}/branches`)).branches.find((x) => x.name === DEMO.branch) ?? (await make(`/admin/colleges/${college.id}/branches`, { name: DEMO.branch })).branch;
  const added = await api('POST', `/admin/branches/${branch.id}/students`, A, { rollNumber: DEMO.roll, fullName: DEMO.name });
  if (added.status >= 300 && added.status !== 409) must(added, 'roll list');
  const batch = (await get(`/admin/colleges/${college.id}/batches`)).batches.find((x) => x.name === DEMO.batch)
    ?? (await make(`/admin/colleges/${college.id}/batches`, { name: DEMO.batch, programmeWeeks: 12, hoursPerWeek: 6 })).batch;
  const trainer = (await get(`/admin/users?role=trainer&search=${encodeURIComponent(STAFF.trainer)}`)).users.find((u) => u.email === STAFF.trainer);
  if (!trainer) throw new Error('The dummy trainer account is missing.');
  await make(`/admin/batches/${batch.id}/trainers`, { userId: trainer.id });
  const code = (await get('/admin/join-codes')).joinCodes.find((j) => j.batchId === batch.id && j.active)
    ?? (await make('/admin/join-codes', { label: `${DEMO.college}, ${DEMO.batch}`,   /* read as "institution, cohort" */ batchId: batch.id, requiresRegistration: true, capacity: 60 })).joinCode;
  const entry = (await get(`/admin/branches/${branch.id}/students?search=${DEMO.roll}`)).students.find((x) => x.rollNumber === DEMO.roll);
  await make(`/admin/batches/${batch.id}/students`, { studentIds: [entry.id] });
  console.log(`\nbatch                  ${DEMO.batch} @ ${DEMO.college}, trainer ${STAFF.trainer}, join code ${code.code}`);

  // The student signs in with the mobile number and a one-time code, then joins with the code and roll number.
  const mine = async () => (await get(`/admin/batches/${batch.id}/students?search=${DEMO.roll}`)).students.find((x) => x.rollNumber === DEMO.roll);
  if (!(await mine()).registered) {
    let cookie = '';
    const v1 = async (path, body) => {
      const r = await fetch(`${GATEWAY}/v1${path}`, { method: body ? 'POST' : 'GET', headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const set = r.headers.getSetCookie(); if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
      return must({ status: r.status, json: await r.json().catch(() => ({})) }, `/v1${path}`);
    };
    const { challengeId } = await v1('/auth/otp', { channel: 'sms', destination: DEMO.mobile });
    const otp = await v1(`/dev/last-otp?destination=${DEMO.mobile}`);       // development only: there is no SMS provider
    const signed = await v1('/auth/verify', { challengeId, code: otp.code });
    if (signed.onboarded) throw new Error(`Mobile ${DEMO.mobile} already belongs to another account. Change DEMO.mobile in this script.`);
    await v1('/onboarding', { name: DEMO.name, dateOfBirth: DEMO.born, category: 'college', joinCode: code.code, registrationNumber: DEMO.roll });
    console.log(`student                ${DEMO.roll}, mobile ${DEMO.mobile}   joined`);
  } else console.log(`student                ${DEMO.roll}, mobile ${DEMO.mobile}   already joined`);

  console.log(`\nStaff sign in with email and password (see scripts/dummy-accounts.js).`);
  console.log('The student signs in with the mobile number; read the code at <student app>/v1/dev/last-otp?destination=<mobile>');
})().catch((e) => { console.error(e.message); process.exit(1); });
