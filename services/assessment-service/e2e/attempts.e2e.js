// Scheduling with more than one attempt (R-20; AS-03) through the gateway (stack must be running):  node e2e/attempts.e2e.js
// Throwaway trainer, students and batches. Cleans up.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 700)}`); };
const psql = (svc, db, sql) => execFileSync('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql], { cwd: ROOT, encoding: 'utf8' }).trim();
const db = (sql) => psql('assessment-service-db', 'assessment_db', sql);
const auth = (sql) => psql('auth-service-db', 'auth_db', sql);
const call = async (url, { method = 'GET', body, token, cookie } = {}) => {
  const r = await fetch(GW + url, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), setCookie: r.headers.getSetCookie?.() ?? [] };
};
const staff = [], students = [], tests = [], batches = [];
let ADMIN;
const cleanup = async () => {
  for (const id of tests) db(`delete from tests where id='${id}'`);          // attempts, papers and openings go with it
  for (const { id, mobile } of students) {
    db(`delete from test_forms where user_id='${id}'; delete from attempts where user_id='${id}'`);
    auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'; delete from otp_codes where target like '%${mobile}'`);
  }
  for (const id of staff) auth(`delete from batch_trainers where user_id='${id}'; delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'`);
  for (const id of batches) await call(`/api/auth/admin/batches/${id}`, { method: 'DELETE', token: ADMIN });
};
async function student() {
  const mobile = `9${String(crypto.randomInt(0, 1e9)).padStart(9, '0')}`;
  const ch = await call('/v1/auth/otp', { method: 'POST', body: { destination: mobile, channel: 'sms' } });
  const code = (await call(`/v1/dev/last-otp?destination=${mobile}`)).json.code;
  const v = await call('/v1/auth/verify', { method: 'POST', body: { challengeId: ch.json.challengeId, code } });
  const cookie = v.setCookie.map((c) => c.split(';')[0]).join('; ');
  const id = auth(`select id from users where mobile like '%${mobile}'`);
  if (!id) throw new Error('could not create the throwaway student');
  students.push({ id, mobile });
  return { id, v1: (u, method) => call(`/v1${u}`, { method, cookie }), get: (u) => call(`/v1/tests${u}`, { cookie }), post: (u, body) => call(`/v1/tests${u}`, { method: 'POST', body, cookie }), put: (u, body) => call(`/v1/tests${u}`, { method: 'PUT', body, cookie }) };
}
const keys = () => new Map(db('select id, correct_key from questions').split('\n').map((l) => l.split('|')));
const waitFor = async (fn, ms = 45000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 1000)); } return false; };
(async () => {
  try {
    const stamp = `att${Date.now().toString().slice(-7)}`;
    const login = async (email, password) => (await call('/api/auth/login', { method: 'POST', body: { email, password } })).json.accessToken;
    ADMIN = await login(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
    const trainer = async (n) => {
      const password = `A!${crypto.randomBytes(9).toString('base64url')}7a`, email = `trainer${n}.${stamp}@apti.local`;
      staff.push((await call('/api/auth/admin/users', { method: 'POST', token: ADMIN, body: { role: 'trainer', fullName: `Trainer ${n} ${stamp}`, email, password } })).json.user.id);
      return login(email, password);
    };
    const T1 = await trainer(1), T2 = await trainer(2);
    const colleges = (await call('/api/auth/admin/colleges', { token: ADMIN })).json.colleges;
    for (const [i, name] of [`${stamp} A`, `${stamp} B`].entries()) {
      batches.push((await call(`/api/auth/admin/colleges/${colleges[0].id}/batches`, { method: 'POST', token: ADMIN, body: { name } })).json.batch.id);
      await call(`/api/auth/admin/batches/${batches[i]}/trainers`, { method: 'POST', token: ADMIN, body: { userId: staff[i] } });
    }
    const T = async (p, method = 'GET', body, token = T1) => call(`/api/assessment/tests${p}`, { method, body, token });
    const publish = async (body) => { const r = await T('', 'POST', body); tests.push(r.json.id); await T(`/${r.json.id}/publish`, 'POST'); return r.json.id; };
    const mock = await publish({ type: 'company_mock', company: 'TCS', title: `Attempts ${stamp}` });
    const s = await student();
    auth(`update users set batch_id='${batches[0]}' where id='${s.id}'`);
    const row = async () => (await s.get('')).json.tests.find((t) => t.id === mock);
    const hour = () => new Date(Date.now() + 3600_000).toISOString();

    // ---- scheduling ----
    check('between 1 and 5 attempts', (await T(`/${mock}/openings`, 'POST', { batchId: batches[0], closesAt: hour(), attempts: 6 })).status === 400 && (await T(`/${mock}/openings`, 'POST', { batchId: batches[0], closesAt: hour(), attempts: 0 })).status === 400);
    const mine = await T(`/${mock}/openings`, 'POST', { batchId: batches[0], opensAt: new Date(Date.now() - 60_000).toISOString(), closesAt: hour(), attempts: 2 });
    check('a trainer schedules their batch: start, end and attempts', mine.status === 201 && mine.json.attempts === 2 && mine.json.closesAt, mine);
    await T(`/${mock}/openings`, 'POST', { batchId: batches[1], closesAt: hour() }, T2);
    check('each trainer sees the schedule of their own batches', (await T(`/${mock}/openings`)).json.openings.map((o) => o.batchId).join() === batches[0] && (await T(`/${mock}/openings`, 'GET', undefined, T2)).json.openings.map((o) => o.batchId).join() === batches[1]);
    check('the administrator sees all', (await T(`/${mock}/openings`, 'GET', undefined, ADMIN)).json.openings.length === 2);
    check('the list says which tests are scheduled', (await T('')).json.tests.find((t) => t.id === mock)?.openings === 2);

    // ---- first attempt ----
    const A = 'device-e2e-att';
    let r = await row();
    check('before starting: none of two attempts used', r.state === 'open' && r.attemptsUsed === 0 && r.attemptsAllowed === 2 && r.canRetry === false, r);
    let v = (await s.post(`/${mock}/start`, { deviceId: A })).json;
    const first = v.part.questions.map((q) => q.id), firstAttempt = v.id;
    const K = keys();
    const change = (q, optionKey) => ({ questionId: q.id, optionKey, flagged: false, seconds: 10, at: Date.now() });
    check('while it runs there is no second go', (await s.post(`/${mock}/start`, { deviceId: A, newAttempt: true })).json.id === firstAttempt);
    await s.put(`/${mock}/answers`, { deviceId: A, attemptId: v.id, stage: 1, changes: [change(v.part.questions[0], K.get(v.part.questions[0].id))] });
    for (const stage of [1, 2, 3]) await s.post(`/${mock}/parts/${stage}/submit`, { deviceId: A });
    r = await row();
    check('after one attempt another is offered', r.state === 'finished' && r.canRetry === true && r.attemptsUsed === 1 && r.attemptsAllowed === 2 && r.percent === 5 && r.closesAt, r);
    const intro = (await s.get(`/${mock}`)).json;
    check('and the start page says so', intro.canRetry && intro.attemptsUsed === 1 && intro.secondsIfStartedNow > 0, intro);
    check('starting without asking for another shows the finished one', (await s.post(`/${mock}/start`, { deviceId: A })).json.status === 'finished');

    // ---- second attempt, asked for twice at once ----
    const both = await Promise.all([s.post(`/${mock}/start`, { deviceId: A, newAttempt: true }), s.post(`/${mock}/start`, { deviceId: A, newAttempt: true })]);
    v = both[0].json;
    check('asking twice at once starts one new attempt', both.every((x) => x.status === 200 && x.json.status === 'in_progress') && both[0].json.id === both[1].json.id && v.id !== firstAttempt && db(`select count(*) from attempts where user_id='${s.id}' and test_id='${mock}'`) === '2', both.map((x) => x.json.id ?? x.json));
    const second = v.part.questions.map((q) => q.id);
    check('with a paper of its own', second.join() !== first.join() && second.length === first.length);
    const stale = await s.put(`/${mock}/answers`, { deviceId: A, attemptId: firstAttempt, stage: 1, changes: [change(v.part.questions[0], K.get(v.part.questions[0].id))] });
    check('an answer held for the first attempt is not put into the second', stale.json.saved?.length === 0 && stale.json.rejected[0].reason === 'submitted' && db(`select count(*) from attempt_answers where attempt_id='${v.id}'`) === '0', stale);
    check('meanwhile the first result can still be read', (await s.get(`/${mock}/result`)).json.attempt === 1 && (await s.get(`/${mock}/result`)).json.running === true);
    await s.put(`/${mock}/answers`, { deviceId: A, attemptId: v.id, stage: 1, changes: v.part.questions.slice(0, 4).map((q) => change(q, K.get(q.id))) });
    for (const stage of [1, 2, 3]) await s.post(`/${mock}/parts/${stage}/submit`, { deviceId: A });
    let res = (await s.get(`/${mock}/result`)).json;
    check('the latest attempt is shown, with the earlier ones listed', res.attempt === 2 && res.score.correct === 4 && res.attempts.map((a) => `${a.no}:${a.percent}`).join() === '1:5,2:20' && res.canRetry === false, res.attempts);
    check('an earlier one can be opened', (await s.get(`/${mock}/result?attempt=1`)).json.score.correct === 1);
    check('one that does not exist cannot', (await s.get(`/${mock}/result?attempt=3`)).json.error === 'not_finished');
    check('a third is refused', (await s.post(`/${mock}/start`, { deviceId: A, newAttempt: true })).json.error === 'no_attempts_left');
    r = await row();
    check('the list shows the latest score and no more goes', r.percent === 20 && r.canRetry === false && r.attemptsUsed === 2, r);
    check('the progress page counts the test once, at the latest score', (await s.v1('/dashboard', 'GET')).json.tests.scores.filter((x) => x.testId === mock).map((x) => x.percent).join() === '20');

    // ---- solutions follow the attempt, and wait for the window ----
    check('solutions wait for the window', (await s.get(`/${mock}/solutions?attempt=1`)).status === 409);
    db(`update test_openings set opens_at = now() - interval '2 hours', closes_at = now() - interval '11 minutes' where test_id='${mock}'`);
    const one = (await s.get(`/${mock}/solutions?attempt=1`)).json, two = (await s.get(`/${mock}/solutions`)).json;
    check('then each attempt has its own', one.attempt === 1 && two.attempt === 2 && one.sections[0].questions.map((q) => q.id).join() === first.join() && two.sections[0].questions.map((q) => q.id).join() === second.join(), [one.attempt, two.attempt]);
    check('a closed window offers no further go, and refuses one', (await row()).canRetry === false && (await s.post(`/${mock}/start`, { deviceId: A, newAttempt: true })).json.error === 'window_closed');

    // ---- opened again with one more attempt ----
    await T(`/${mock}/openings`, 'POST', { batchId: batches[0], closesAt: hour(), attempts: 3 });
    check('scheduled again with three, one more is offered', (await row()).canRetry === true && (await row()).attemptsAllowed === 3);

    // ---- the final test ----
    const final = await publish({ type: 'final' });
    const many = await T(`/${final}/openings`, 'POST', { batchId: batches[0], attempts: 2 });
    check('the final test allows one attempt only', many.status === 422 && many.json.errors[0].field === 'attempts', many);
  } catch (e) { fails++; console.log('FAIL  the test stopped:', e.stack?.slice(0, 600)); }
  finally { try { await cleanup(); } catch (e) { fails++; console.log('FAIL  clean-up:', e.message); } }
  if (fails) process.exit(1);
  console.log('All passed');
})();
