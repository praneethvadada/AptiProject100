// Batch results (R-21; AS-07, AS-08) through the gateway (stack must be running):  node e2e/batch.e2e.js
// Throwaway trainers, students and batches. The Excel file is read back inside the service's container. Cleans up.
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
  const token = v.setCookie.map((c) => c.split(';')[0]).find((c) => c.startsWith('nbq_at='))?.slice('nbq_at='.length);
  return { id, token, get: (u) => call(`/v1/tests${u}`, { cookie }), post: (u, body) => call(`/v1/tests${u}`, { method: 'POST', body, cookie }), put: (u, body) => call(`/v1/tests${u}`, { method: 'PUT', body, cookie }) };
}
const keys = () => new Map(db('select id, correct_key from questions').split('\n').map((l) => l.split('|')));
const waitFor = async (fn, ms = 45000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 1000)); } return false; };
const excel = (buffer) => JSON.parse(execFileSync('docker', ['compose', 'exec', '-T', 'assessment-service', 'node', '-e', `
  const chunks = []; process.stdin.on('data', (d) => chunks.push(d)); process.stdin.on('end', async () => {
    const book = new (require('exceljs').Workbook)(); await book.xlsx.load(Buffer.from(Buffer.concat(chunks).toString(), 'base64'));
    console.log(JSON.stringify(Object.fromEntries(book.worksheets.map((w) => [w.name, w.getSheetValues().slice(1).map((r) => (r || []).slice(1))]))));
  });`], { cwd: ROOT, input: buffer.toString('base64'), encoding: 'utf8', maxBuffer: 20e6 }));

(async () => {
  try {
    const stamp = `bat${Date.now().toString().slice(-7)}`;
    const login = async (email, password) => (await call('/api/auth/login', { method: 'POST', body: { email, password } })).json.accessToken;
    ADMIN = await login(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
    const trainer = async (n) => {
      const password = `B!${crypto.randomBytes(9).toString('base64url')}7a`, email = `trainer${n}.${stamp}@apti.local`;
      const r = await call('/api/auth/admin/users', { method: 'POST', token: ADMIN, body: { role: 'trainer', fullName: `Trainer ${n} ${stamp}`, email, password } });
      if (!r.json.user) throw new Error(`could not create the trainer: ${r.status} ${JSON.stringify(r.json)}`);
      staff.push(r.json.user.id);
      return login(email, password);
    };
    const T1 = await trainer(1), T2 = await trainer(2);
    const colleges = (await call('/api/auth/admin/colleges', { token: ADMIN })).json.colleges;
    for (const [i, name] of [`${stamp} A`, `${stamp} B`].entries()) {
      batches.push((await call(`/api/auth/admin/colleges/${colleges[0].id}/batches`, { method: 'POST', token: ADMIN, body: { name } })).json.batch.id);
      await call(`/api/auth/admin/batches/${batches[i]}/trainers`, { method: 'POST', token: ADMIN, body: { userId: staff[i] } });
    }
    const [mine, other] = batches;
    const T = async (p, method = 'GET', body, token = T1) => call(`/api/assessment/tests${p}`, { method, body, token });
    const made = await T('', 'POST', { type: 'company_mock', company: 'TCS', negative: 0.25, title: `Batch ${stamp}` });
    const test = made.json.id; tests.push(test);
    await T(`/${test}/publish`, 'POST');
    const closes = new Date(Date.now() + 3600_000).toISOString();
    await T(`/${test}/openings`, 'POST', { batchId: mine, closesAt: closes, attempts: 2 });
    await T(`/${test}/openings`, 'POST', { batchId: other, closesAt: closes }, T2);

    // Seven in the batch (names in a known order) and one in the other.
    const NAMES = ['Anu', 'Bala', 'Chitra', 'Dev', 'Esha', 'Farid', 'Gita', 'Hari'];
    const people = [];
    for (const [i, name] of NAMES.entries()) {
      const s = await student();
      auth(`update users set batch_id='${i < 7 ? mine : other}', full_name='${name} ${stamp}' where id='${s.id}'`);
      people.push(s);
    }
    const K = keys();
    const wrong = (id) => ['A', 'B', 'C', 'D'].find((k) => k !== K.get(id));
    const A = 'device-e2e-bat';
    const papers = new Map();
    // right: how many of each section's first questions are answered rightly; the rest of the section wrongly.
    async function sit(s, right, { newAttempt, events, stop } = {}) {
      let v = (await s.post(`/${test}/start`, { deviceId: A, newAttempt })).json;
      for (let stage = 1; stage <= 3; stage++) {
        const qs = v.part.questions;
        papers.set(s.id, [...(papers.get(s.id) ?? []), ...qs.map((q) => q.id)]);
        const changes = qs.map((q, i) => ({ questionId: q.id, optionKey: i < right[stage - 1] ? K.get(q.id) : wrong(q.id), flagged: false, seconds: 20 + stage, at: Date.now() }));
        await s.put(`/${test}/answers`, { deviceId: A, attemptId: v.id, stage, changes, ...(stage === 1 && events ? { events } : {}) });
        if (stop) return v;
        v = (await s.post(`/${test}/parts/${stage}/submit`, { deviceId: A })).json;
      }
      return v;
    }
    const [anu, bala, chitra, dev, esha, farid, gita, hari] = people;
    const left = crypto.randomUUID(), exit = crypto.randomUUID();
    await sit(anu, [8, 6, 6]);                       // all right
    await sit(bala, [4, 3, 3], { events: [{ id: left, kind: 'left', at: Date.now() - 60_000, seconds: 0 }, { id: exit, kind: 'fullscreen_exit', at: Date.now(), seconds: 0 }] });
    // The same event again, now with how long the student was away; and the exit sent twice.
    await bala.put(`/${test}/answers`, { deviceId: A, stage: 1, changes: [], events: [{ id: left, kind: 'left', at: Date.now() - 60_000, seconds: 42 }, { id: exit, kind: 'fullscreen_exit', at: Date.now(), seconds: 0 }] });
    await sit(chitra, [4, 3, 3]);                    // ties with Bala
    await sit(dev, [1, 1, 1]);
    await sit(esha, [0, 0, 0]);
    await sit(farid, [2, 0, 0], { stop: true });     // still writing
    await sit(hari, [3, 3, 3]);
    // Gita has not taken it.

    // ---- who may ----
    const get = (p, token = T1) => call(`/api/assessment/batch-results${p}`, { token });
    check('batch results need a sign-in', (await call(`/api/assessment/batch-results/${mine}`)).status === 401);
    check('a trainer cannot see another’s batch', (await get(`/${other}`)).json.code === 'NOT_YOUR_BATCH' && (await get(`/${other}/tests/${test}`)).status === 403 && (await get(`/${other}/tests/${test}/export`)).status === 403);
    check('nor every student', (await get('/all')).status === 403 && (await get(`/all/tests/${test}`)).status === 403);
    check('an unknown batch is not found', (await get(`/${crypto.randomUUID()}`, ADMIN)).status === 404);

    // ---- the batch's tests ----
    const list = (await get(`/${mine}`)).json;
    check('the batch’s tests, with who has taken them', list.students === 7 && list.tests.length >= 1 && (() => { const t = list.tests.find((x) => x.id === test); return t.taken === 5 && t.writing === 1; })(), list);

    // ---- the report ----
    const r = (await get(`/${mine}/tests/${test}`)).json;
    const by = (n) => r.students.find((s) => s.name.startsWith(n));
    check('every student of the batch, and no one else', r.students.length === 7 && !by('Hari') && r.batch.name.includes(`${stamp} A`), r.students?.map((s) => s.name));
    check('ranked by marks, ties sharing a rank', r.students.map((s) => `${s.name.split(' ')[0]}:${s.rank}`).join() === 'Anu:1,Bala:2,Chitra:2,Dev:4,Esha:5,Farid:null,Gita:null', r.students.map((s) => [s.name, s.rank, s.marks]));
    check('with marks, quarter marks off', by('Anu').marks === 20 && by('Bala').marks === 7.5 && by('Esha').marks === -5 && by('Esha').percent === 0, [by('Bala'), by('Esha')]);
    check('writing and not taken are said', by('Farid').status === 'running' && by('Gita').status === 'not_taken' && by('Gita').marks === undefined);
    check('the summary', r.summary.students === 7 && r.summary.finished === 5 && r.summary.running === 1 && r.summary.notTaken === 1 && r.summary.highest === 100 && r.summary.lowest === 0, r.summary);
    check('leaving the screen is counted once, with the time away', by('Bala').leaves === 1 && by('Bala').awaySeconds === 42 && by('Bala').fullscreenExits === 1 && by('Anu').leaves === 0, by('Bala'));
    const seen = (await bala.get(`/${test}/result`)).json;
    check('and the student sees what was recorded', seen.focus.leaves === 1 && seen.focus.awaySeconds === 42 && seen.focus.fullscreenExits === 1, seen.focus);
    const total = r.topics.reduce((n, t) => n + t.total, 0);
    check('the heat map: topics named, weakest first, five papers of 20', total === 100 && r.topics.every((t, i) => t.name && (!i || t.percent >= r.topics[i - 1].percent)), r.topics.slice(0, 3));
    const cells = (s) => Object.values(s.topics).reduce((a, [c, n]) => [a[0] + c, a[1] + n], [0, 0]);
    check('each student’s cells add up to their paper', cells(by('Anu')).join() === '20,20' && cells(by('Dev')).join() === '3,20' && cells(by('Gita')).join() === '0,0');
    check('questions: how many were asked, and each option’s share', r.questions.reduce((n, q) => n + q.asked, 0) === 100 && r.questions.every((q) => q.options.reduce((n, o) => n + o.count, 0) === q.answered && q.stem && q.topic), r.questions.slice(0, 2));
    check('the hardest come first, and are flagged once enough were asked', r.questions[0].percent <= r.questions.at(-1).percent && r.questions.filter((q) => q.flags.length).every((q) => q.asked >= 5), r.questions.filter((q) => q.flags.length).length);

    const asStudent = [await get(`/${mine}`, anu.token), await get(`/${mine}/tests/${test}`, anu.token), await get(`/${mine}/tests/${test}/export`, anu.token)];
    check('a signed-in student sees none of it', !!anu.token && asStudent.every((x) => x.status === 403), asStudent.map((x) => x.status));

    // ---- another attempt replaces the first in the report ----
    await sit(dev, [8, 6, 5], { newAttempt: true });
    const again = (await get(`/${mine}/tests/${test}`)).json;
    const d = again.students.find((s) => s.name.startsWith('Dev'));
    check('the latest attempt is the one ranked', d.attempt === 2 && d.attempts === 2 && d.rank === 2 && d.marks === 18.75 && again.questions.reduce((n, q) => n + q.asked, 0) === 100, d);

    // ---- Excel ----
    const res = await fetch(`${GW}/api/assessment/batch-results/${mine}/tests/${test}/export`, { headers: { Authorization: `Bearer ${T1}` } });
    const file = Buffer.from(await res.arrayBuffer());
    check('the export is an Excel file with a sensible name', res.status === 200 && /spreadsheetml/.test(res.headers.get('content-type')) && /filename="Batch-.*\.xlsx"/.test(res.headers.get('content-disposition')) && file.subarray(0, 2).toString() === 'PK', [res.status, res.headers.get('content-disposition')]);
    const book = excel(file);
    check('with three sheets', Object.keys(book).join() === 'Students,Topics,Questions', Object.keys(book));
    const rows = book.Students.slice(1);
    check('Students: everyone in rank order, with the figures', book.Students[0][0] === 'Rank' && rows.length === 7 && rows[0][2].startsWith('Anu') && rows[0][4] === 20 && rows.find((x) => x[2].startsWith('Gita'))[3] === 'Not taken' && rows.find((x) => x[2].startsWith('Bala'))[13] === 1 && rows.find((x) => x[2].startsWith('Bala'))[14] === 42, rows.slice(0, 3));
    check('Topics: the whole group, then each finished student', book.Topics[0].length === again.topics.length + 2 && book.Topics[1][1] === 'Whole group' && book.Topics.length === 2 + 5, book.Topics.slice(0, 2));
    check('Questions: one row each, with options and the right one', book.Questions.length === 1 + again.questions.length && 'ABCD'.includes(book.Questions[1][12]), book.Questions.slice(0, 2));

    // ---- the administrator ----
    const all = (await get(`/all/tests/${test}`, ADMIN)).json;
    check('the administrator sees every student who took it', all.batch.name === 'Every student' && all.students.some((s) => s.name?.startsWith('Hari')) && all.students.some((s) => s.name?.startsWith('Anu')) && !all.students.some((s) => s.name?.startsWith('Gita')), all.students?.map((s) => s.name));
    check('and any one batch', (await get(`/${other}/tests/${test}`, ADMIN)).json.students.length === 1);
  } catch (e) { fails++; console.log('FAIL  the test stopped:', e.stack?.slice(0, 600)); }
  finally { try { await cleanup(); } catch (e) { fails++; console.log('FAIL  clean-up:', e.message); } }
  if (fails) process.exit(1);
  console.log('All passed');
})();
