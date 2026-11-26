// The baseline test through the student app's API (stack must be running):  node e2e/baseline.e2e.js
// Throwaway students take it; dropped connections and time running out are stood in for by moving their deadlines. Cleans up.
const path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 700)}`); };
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const psql = (svc, db, sql) => sh('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql]);
const db = (sql) => psql('assessment-service-db', 'assessment_db', sql);
const call = async (url, { method = 'GET', body, cookie } = {}) => {
  const r = await fetch(GW + url, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), setCookie: r.headers.getSetCookie?.() ?? [] };
};
const students = [];
async function student() {
  const mobile = `9${String(crypto.randomInt(0, 1e9)).padStart(9, '0')}`;
  const ch = await call('/v1/auth/otp', { method: 'POST', body: { destination: mobile, channel: 'sms' } });
  const code = (await call(`/v1/dev/last-otp?destination=${mobile}`)).json.code;
  const v = await call('/v1/auth/verify', { method: 'POST', body: { challengeId: ch.json.challengeId, code } });
  const cookie = v.setCookie.map((c) => c.split(';')[0]).join('; ');
  const id = psql('auth-service-db', 'auth_db', `select id from users where mobile like '%${mobile}'`);
  if (!id) throw new Error('could not create the throwaway student');
  students.push({ id, mobile });
  const get = (u) => call(u, { cookie });
  const send = (method) => (u, body) => call(u, { method, body, cookie });
  return { id, get, post: send('POST'), put: send('PUT') };
}
const cleanup = () => {
  for (const { id, mobile } of students) {
    db(`delete from attempts where user_id='${id}'`);
    psql('auth-service-db', 'auth_db', `delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'; delete from otp_codes where target like '%${mobile}'`);
  }
};
// Moves a part's clock back, as if `ago` seconds had passed since its time ended.
const expire = (userId, stage, ago) => db(`update attempt_parts p set deadline_at = now() - interval '${ago} seconds', started_at = now() - interval '${ago} seconds' - make_interval(secs => p.seconds_allowed)
  from attempts a where a.id = p.attempt_id and a.user_id = '${userId}' and p.stage = ${stage}`);
const waitFor = async (fn, ms = 45000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 1000)); } return false; };

(async () => {
  try {
    const bank = new Map(db('select id, correct_key, section, level from questions').split('\n').map((l) => { const [id, key, section, level] = l.split('|'); return [id, { key, section, level: Number(level) }]; }));
    const wrong = (id) => ['A', 'B', 'C', 'D'].find((k) => k !== bank.get(id).key);
    const A = 'device-aaaaaaaa', Bee = 'device-bbbbbbbb';
    const s = await student();
    const view = async (deviceId = A) => (await s.get(`/v1/baseline/attempt?deviceId=${deviceId}`)).json;
    const change = (q, optionKey, { at = Date.now(), flagged = false, seconds = 20 } = {}) => ({ questionId: q.id, optionKey, flagged, seconds, at });
    const save = (changes, { stage = 1, deviceId = A } = {}) => s.put('/v1/baseline/answers', { deviceId, stage, changes });

    // ---- before starting ----
    check('the test needs a sign-in', (await call('/v1/baseline')).status === 401 && (await call('/v1/baseline/start', { method: 'POST', body: { deviceId: A } })).status === 401);
    let r = await s.get('/v1/baseline');
    check('a new student: not started; 55 questions, 58 minutes, two parts', r.json.state === 'not_started' && r.json.plan.questions === 55 && r.json.plan.minutes === 58 && r.json.plan.parts.length === 2, r.json);
    r = await s.get(`/v1/baseline/attempt?deviceId=${A}`);
    check('nothing to open before starting', r.status === 404 && r.json.error === 'test_not_started', r);
    check('no result before finishing', (await s.get('/v1/baseline/result')).json.error === 'not_finished');

    // ---- part 1 ----
    r = await s.post('/v1/baseline/start', { deviceId: A });
    let v = r.json;
    const q = v.part?.questions ?? [];
    check('starting opens part 1: 26 questions, 26 minutes by the server\'s clock', r.status === 200 && v.status === 'in_progress' && v.part.stage === 1 && q.length === 26 && v.part.secondsAllowed === 1560
      && Math.abs((Date.parse(v.part.deadlineAt) - Date.parse(v.serverNow)) / 1000 - 1560) < 5, v);
    check('answers and solutions are never sent', !/"correct(Key)?"|"solution"|"mistake"|"level"|"topic(Slug|Code)"/.test(JSON.stringify(v)), JSON.stringify(v).slice(0, 300));
    check('questions come by section, numbered, with the passage', q.map((x) => x.no).join() === Array.from({ length: 26 }, (_, i) => i + 1).join() && q[0].sectionName === 'Foundations' && q.some((x) => x.context?.text), q.slice(0, 2));
    check('starting again changes nothing', (await s.post('/v1/baseline/start', { deviceId: A })).json.part.questions.map((x) => x.id).join() === q.map((x) => x.id).join());
    check('part 2 cannot start while part 1 is open', (await s.post('/v1/baseline/parts/2/start', { deviceId: A })).json.error === 'part_not_ready');

    // ---- saving as you go ----
    const t0 = Date.now();
    r = await save([change(q[0], bank.get(q[0].id).key, { at: t0 }), change(q[1], wrong(q[1].id), { at: t0, flagged: true, seconds: 33 })]);
    check('answers are saved one by one', r.status === 200 && r.json.saved.length === 2 && r.json.rejected.length === 0, r.json);
    v = await view();
    const mine = (id) => v.part.answers.find((a) => a.questionId === id);
    check('opening the page again shows them, with flags and time spent', v.part.answers.length === 2 && mine(q[1].id).flagged === true && mine(q[1].id).seconds === 33, v.part.answers);
    await save([change(q[1], bank.get(q[1].id).key, { at: t0 + 5, seconds: 40 })]);
    await save([change(q[1], wrong(q[1].id), { at: t0 - 5000, seconds: 5 })]);                 // an old change arriving late
    v = await view();
    check('the newest change wins, whatever order they arrive in', mine(q[1].id).optionKey === bank.get(q[1].id).key && mine(q[1].id).seconds === 40, mine(q[1].id));
    r = await save([{ questionId: crypto.randomUUID(), optionKey: 'A', flagged: false, seconds: 1, at: Date.now() }, change(q[2], 'E')]);
    check('a question or option that is not in the part is refused', r.json.saved.length === 0 && r.json.rejected.length === 2, r.json);
    check('an empty save is the heartbeat', (await save([])).json.serverNow !== undefined);

    // ---- two devices ----
    v = await view(Bee);
    check('a second device is told the test is open elsewhere', v.otherDevice === true, v.otherDevice);
    r = await save([change(q[2], 'A')], { deviceId: Bee });
    check('and cannot save', r.status === 409 && r.json.error === 'other_device', r);
    v = (await s.post('/v1/baseline/take', { deviceId: Bee })).json;
    check('"continue on this phone" moves the test', v.otherDevice === false && (await save([change(q[2], bank.get(q[2].id).key)], { deviceId: Bee })).status === 200, v);
    check('now the first device cannot save', (await save([change(q[3], 'A')])).json.error === 'other_device');
    db(`update attempts set device_seen_at = now() - interval '2 minutes' where user_id='${s.id}'`);
    check('a device that has gone quiet is replaced without asking', (await save([])).status === 200);

    // ---- do well in quantitative only, then lose the connection ----
    await save(q.map((x) => change(x, x.section === 'quant' ? bank.get(x.id).key : wrong(x.id), { seconds: 30 })));
    const answeredAt = Date.now();
    expire(s.id, 1, 120);                                             // the time ended two minutes ago
    const held = answeredAt - 150_000;                                // answered in time, still on the phone
    db(`update attempt_answers set client_at = ${answeredAt - 600_000} where attempt_id in (select id from attempts where user_id='${s.id}')`);
    r = await save([change(q[25], wrong(q[25].id), { at: held, flagged: true }), change(q[24], bank.get(q[24].id).key, { at: Date.now() })]);
    check('after reconnecting, an answer given in time is kept; one given after is not', r.status === 200 && r.json.saved.join() === q[25].id && r.json.rejected[0]?.reason === 'time_up', r.json);
    v = await view();
    check('the part ended by itself; part 2 waits to be started', v.status === 'between_parts' && v.closed.byTime === true && v.part === null && v.next.questions === 29 && v.next.minutes === 32, v);
    expire(s.id, 1, 700);
    r = await save([change(q[0], wrong(q[0].id), { at: Date.now() - 800_000 })]);
    check('more than ten minutes late is too late', r.json.rejected[0]?.reason === 'time_up', r.json);

    // ---- part 2 ----
    v = (await s.post('/v1/baseline/parts/2/start', { deviceId: A })).json;
    const q2 = v.part?.questions ?? [];
    check('part 2: 29 new questions, 32 minutes', v.part?.stage === 2 && q2.length === 29 && v.part.secondsAllowed === 1920 && q2.every((x) => !q.some((y) => y.id === x.id)), v);
    check('hard questions in the section done well, medium elsewhere', q2.every((x) => bank.get(x.id).level === (x.section === 'quant' ? 3 : 2)), q2.map((x) => [x.section, bank.get(x.id).level]));
    check('one data set with five questions and its table', q2.filter((x) => x.section === 'di').length === 5 && q2.filter((x) => x.section === 'di').every((x) => x.context?.table?.rows.length), q2.slice(-1));
    r = await save([change(q[0], 'A', { at: Date.now() - 800_000 })]);
    check('part 1 is closed for good once part 2 has begun', r.json.rejected.length === 1 && r.json.saved.length === 0, r.json);
    check('starting part 2 again changes nothing', (await s.post('/v1/baseline/parts/2/start', { deviceId: A })).json.part.questions.map((x) => x.id).join() === q2.map((x) => x.id).join());
    await save(q2.slice(0, 20).map((x) => change(x, bank.get(x.id).key, { seconds: 10 })), { stage: 2 });
    r = await s.post('/v1/baseline/parts/2/submit', { deviceId: A });
    check('submitting the last part finishes the test', r.status === 200 && r.json.status === 'finished', r.json);
    r = await save([change(q2[25], 'A', { at: Date.now() - 1000 })], { stage: 2 });
    check('nothing changes after submitting', r.json.rejected[0]?.reason === 'submitted', r.json);

    // ---- result (BT-04) ----
    const quant1 = q.filter((x) => x.section === 'quant').length;
    r = await s.get('/v1/baseline/result');
    const res = r.json, sec = (k) => res.sections.find((x) => x.key === k);
    check('the score counts all 55 questions', res.score.total === 55 && res.score.correct === quant1 + 20 && res.score.answered === 46 && res.score.percent === Math.round(((quant1 + 20) / 55) * 100), res.score);
    check('five sections, each with accuracy, typical time and target', res.sections.map((x) => x.total).join() === '15,15,10,10,5' && res.sections.every((x) => x.targetSeconds > 0) && sec('quant').correct >= quant1 && sec('di').correct === 0 && sec('di').medianSeconds === null, res.sections);
    check('time used, and the part that ran out of time', res.minutes >= 26 && res.allowedMinutes === 58 && res.timedOutParts.join() === '1', res);
    check('the result gives nothing away about the questions', !('items' in res) && !('targets' in res) && !/correctKey|solution/.test(JSON.stringify(res)));
    check('no second attempt', (await s.post('/v1/baseline/start', { deviceId: A })).json.status === 'finished' && db(`select count(*) from attempts where user_id='${s.id}'`) === '1');
    r = await s.get('/v1/baseline');
    check('the summary shows it is done', r.json.state === 'finished' && r.json.percent === res.score.percent, r.json);

    // ---- a student who never comes back ----
    const t = await student();
    await t.post('/v1/baseline/start', { deviceId: A });
    expire(t.id, 1, 30);
    const status = () => db(`select a.status || ' ' || coalesce(p.submitted_how,'open') from attempts a join attempt_parts p on p.attempt_id=a.id where a.user_id='${t.id}' order by p.stage desc limit 1`);
    check('an overdue part is ended without anyone opening the page', await waitFor(() => status() === 'in_progress time'), status());
    await t.post('/v1/baseline/parts/2/start', { deviceId: A });
    expire(t.id, 2, 30);
    check('and an overdue last part finishes the test with a result', await waitFor(() => status() === 'finished time'), status());
    r = await t.get('/v1/baseline/result');
    check('nothing answered: 0%, both parts timed out', r.json.score.percent === 0 && r.json.score.answered === 0 && r.json.timedOutParts.join() === '1,2', r.json);
  } finally { cleanup(); }
  const left = students.map((x) => db(`select count(*) from attempts where user_id='${x.id}'`) + psql('auth-service-db', 'auth_db', `select count(*) from users where id='${x.id}'`)).join();
  check('the throwaway students and their tests are gone', left === '00,00', left);
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); cleanup(); process.exit(1); });
