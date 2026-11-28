// Reporting a problem with a question (R-15, RA-04) from the student app to the review queue (stack must be running):
//   node e2e/reports.e2e.js
// Temporary students, an author and a reviewer; a studio question made for the test and one sample question, which is put back. Cleans up.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 700)}`); };
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const psql = (svc, db, sql) => sh('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql]);
const auth = (sql) => psql('auth-service-db', 'auth_db', sql);
const quiz = (sql) => psql('quizpractice-service-db', 'quizpractice_db', sql);
const studioDb = (sql) => psql('author-editing-service-db', 'author_editing_db', sql);
const call = async (url, { method = 'GET', body, cookie, token } = {}) => {
  const r = await fetch(GW + url, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), setCookie: r.headers.getSetCookie?.() ?? [] };
};
const students = [], staff = [], items = [];
let sample = null;
async function student() {
  const mobile = `9${String(crypto.randomInt(0, 1e9)).padStart(9, '0')}`;
  const ch = await call('/v1/auth/otp', { method: 'POST', body: { destination: mobile, channel: 'sms' } });
  const code = (await call(`/v1/dev/last-otp?destination=${mobile}`)).json.code;
  const v = await call('/v1/auth/verify', { method: 'POST', body: { challengeId: ch.json.challengeId, code } });
  const cookie = v.setCookie.map((c) => c.split(';')[0]).join('; ');
  const id = auth(`select id from users where mobile like '%${mobile}'`);
  if (!id) throw new Error('could not create the throwaway student');
  students.push({ id, mobile });
  return { id, post: (u, body) => call(u, { method: 'POST', body, cookie }) };
}
const cleanup = () => {
  const list = items.map((i) => `'${i}'`).join(',');
  if (sample) { quiz(`update questions set active = true where id='${sample}'`); studioDb(`delete from question_reports where question_id='${sample}'`); }
  if (list) { quiz(`delete from session_answers where question_id in (select id from questions where external_id in (${list}))`); }
  for (const { id, mobile } of students) {
    quiz(['mistake_book', 'remedials', 'practice_sessions'].map((t) => `delete from ${t} where user_id='${id}'`).join('; '));
    studioDb(`delete from question_reports where reporter_id='${id}'`);
    auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'; delete from otp_codes where target like '%${mobile}'`);
  }
  if (list) { quiz(`delete from questions where external_id in (${list})`); studioDb(`delete from item_history where item_id in (${list}); delete from content_items where id in (${list})`); }
  for (const id of staff) auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'`);
};

(async () => {
  try {
    const stamp = `rep${Date.now().toString().slice(-7)}`;
    const login = async (email, password) => (await call('/api/auth/login', { method: 'POST', body: { email, password } })).json.accessToken;
    const ADMIN = await login(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
    const member = async (role) => {
      const password = `R!${crypto.randomBytes(9).toString('base64url')}7a`, email = `${role}.${stamp}@apti.local`;
      const r = await call('/api/auth/admin/users', { method: 'POST', token: ADMIN, body: { role, fullName: `${role} ${stamp}`, email, password } });
      staff.push(r.json.user.id);
      return login(email, password);
    };
    const AUTHOR = await member('content_author'), REVIEWER = await member('content_reviewer');
    const S = (p, token, method = 'GET', body) => call(`/api/author-editing${p}`, { token, method, body });
    const topic = 'squares-cubes';
    const data = { stem: `Report test ${stamp}: what is 31 squared?`, answer: 'A', level: 2, solution: '31 × 31 = 961.', hint: 'think of 30', pool: 'practice',
      options: [{ text: '961' }, { text: '901', careless: true }, { text: '62', careless: true }, { text: '931', careless: true }] };
    let r = await S('/items', AUTHOR, 'POST', { type: 'question', topicSlug: topic, data });
    const item = r.json.item.id; items.push(item);
    await S(`/items/${item}/submit`, AUTHOR, 'POST', {});
    r = await S(`/items/${item}/approve`, REVIEWER, 'POST', {});
    check('(set-up) a studio question is approved into practice', r.status === 200 && quiz(`select active from questions where external_id='${item}'`) === 't', r.json);
    const qid = quiz(`select id from questions where external_id='${item}'`);
    sample = quiz(`select id from questions where topic_slug='${topic}' and external_id is null and active order by id limit 1`);

    const pupils = [];
    for (let i = 0; i < 4; i++) {
      const s = await student();
      s.session = (await s.post('/v1/practice/sessions', { topicId: topic, count: 10 })).json.session?.id;
      // a session holds at most ten here: make sure the two questions under test are in it
      quiz(`update practice_sessions set question_ids = array['${qid}','${sample}']::uuid[] where id='${s.session}'`);
      pupils.push(s);
    }
    const [a, b, c, e] = pupils;
    const report = (s, q, reason = 'wrong_answer', note) => s.post(`/v1/practice/sessions/${s.session}/questions/${q}/report`, { reason, note });
    const active = (q) => quiz(`select active from questions where id='${q}'`);
    const openList = async () => (await S('/reports', REVIEWER)).json.questions.filter((x) => [qid, sample].includes(x.questionId));
    const entry = async (q) => (await openList()).find((x) => x.questionId === q);

    check('reporting needs a sign-in', (await call(`/v1/practice/sessions/${a.session}/questions/${qid}/report`, { method: 'POST', body: { reason: 'unclear' } })).status === 401);
    check('only a question the student was asked, with a known reason', (await report(a, crypto.randomUUID())).json.error === 'not_in_session' && (await report(a, qid, 'boring')).status === 400
      && (await b.post(`/v1/practice/sessions/${a.session}/questions/${qid}/report`, { reason: 'unclear' })).status === 404);
    r = await report(a, qid, 'other', 'The 4th option looks odd');
    check('a report is taken', r.status === 201 && r.json.received === true, r);
    await report(a, qid, 'wrong_answer', 'It should be D');
    let g = await entry(qid);
    check('the same student reporting again changes theirs, not the count', g.count === 1 && g.reports[0].reason === 'wrong_answer' && g.reports[0].note === 'It should be D' && !g.pulled, g);
    check('the reviewer sees the question as the student did', g.stem.includes(stamp) && g.options.length === 4 && g.correctKey === 'A' && g.itemId === item, g);
    check('only reviewers see reports', (await S('/reports', AUTHOR)).status === 403);
    await report(b, qid, 'unclear');
    check('two reports leave it in practice', active(qid) === 't' && (await entry(qid)).count === 2);
    await report(c, qid, 'wrong_answer');
    g = await entry(qid);
    const view = async () => (await S(`/items/${item}`, REVIEWER)).json;
    let v = await view();
    check('the third takes it away from students', active(qid) === 'f' && g.pulled === true && g.count === 3, g);
    check('and puts it in the review queue, flagged, with the change log saying why', v.item.status === 'in_review' && v.item.flags[0].code === 'REPORTED' && v.history.some((h) => h.action === 'reported') && (await S('/review-queue', REVIEWER)).json.items.some((i) => i.id === item), v.item);
    r = await S(`/reports/${qid}/resolve`, REVIEWER, 'POST', { action: 'dismiss' });
    check('a hidden studio question is decided on the item, not dismissed', r.status === 409 && r.json.code === 'DECIDE_ON_ITEM', r.json);
    r = await S(`/items/${item}/approve`, REVIEWER, 'POST', {});
    check('approving it again brings it back and closes the reports', r.status === 200 && active(qid) === 't' && !(await entry(qid)) && studioDb(`select distinct resolution from question_reports where question_id='${qid}'`) === 'approved_again', r.json);
    check('reports were counted per round: one new report does not take it down', (await report(a, qid)).status === 201 && active(qid) === 't');
    r = await S(`/reports/${qid}/resolve`, REVIEWER, 'POST', { action: 'dismiss' });
    check('"no problem found" closes an open report', r.status === 200 && !(await entry(qid)) && active(qid) === 't', r.json);

    // ---- a sample question (no studio item) ----
    await report(a, sample, 'missing_figure'); await report(b, sample, 'unclear'); await report(c, sample, 'wrong_answer');
    check('a sample question reported three times is switched off', active(sample) === 'f' && (await entry(sample)).pulled === true && (await entry(sample)).itemId === null);
    r = await S(`/reports/${sample}/resolve`, REVIEWER, 'POST', { action: 'dismiss' });
    check('nothing wrong: it comes back', r.status === 200 && active(sample) === 't' && !(await entry(sample)));
    await report(a, sample); await report(e, sample, 'unclear');
    r = await S(`/reports/${sample}/resolve`, REVIEWER, 'POST', { action: 'switch_off' });
    check('a reviewer can switch a sample off', r.status === 200 && active(sample) === 'f' && !(await entry(sample)));
    check('nothing left to decide', (await S(`/reports/${sample}/resolve`, REVIEWER, 'POST', { action: 'dismiss' })).status === 404);
    quiz(`update questions set active = true where id='${sample}'`);

    // ---- the studio is down ----
    sh('docker', ['compose', 'stop', 'author-editing-service']);
    r = await report(e, qid);
    check('if reports cannot be taken, the student is told to try again', r.status === 503 && r.json.error === 'report_failed', r);
  } finally {
    try { sh('docker', ['compose', 'start', 'author-editing-service']); } catch { /* already running */ }
    for (let i = 0; i < 30; i++) { try { if (studioDb('select 1') === '1') break; } catch { /* starting */ } }
    cleanup();
  }
  const left = [studioDb(`select count(*) from question_reports where reporter_id in (${students.map((s) => `'${s.id}'`).join(',') || "''"})`), sample ? quiz(`select active from questions where id='${sample}'`) : 't'].join();
  check('everything made for the test is gone, and the sample question is back', left === '0,t', left);
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { sh('docker', ['compose', 'start', 'author-editing-service']); cleanup(); } catch (x) { console.error(x); } process.exit(1); });
