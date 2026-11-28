// Taking a staff test (R-18; AS-04, AS-05) through the student app's API (stack must be running):  node e2e/exam.e2e.js
// Throwaway trainer, students and batch. Time passing and lost connections are stood in for by moving clocks in the database.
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
  return { id, get: (u) => call(`/v1/tests${u}`, { cookie }), post: (u, body) => call(`/v1/tests${u}`, { method: 'POST', body, cookie }), put: (u, body) => call(`/v1/tests${u}`, { method: 'PUT', body, cookie }) };
}
const keys = () => new Map(db('select id, correct_key from questions').split('\n').map((l) => l.split('|')));
const waitFor = async (fn, ms = 45000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 1000)); } return false; };
// Moves a part back in time, as if it had ended `ago` seconds ago; the phone was last heard from `heard` seconds before that end (negative: after it).
const expire = (userId, testId, stage, ago, heard = 30) => db(
  `update attempt_parts p set deadline_at = now() - interval '${ago} seconds', started_at = now() - interval '${ago + 600} seconds' from attempts a where a.id = p.attempt_id and a.user_id='${userId}' and a.test_id='${testId}' and p.stage=${stage};
   update attempts set device_seen_at = now() - interval '${ago} seconds' - interval '${heard} seconds' where user_id='${userId}' and test_id='${testId}'`);

(async () => {
  try {
    const stamp = `exm${Date.now().toString().slice(-7)}`;
    const login = async (email, password) => (await call('/api/auth/login', { method: 'POST', body: { email, password } })).json.accessToken;
    ADMIN = await login(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
    const password = `E!${crypto.randomBytes(9).toString('base64url')}7a`, email = `trainer.${stamp}@apti.local`;
    const made = await call('/api/auth/admin/users', { method: 'POST', token: ADMIN, body: { role: 'trainer', fullName: `Trainer ${stamp}`, email, password } });
    staff.push(made.json.user.id);
    const TRAINER = await login(email, password);
    const colleges = (await call('/api/auth/admin/colleges', { token: ADMIN })).json.colleges;
    for (const name of [`${stamp} A`, `${stamp} B`]) batches.push((await call(`/api/auth/admin/colleges/${colleges[0].id}/batches`, { method: 'POST', token: ADMIN, body: { name } })).json.batch.id);
    const [mineBatch, otherBatch] = batches;
    await call(`/api/auth/admin/batches/${mineBatch}/trainers`, { method: 'POST', token: ADMIN, body: { userId: staff[0] } });

    const T = async (p, method = 'GET', body, token = TRAINER) => call(`/api/assessment/tests${p}`, { method, body, token });
    const publish = async (body) => { const r = await T('', 'POST', body); tests.push(r.json.id); await T(`/${r.json.id}/publish`, 'POST'); return r.json.id; };
    const mock = await publish({ type: 'company_mock', company: 'TCS', negative: 0.25 });
    const clocked = await publish({ type: 'full_mock', timing: 'total', minutes: 30, title: `Whole clock ${stamp}` });
    const have = (await T('/options')).json.topics.find((t) => t.slug === 'percentages').questions[2];
    const topicTest = await publish({ type: 'topic', topicSlug: 'percentages', sections: [{ name: 'Percentages', topics: ['percentages'], questions: have, levels: { 2: have } }] });

    const s = await student(), mate = await student(), late = await student();
    auth(`update users set batch_id='${mineBatch}' where id='${mate.id}'`);
    const listed = async (who) => (await who.get('')).json.tests ?? [];

    // ---- opening a test ----
    check('a test needs a sign-in', (await call('/v1/tests')).status === 401);
    check('before it is opened a student sees only topic tests', !(await listed(s)).some((t) => t.id === mock) && (await listed(s)).some((t) => t.id === topicTest && t.state === 'open'));
    check('and cannot open it by its address', (await s.get(`/${mock}`)).status === 404 && (await s.post(`/${mock}/start`, { deviceId: 'device-e2e-one' })).status === 404);
    check('a trainer cannot open a test to everyone', (await T(`/${mock}/openings`, 'POST', {})).status === 403);
    check('nor to a batch that is not theirs', (await T(`/${mock}/openings`, 'POST', { batchId: otherBatch })).json.code === 'NOT_YOUR_BATCH');
    const forBatch = await T(`/${clocked}/openings`, 'POST', { batchId: mineBatch });
    check('they can open it to their own', forBatch.status === 201, forBatch);
    check('only that batch sees it', (await listed(mate)).some((t) => t.id === clocked) && !(await listed(s)).some((t) => t.id === clocked));
    check('a window must end after it starts, and in the future', (await T(`/${mock}/openings`, 'POST', { closesAt: new Date(Date.now() - 1000).toISOString() }, ADMIN)).status === 422);
    await T(`/${clocked}/openings/${forBatch.json.id}`, 'DELETE');
    check('withdrawn, it is gone from the list', !(await listed(mate)).some((t) => t.id === clocked));

    const soon = await T(`/${mock}/openings`, 'POST', { opensAt: new Date(Date.now() + 3600_000).toISOString(), closesAt: new Date(Date.now() + 7200_000).toISOString() }, ADMIN);
    check('a window still to come is shown, with its times', (await listed(s)).some((t) => t.id === mock && t.state === 'upcoming' && t.opensAt && t.closesAt), await listed(s));
    check('and cannot be started yet', (await s.post(`/${mock}/start`, { deviceId: 'device-e2e-one' })).json.error === 'not_open_yet');
    await T(`/${mock}/openings/${soon.json.id}`, 'DELETE', undefined, ADMIN);
    const open = await T(`/${mock}/openings`, 'POST', { closesAt: new Date(Date.now() + 3600_000).toISOString() }, ADMIN);

    // ---- before starting ----
    const intro = (await s.get(`/${mock}`)).json;
    check('the introduction: sections with their times, the mark rule and the time there is', intro.state === 'open' && intro.sections.map((x) => `${x.questions}/${x.minutes}`).join() === '8/10,6/8,6/8' && intro.negative === 0.25 && intro.secondsIfStartedNow === 26 * 60, intro);

    // ---- section 1 ----
    const A = 'device-e2e-one', Bee = 'device-e2e-two';
    let r = await s.post(`/${mock}/start`, { deviceId: A });
    let v = r.json;
    check('start: section 1 of 3, 8 questions, ten minutes, no shortening', r.status === 200 && v.parts === 3 && v.part?.stage === 1 && v.part.title === 'Numerical Ability' && v.part.questions.length === 8 && v.part.secondsAllowed === 600 && v.shortened === null, r);
    check('no answer is sent to the phone', !/correctKey|correct_key|solution/.test(JSON.stringify(v)));
    check('starting again carries on, same paper', (await s.post(`/${mock}/start`, { deviceId: A })).json.part.questions.map((q) => q.id).join() === v.part.questions.map((q) => q.id).join());
    const K = keys();
    const change = (q, optionKey, extra = {}) => ({ questionId: q.id, optionKey, flagged: false, seconds: 20, at: Date.now(), ...extra });
    const wrong = (id) => ['A', 'B', 'C', 'D'].find((k) => k !== K.get(id));
    const q1 = v.part.questions;
    // 4 right, 2 wrong, 2 left.
    r = await s.put(`/${mock}/answers`, { deviceId: A, stage: 1, changes: [...q1.slice(0, 4).map((q) => change(q, K.get(q.id))), ...q1.slice(4, 6).map((q) => change(q, wrong(q.id), { flagged: true }))] });
    check('answers are saved as they are given', r.status === 200 && r.json.saved.length === 6 && !r.json.rejected.length, r);
    v = (await s.get(`/${mock}/attempt?deviceId=${A}`)).json;
    check('a refresh brings them back, flags and all', v.part.answers.length === 6 && v.part.answers.filter((a) => a.flagged).length === 2);
    check('a second device is told, and cannot save', (await s.get(`/${mock}/attempt?deviceId=${Bee}`)).json.otherDevice === true && (await s.put(`/${mock}/answers`, { deviceId: Bee, stage: 1, changes: [] })).json.error === 'other_device');
    check('section 2 cannot be saved to before it starts', (await s.put(`/${mock}/answers`, { deviceId: A, stage: 2, changes: [] })).json.error === 'part_not_found');
    r = await s.post(`/${mock}/parts/1/submit`, { deviceId: A });
    v = r.json;
    check('submitting section 1 starts section 2 at once', v.status === 'in_progress' && v.part?.stage === 2 && v.part.questions.length === 6 && v.part.secondsAllowed === 480, r);
    r = await s.put(`/${mock}/answers`, { deviceId: A, stage: 1, changes: [change(q1[7], K.get(q1[7].id))] });
    check('there is no going back', r.json.rejected?.[0]?.reason === 'submitted' && r.json.partClosed === true, r);

    // ---- section 2: the connection is lost and the time runs out ----
    const q2 = v.part.questions;
    const heldAt = Date.now() - 5 * 60_000;
    expire(s.id, mock, 2, 120);                                  // ended two minutes ago; the phone silent since before
    r = await s.put(`/${mock}/answers`, { deviceId: A, stage: 2, changes: [...q2.slice(0, 3).map((q) => change(q, K.get(q.id), { at: heldAt })), change(q2[3], K.get(q2[3].id))] });
    check('answers given in time and held on the phone count', r.json.saved?.length === 3, r);
    check('one chosen after the end does not', r.json.rejected?.[0]?.reason === 'time_up' && r.json.rejected[0].questionId === q2[3].id, r);
    v = (await s.get(`/${mock}/attempt?deviceId=${A}`)).json;
    check('the next section starts when the phone is back', v.part?.stage === 3 && v.part.title === 'Reasoning Ability', v);
    r = await s.put(`/${mock}/answers`, { deviceId: A, stage: 2, changes: [change(q2[4], K.get(q2[4].id), { at: heldAt })] });
    check('once the phone has been in touch, nothing more is added to a section that ended', r.json.rejected?.[0]?.reason === 'time_up', r);

    // ---- section 3: the student never comes back ----
    await s.put(`/${mock}/answers`, { deviceId: A, stage: 3, changes: [change(v.part.questions[0], K.get(v.part.questions[0].id)), change(v.part.questions[1], wrong(v.part.questions[1].id))] });
    expire(s.id, mock, 3, 5);
    check('the test is submitted by itself when its time is over', await waitFor(() => db(`select status from attempts where user_id='${s.id}' and test_id='${mock}'`) === 'finished'));
    const res = (await s.get(`/${mock}/result`)).json;
    // right: 4 + 3 + 1 = 8; wrong: 2 + 0 + 1 = 3; 20 questions
    check('marks take a quarter off for each wrong answer', res.score?.correct === 8 && res.score.wrong === 3 && res.score.unanswered === 9 && res.score.marks === 7.25 && res.score.outOf === 20 && res.score.percent === 36, res.score);
    check('section by section, saying which ran out of time', res.sections.map((x) => x.marks).join() === '3.5,3,0.75' && res.timedOut.join() === 'Verbal Ability,Reasoning Ability', res);
    check('the result carries no questions or answers yet', !res.items && !/correctKey/.test(JSON.stringify(res)));
    r = await s.post(`/${mock}/start`, { deviceId: A });
    check('one attempt: starting again shows it is finished', r.json.status === 'finished' && !r.json.part, r);
    check('and it moves to past results', (await listed(s)).some((t) => t.id === mock && t.state === 'finished' && t.percent === 36));

    // ---- the window closes first (L15-S3, S4) ----
    await T(`/${mock}/openings/${open.json.id}`, 'DELETE', undefined, ADMIN);
    check('a student who never started no longer sees it', !(await listed(late)).some((t) => t.id === mock));
    await T(`/${clocked}/openings`, 'POST', { closesAt: new Date(Date.now() + 120_000).toISOString() }, ADMIN);
    const info = (await late.get(`/${clocked}`)).json;
    check('starting late: the introduction says how long there really is', info.secondsIfStartedNow <= 120 && info.secondsIfStartedNow > 90 && info.minutes === 30, info);
    v = (await late.post(`/${clocked}/start`, { deviceId: A })).json;
    check('the clock stops when the window closes', v.parts === 1 && v.part.questions.length === 55 && v.part.secondsAllowed <= 120 && v.shortened?.fullSeconds === 1800 && Math.abs(Date.parse(v.part.deadlineAt) - Date.parse(v.closesAt)) < 1000, v.shortened);
    check('with one clock, every section is open together', new Set(v.part.questions.map((q) => q.section)).size === 5);
    await late.put(`/${clocked}/answers`, { deviceId: A, stage: 1, changes: [change(v.part.questions[0], K.get(v.part.questions[0].id))] });
    expire(late.id, clocked, 1, 30, -10);                        // ended 30 s ago; the phone was heard from since
    db(`update test_openings set opens_at = now() - interval '1 hour', closes_at = now() - interval '30 seconds' where test_id='${clocked}' and withdrawn_at is null`);
    r = await late.put(`/${clocked}/answers`, { deviceId: A, stage: 1, changes: [change(v.part.questions[1], K.get(v.part.questions[1].id))] });
    check('an answer chosen after the window closed is not counted', r.json.rejected?.[0]?.reason === 'time_up', r);
    check('what was saved in time counts', (await late.get(`/${clocked}/result`)).json.score?.correct === 1);
    check('someone arriving after it closed is told so', (await mate.get(`/${clocked}`)).json.state === 'missed' && (await mate.post(`/${clocked}/start`, { deviceId: A })).json.error === 'window_closed');

    // ---- a topic test, and the final without a baseline ----
    v = (await mate.post(`/${topicTest}/start`, { deviceId: A })).json;
    check('a topic test can be taken at any time', v.part?.questions.length === have, v);
    r = await mate.post(`/${topicTest}/parts/1/submit`, { deviceId: A });
    check('submitted by the student, it is marked', r.json.status === 'finished' && (await mate.get(`/${topicTest}/result`)).json.score.unanswered === have, r);
    const final = await publish({ type: 'final' });
    await T(`/${final}/openings`, 'POST', {}, ADMIN);
    check('the final test waits for the baseline', (await mate.get(`/${final}`)).json.needsBaseline === true && (await mate.post(`/${final}/start`, { deviceId: A })).json.error === 'baseline_not_finished');
    check('the baseline is untouched by all this', db(`select count(*) from attempts where kind='baseline' and user_id='${s.id}'`) === '0');
  } catch (e) { fails++; console.log('FAIL  the test stopped:', e.stack?.slice(0, 600)); }
  finally { try { await cleanup(); } catch (e) { fails++; console.log('FAIL  clean-up:', e.message); } }
  if (fails) process.exit(1);
  console.log('All passed');
})();
