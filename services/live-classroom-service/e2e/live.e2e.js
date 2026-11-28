// The live classroom (R-22; LC-01, LC-02) through the gateway and the student app (stack must be running):  node e2e/live.e2e.js
// Throwaway trainers, students and batches. Time passing and a full room are stood in for in the database. Cleans up.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 700)}`); };
const psql = (svc, db, sql) => execFileSync('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql], { cwd: ROOT, encoding: 'utf8' }).trim();
const db = (sql) => psql('live-classroom-service-db', 'live_classroom_db', sql);
const auth = (sql) => psql('auth-service-db', 'auth_db', sql);
const call = async (url, { method = 'GET', body, token, cookie } = {}) => {
  const r = await fetch(GW + url, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), setCookie: r.headers.getSetCookie?.() ?? [] };
};
const staff = [], students = [], batches = [];
let ADMIN;
const cleanup = async () => {
  for (const id of staff) db(`delete from sessions where trainer_id='${id}'`);          // questions, people and votes go with them
  for (const { id, mobile } of students) auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'; delete from otp_codes where target like '%${mobile}'`);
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
  return { id, token, cookie, get: (u) => call(`/v1/live${u}`, { cookie }), join: (code) => call('/v1/live/join', { method: 'POST', body: { code }, cookie }), vote: (sid, no, optionKey) => call(`/v1/live/${sid}/vote`, { method: 'PUT', body: { no, optionKey }, cookie }) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 5000) => { const end = Date.now() + ms; while (Date.now() < end) { if (fn()) return true; await sleep(50); } return false; };
// A phone listening on the realtime channel: the version numbers it has heard.
async function listen(base, sid, cookie) {
  const stop = new AbortController(), heard = [];
  const r = await fetch(`${base}/v1/live/${sid}/events`, { headers: { cookie, accept: 'text/event-stream' }, signal: stop.signal });
  const out = { status: r.status, type: r.headers.get('content-type') ?? '', encoding: r.headers.get('content-encoding'), cache: r.headers.get('cache-control') ?? '', heard, over: false, close: () => stop.abort() };
  if (r.ok) (async () => { try { const text = new TextDecoder(); for await (const chunk of r.body) for (const m of text.decode(chunk).matchAll(/data: \{"v":(\d+)\}/g)) heard.push(Number(m[1])); } catch { /* closed */ } out.over = true; })();
  else out.body = await r.json().catch(() => ({}));
  return out;
}
const channels = [];

(async () => {
  try {
    const stamp = `liv${Date.now().toString().slice(-7)}`;
    const login = async (email, password) => (await call('/api/auth/login', { method: 'POST', body: { email, password } })).json.accessToken;
    ADMIN = await login(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
    const trainer = async (n) => {
      const password = `L!${crypto.randomBytes(9).toString('base64url')}7a`, email = `trainer${n}.${stamp}@apti.local`;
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
    const L = (p, method = 'GET', body, token = T1) => call(`/api/live-classroom${p}`, { method, body, token });
    const people = [];
    for (const [i, name] of ['Anu', 'Bala', 'Chitra', 'Dev', 'Esha'].entries()) {
      const s = await student();
      auth(`update users set batch_id='${i === 3 ? other : mine}', full_name='${name} ${stamp}', dob='2004-05-10', consent_status='not_required', onboarded_at=now() where id='${s.id}'`);
      people.push(s);
    }
    const [anu, bala, chitra, dev, esha] = people;

    // ---- opening a session ----
    const bank = (await L('/question-bank')).json;
    const topic = bank.topics.find((t) => t.questions >= 3);
    check('the question bank lists topics with practice questions', !!topic?.name && bank.maxQuestions === 30, bank);
    const listed = (await L(`/question-bank/${topic.slug}`)).json.questions;
    check('its questions come without saying which answer is right', listed.length >= 3 && listed.every((q) => q.correctKey === undefined && q.options.every((o) => Object.keys(o).join() === 'key,text')), listed[0]);
    const ids = listed.slice(0, 3).map((q) => q.id);
    check('a student cannot run a class', !!anu.token && (await Promise.all([L('/sessions', 'GET', undefined, anu.token), L('/question-bank', 'GET', undefined, anu.token), L('/sessions', 'POST', { batchId: mine, questionIds: ids }, anu.token)])).every((r) => r.status === 403));
    check('without a sign-in, nothing', (await call('/api/live-classroom/sessions')).status === 401 && (await call('/v1/live/join', { method: 'POST', body: { code: '123456' } })).status === 401);
    check('a trainer opens classes for their own batches only', (await L('/sessions', 'POST', { batchId: other, questionIds: ids })).json.code === 'NOT_YOUR_BATCH');
    check('a session needs real questions', (await L('/sessions', 'POST', { batchId: mine, questionIds: [] })).status === 400 && (await L('/sessions', 'POST', { batchId: mine, questionIds: [crypto.randomUUID()] })).json.code === 'QUESTION_GONE');
    const made = await L('/sessions', 'POST', { batchId: mine, questionIds: ids });
    const S = made.json, sid = S.id, code = S.code;
    check('it opens with a 6-digit code, a join address and a QR picture', made.status === 201 && /^\d{6}$/.test(code) && S.joinUrl.endsWith(`/live?code=${code}`) && S.qr.startsWith('<svg') && S.stage === 'lobby' && S.questions.length === 3 && S.capacity === 150, [made.status, S]);
    check('titled by its topic, with no answers in it', S.title === topic.name && !JSON.stringify({ ...S, qr: '' }).includes('correctKey'), S.title);
    check('another trainer does not see it; the administrator does', (await L(`/sessions/${sid}`, 'GET', undefined, T2)).status === 404 && (await L(`/sessions/${sid}/end`, 'POST', {}, T2)).status === 404 && (await L(`/sessions/${sid}`, 'GET', undefined, ADMIN)).status === 200 && !(await L('/sessions', 'GET', undefined, T2)).json.sessions.some((x) => x.id === sid));

    // ---- joining ----
    const wrongCode = code === '000000' ? '000001' : '000000';
    const bad = await anu.join(wrongCode);
    check('a wrong code finds nothing', bad.status === 404 && bad.json.error === 'code_not_found', bad.json);
    const away = await dev.join(code);
    check('another batch is turned away', away.status === 403 && away.json.error === 'other_batch' && away.json.message.includes(`${stamp} A`), away.json);
    check('a class not joined cannot be read, voted in or listened to', (await anu.get(`/${sid}`)).json.error === 'not_joined' && (await anu.vote(sid, 1, 'A')).status === 404 && (await listen(GW, sid, anu.cookie)).status === 404);
    const joined = await anu.join(`${code.slice(0, 3)} ${code.slice(3)}`);
    check('the code joins, spaces and all, and joining again is harmless', joined.status === 200 && joined.json.sessionId === sid && (await anu.join(code)).json.sessionId === sid && (await L(`/sessions/${sid}`)).json.joined === 1, joined.json);
    let v = (await anu.get(`/${sid}`)).json;
    check('the student waits in the lobby', v.stage === 'lobby' && v.question === null && v.joinedLate === null && v.trainerName.startsWith('Trainer 1') && v.batchName.includes(stamp), v);

    // ---- the realtime channel, straight and through the student app ----
    const direct = await listen(GW, sid, anu.cookie), viaApp = await listen('http://localhost:13000', sid, anu.cookie);
    channels.push(direct, viaApp);
    check('the channel opens and says where things stand', direct.status === 200 && direct.type.startsWith('text/event-stream') && (await until(() => direct.heard.length >= 1 && viaApp.heard.length >= 1)), [direct, viaApp]);
    check('the app passes it on unheld and uncompressed', viaApp.type.startsWith('text/event-stream') && !viaApp.encoding && viaApp.cache.includes('no-transform'), viaApp);

    await bala.join(code);
    const third = await listen('http://localhost:13000', sid, bala.cookie);
    const connected = async () => (await L(`/sessions/${sid}`)).json.connected;
    const two = await connected();
    third.close();
    let after = two; for (let i = 0; i < 40 && after !== 1; i++) { await sleep(100); after = await connected(); }
    check('a phone that goes is let go of all the way through', two === 2 && after === 1, [two, after]);
    db(`delete from participants where session_id='${sid}' and user_id='${bala.id}'`);

    // ---- a question ----
    const started = Date.now();
    const shown = await L(`/sessions/${sid}/show`, 'POST', { no: 1 });
    check('the trainer shows a question', shown.status === 200 && shown.json.stage === 'voting' && shown.json.current.no === 1, shown.json);
    check('phones hear of it within a second, both ways', (await until(() => direct.heard.at(-1) === shown.json.version && viaApp.heard.at(-1) === shown.json.version, 1000)), [direct.heard, viaApp.heard, shown.json.version, Date.now() - started]);
    v = (await anu.get(`/${sid}`)).json;
    check('the phone gets the question and options, nothing that gives it away', v.stage === 'voting' && v.question.stem && v.question.options.length >= 4 && v.question.correctKey === undefined && v.question.chart === undefined && v.question.options.every((o) => Object.keys(o).join() === 'key,text'), v.question);
    const key = db(`select correct_key from session_questions where session_id='${sid}' and no=1`);
    const wrong = ['A', 'B', 'C', 'D'].find((k) => k !== key);
    check('a vote is received, and can be changed while voting is open', (await anu.vote(sid, 1, wrong)).json.received === true && (await anu.vote(sid, 1, key)).status === 200 && (await anu.get(`/${sid}`)).json.question.myVote === key);
    check('only for the question on screen, and only its options', (await anu.vote(sid, 2, 'A')).json.error === 'voting_closed' && (await anu.vote(sid, 1, 'F')).status === 400);
    let t = (await L(`/sessions/${sid}`)).json;
    check('the trainer sees the count of answers, not the answers', t.current.answered === 1 && t.current.chart === undefined && t.current.correctKey === undefined && !JSON.stringify({ ...t, qr: '' }).includes('"count"'), t.current);
    await bala.join(code);
    check('joining during the first question misses nothing', (await bala.get(`/${sid}`)).json.joinedLate === null);
    await bala.vote(sid, 1, wrong);
    await L(`/sessions/${sid}/close`, 'POST', {});
    check('closed: no more votes', (await anu.vote(sid, 1, wrong)).json.error === 'voting_closed' && (await anu.get(`/${sid}`)).json.stage === 'closed');
    check('and still no chart', (await anu.get(`/${sid}`)).json.question.chart === undefined && (await L(`/sessions/${sid}`)).json.current.chart === undefined);
    const rev = await L(`/sessions/${sid}/reveal`, 'POST', {});
    v = (await anu.get(`/${sid}`)).json;
    check('shown: the right answer and each option’s share, to both', rev.json.current.correctKey === key && v.question.correctKey === key && v.question.myVote === key && v.question.chart.find((c) => c.key === key).percent === 50 && v.question.chart.find((c) => c.key === wrong).count === 1 && rev.json.current.chart.reduce((a, c) => a + c.count, 0) === 2, [rev.json.current, v.question]);
    check('a revealed question is not asked again', (await L(`/sessions/${sid}/show`, 'POST', { no: 1 })).json.code === 'ALREADY_REVEALED');

    // ---- a timer, and someone joining late ----
    const timed = await L(`/sessions/${sid}/show`, 'POST', { no: 2, seconds: 60 });
    const secondsLeft = (Date.parse(timed.json.current.closesAt) - Date.parse(timed.json.serverNow)) / 1000;
    check('a timed question says when it closes', secondsLeft > 55 && secondsLeft <= 60, secondsLeft);
    await chitra.join(code);
    check('a late joiner is told what they missed', JSON.stringify((await chitra.get(`/${sid}`)).json.joinedLate) === '{"during":2,"missed":1}', (await chitra.get(`/${sid}`)).json);
    db(`update sessions set closes_at = now() - interval '1 second' where id='${sid}'`);
    check('a vote just as the time ends still counts', (await chitra.vote(sid, 2, 'A')).status === 200);
    db(`update sessions set closes_at = now() - interval '5 seconds' where id='${sid}'`);
    check('after it, voting is closed without anyone saying so', (await anu.vote(sid, 2, 'A')).json.error === 'voting_closed' && (await anu.get(`/${sid}`)).json.stage === 'closed' && (await L(`/sessions/${sid}`)).json.stage === 'closed');
    const again = await L(`/sessions/${sid}/show`, 'POST', { no: 2 });
    check('a closed, unrevealed question can be asked again, keeping votes', again.json.stage === 'voting' && again.json.current.answered === 1 && (await anu.vote(sid, 2, 'B')).status === 200, again.json.current);

    // ---- a full room, and a trainer whose screen has gone ----
    db(`insert into participants (session_id, user_id) select '${sid}', gen_random_uuid() from generate_series(1, 147)`);
    const full = await esha.join(code);
    check('the 151st phone is told the class is full', full.status === 409 && full.json.error === 'session_full' && full.json.message.includes('150') && full.json.message.includes('Trainer 1'), full.json);
    check('those already in can come back', (await anu.join(code)).status === 200);
    db(`delete from participants where session_id='${sid}' and name is null`);
    db(`update sessions set trainer_seen_at = now() - interval '100 seconds' where id='${sid}'`);
    check('phones are told when the trainer’s screen has gone', (await anu.get(`/${sid}`)).json.trainerAway === true);
    await L(`/sessions/${sid}`);
    check('and that it is back', (await anu.get(`/${sid}`)).json.trainerAway === false);

    // ---- ending ----
    const ended = await L(`/sessions/${sid}/end`, 'POST', {});
    check('the trainer ends the class and phones hear of it', ended.json.status === 'ended' && ended.json.code === null && ended.json.qr === null && (await until(() => direct.heard.at(-1) === ended.json.version && viaApp.heard.at(-1) === ended.json.version, 1500)), [ended.json.version, direct.heard, viaApp.heard]);
    v = (await anu.get(`/${sid}`)).json;
    check('the student sees it has ended', v.status === 'ended' && v.question === null && !!v.endedAt, v);
    const late = await esha.join(code);
    check('the code now says who ended it, and when', late.status === 410 && late.json.error === 'session_ended' && /Trainer 1 .* ended the session at \d{1,2}:\d{2}\s?[ap]m\./i.test(late.json.message), late.json);
    check('nothing more can be done with it', (await anu.vote(sid, 2, 'A')).json.error === 'session_ended' && (await L(`/sessions/${sid}/show`, 'POST', { no: 3 })).json.code === 'SESSION_ENDED');
    const old = (await L('/sessions', 'POST', { batchId: mine, questionIds: ids.slice(0, 1) })).json;
    check('a new session has a new code', old.code && old.code !== code);
    db(`update sessions set created_at = now() - interval '7 hours' where id='${old.id}'`);
    check('one nobody ends is ended after six hours', (await L('/sessions')).json.sessions.find((x) => x.id === old.id).status === 'ended');
    for (let i = 0; i < 5; i++) await L('/sessions', 'POST', { batchId: mine, questionIds: ids.slice(0, 1) });
    check('a trainer cannot pile up open sessions', (await L('/sessions', 'POST', { batchId: mine, questionIds: ids.slice(0, 1) })).json.code === 'TOO_MANY_OPEN');
  } catch (e) { fails++; console.log('FAIL  the test stopped:', e.stack?.slice(0, 600)); }
  finally { for (const c of channels) c.close(); try { await cleanup(); } catch (e) { fails++; console.log('FAIL  clean-up:', e.message); } }
  console.log(fails ? `${fails} failed` : 'All passed');
  if (fails) process.exit(1);
})();
