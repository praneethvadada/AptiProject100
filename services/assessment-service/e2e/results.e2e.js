// Results, analysis and solutions (R-19; AS-06) and learning gain, through the student app's API (stack must be running):
//   node e2e/results.e2e.js
// Throwaway students and tests. Windows closing are stood in for by moving their times in the database.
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
    psql('analyticsprogress-service-db', 'analyticsprogress_db', ['topic_progress', 'answer_log', 'activity', 'streaks', 'daily_plans', 'plans', 'topic_reviews'].map((t) => `delete from ${t} where user_id='${id}'`).join('; '));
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
  return { id, v1: (u, method, body) => call(`/v1${u}`, { method, body, cookie }), get: (u) => call(`/v1/tests${u}`, { cookie }), post: (u, body) => call(`/v1/tests${u}`, { method: 'POST', body, cookie }), put: (u, body) => call(`/v1/tests${u}`, { method: 'PUT', body, cookie }) };
}
const keys = () => new Map(db('select id, correct_key from questions').split('\n').map((l) => l.split('|')));
const waitFor = async (fn, ms = 45000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 1000)); } return false; };
// Moves a part back in time, as if it had ended `ago` seconds ago; the phone was last heard from `heard` seconds before that end (negative: after it).
const expire = (userId, testId, stage, ago, heard = 30) => db(
  `update attempt_parts p set deadline_at = now() - interval '${ago} seconds', started_at = now() - interval '${ago + 600} seconds' from attempts a where a.id = p.attempt_id and a.user_id='${userId}' and a.test_id='${testId}' and p.stage=${stage};
   update attempts set device_seen_at = now() - interval '${ago} seconds' - interval '${heard} seconds' where user_id='${userId}' and test_id='${testId}'`);

(async () => {
  try {
    const stamp = `res${Date.now().toString().slice(-7)}`;
    ADMIN = (await call('/api/auth/login', { method: 'POST', body: { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD } })).json.accessToken;
    const T = async (p, method = 'GET', body) => call(`/api/assessment/tests${p}`, { method, body, token: ADMIN });
    const publish = async (body) => { const r = await T('', 'POST', body); tests.push(r.json.id); await T(`/${r.json.id}/publish`, 'POST'); return r.json.id; };
    const openFor = async (id, minutes) => (await T(`/${id}/openings`, 'POST', minutes ? { closesAt: new Date(Date.now() + minutes * 60_000).toISOString() } : {})).json.id;
    const closed = (id, ago) => db(`update test_openings set opens_at = now() - interval '2 hours', closes_at = now() - interval '${ago} minutes' where test_id='${id}' and withdrawn_at is null`);
    const A = 'device-e2e-res';
    const change = (q, optionKey, seconds = 20) => ({ questionId: q.id, optionKey, flagged: false, seconds, at: Date.now() });
    const K = keys();
    const wrong = (id) => ['A', 'B', 'C', 'D'].find((k) => k !== K.get(id));

    const mock = await publish({ type: 'company_mock', company: 'TCS', title: `Results ${stamp}` });
    await openFor(mock, 60);
    const s = await student(), other = await student();

    // ---- one student takes the mock: section 1 half right and slow, the rest wrong or empty ----
    let v = (await s.post(`/${mock}/start`, { deviceId: A })).json;
    const one = v.part.questions;
    await s.put(`/${mock}/answers`, { deviceId: A, stage: 1, changes: [...one.slice(0, 4).map((q) => change(q, K.get(q.id), 30)), ...one.slice(4, 6).map((q) => change(q, wrong(q.id), 200))] });
    v = (await s.post(`/${mock}/parts/1/submit`, { deviceId: A })).json;
    const two = v.part.questions;
    await s.put(`/${mock}/answers`, { deviceId: A, stage: 2, changes: two.slice(0, 2).map((q) => change(q, wrong(q.id), 500)) });
    await s.post(`/${mock}/parts/2/submit`, { deviceId: A });
    await s.post(`/${mock}/parts/3/submit`, { deviceId: A });

    check('no result before finishing', (await other.get(`/${mock}/result`)).json.error === 'not_finished');
    let r = (await s.get(`/${mock}/result`)).json;
    check('accuracy is of the questions answered, speed against the target', r.score?.correct === 4 && r.accuracyPercent === 50 && r.medianSeconds === 115 && r.targetSeconds > 0 && r.withinTarget === 4, r);
    check('each section has its accuracy and typical time', r.sections.map((x) => `${x.correct}/${x.total}:${x.accuracyPercent}`).join() === '4/8:67,0/6:0,0/6:null' && r.sections[1].slow === true && r.sections[2].medianSeconds === null, r.sections);
    check('topics are named, weakest first, and add up to the paper', r.topics.every((t) => t.topic.name && t.topic.id) && r.topics.reduce((n, t) => n + t.total, 0) === 20 && r.topics.every((t, i) => !i || t.correct / t.total >= r.topics[i - 1].correct / r.topics[i - 1].total), r.topics.slice(0, 5));
    check('and says which to work on', r.workOn.length === 3 && r.workOn.every((w) => w.topic.name) && r.workOn.every((w) => { const t = r.topics.find((x) => x.topic.id === w.topic.id); return t.correct / t.total < 0.6 || t.slow; }), r.workOn);
    const closes = Date.parse(db(`select to_char(closes_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from test_openings where test_id='${mock}'`));
    check('solutions are shut while the window is open, and say when they open: ten minutes after it closes', r.solutions.open === false && r.solutions.reason === 'window' && Math.abs(Date.parse(r.solutions.opensAt) - closes - 600_000) < 2000, r.solutions);
    check('the result gives nothing away', !/correctKey|yourKey|solution"/.test(JSON.stringify(r)));
    let sol = await s.get(`/${mock}/solutions`);
    check('and asking for them is refused', sol.status === 409 && sol.json.error === 'solutions_not_open', sol);

    // ---- someone is still writing when the window has closed ----
    await other.post(`/${mock}/start`, { deviceId: A });
    closed(mock, 20);
    check('while anyone is still writing they stay shut', (await s.get(`/${mock}/result`)).json.solutions.reason === 'still_writing');
    await other.post(`/${mock}/parts/1/submit`, { deviceId: A }); await other.post(`/${mock}/parts/2/submit`, { deviceId: A }); await other.post(`/${mock}/parts/3/submit`, { deviceId: A });
    // The other student's last parts were cut short by the closed window, "by time", at the moment they started.
    db(`update attempt_parts p set deadline_at = now() - interval '20 minutes' from attempts a where a.id = p.attempt_id and a.test_id='${mock}' and p.submitted_how = 'time'`);
    closed(mock, 5);
    check('just after closing, answers may still arrive: not yet', (await s.get(`/${mock}/result`)).json.solutions.reason === 'window' && (await s.get(`/${mock}/solutions`)).status === 409);
    closed(mock, 11);
    r = (await s.get(`/${mock}/result`)).json;
    check('ten minutes after, they open', r.solutions.open === true && r.solutions.reason === 'open', r.solutions);

    sol = (await s.get(`/${mock}/solutions`)).json;
    const all = sol.sections?.flatMap((x) => x.questions) ?? [];
    check('every question of the paper, section by section, numbered through', sol.sections.map((x) => x.questions.length).join() === '8,6,6' && all.map((q) => q.no).join() === Array.from({ length: 20 }, (_, i) => i + 1).join(), sol.sections?.map((x) => x.name));
    check('with the right answer and the working', all.every((q) => q.correctKey === K.get(q.id) && q.solution && q.topic.name && q.targetSeconds > 0));
    const mine = new Map(all.map((q) => [q.id, q]));
    check('and the student’s own answers, right or not, with the time taken', one.slice(0, 4).every((q) => mine.get(q.id).correct && mine.get(q.id).seconds === 30) && mine.get(one[4].id).yourKey === wrong(one[4].id) && !mine.get(one[4].id).correct && mine.get(one[7].id).yourKey === null && !mine.get(one[7].id).correct, [mine.get(one[0].id), mine.get(one[7].id)]);
    check('the order is the student’s own paper', all.slice(0, 8).map((q) => q.id).join() === one.map((q) => q.id).join());
    const third = await student();
    check('someone who did not take the test cannot read them', (await third.get(`/${mock}/solutions`)).json.error === 'not_finished');
    check('nor can a visitor', (await call(`/v1/tests/${mock}/solutions`)).status === 401);

    // ---- opened again, left open, withdrawn ----
    const again = await openFor(mock);
    check('opening it again shuts them, and an opening with no end keeps them shut', (await s.get(`/${mock}/result`)).json.solutions.reason === 'no_closing_time' && (await s.get(`/${mock}/solutions`)).status === 409);
    await T(`/${mock}/openings/${again}`, 'DELETE');
    check('withdrawn, they are open again', (await s.get(`/${mock}/solutions`)).status === 200);

    // ---- topic tests ----
    const have = (await T('/options')).json.topics.find((t) => t.slug === 'percentages').questions[2];
    const topicTest = await publish({ type: 'topic', topicSlug: 'percentages', sections: [{ name: 'Percentages', topics: ['percentages'], questions: have, levels: { 2: have } }] });
    await s.post(`/${topicTest}/start`, { deviceId: A }); await s.post(`/${topicTest}/parts/1/submit`, { deviceId: A });
    r = (await s.get(`/${topicTest}/result`)).json;
    check('a topic test has its analysis but never shows solutions', r.topics.length === 1 && r.accuracyPercent === null && r.solutions.reason === 'topic_test' && (await s.get(`/${topicTest}/solutions`)).status === 409, r);

    // ---- learning gain: the final test beside the baseline ----
    const dash = async () => (await s.v1('/dashboard')).json;
    check('no learning gain before both tests', (await dash()).learningGain === null);
    let b = (await s.v1('/baseline/start', 'POST', { deviceId: A })).json;
    for (const stage of [1, 2]) {
      // Every other question right.
      await s.v1('/baseline/answers', 'PUT', { deviceId: A, stage, changes: b.part.questions.map((q, i) => change(q, i % 2 ? wrong(q.id) : K.get(q.id))) });
      await s.v1(`/baseline/parts/${stage}/submit`, 'POST', { deviceId: A });
      if (stage === 1) b = (await s.v1('/baseline/parts/2/start', 'POST', { deviceId: A })).json;
    }
    const base = (await s.v1('/baseline/result', 'GET')).json.score.percent;
    check('still none with the baseline alone', (await dash()).learningGain === null);
    // The final marks a quarter off for wrong answers; the gain compares right answers only.
    const final = await publish({ type: 'final', negative: 0.25, title: `Final ${stamp}` });
    await openFor(final, 60);
    v = (await s.post(`/${final}/start`, { deviceId: A })).json;
    let right = 0;
    for (const stage of [1, 2]) {
      const qs = v.part.questions;
      await s.put(`/${final}/answers`, { deviceId: A, stage, changes: qs.map((q, i) => change(q, i % 5 ? K.get(q.id) : wrong(q.id))) });
      right += qs.filter((_, i) => i % 5).length;
      v = (await s.post(`/${final}/parts/${stage}/submit`, { deviceId: A })).json;
    }
    const finalPercent = Math.round((right / 55) * 100);
    const d = await dash();
    check('learning gain: final against baseline, and the share of what could be gained', d.learningGain?.baseline === base && d.learningGain.final === finalPercent && d.learningGain.change === finalPercent - base && d.learningGain.share === Math.round(((finalPercent - base) / (100 - base)) * 100), { got: d.learningGain, base, finalPercent });
    check('the progress page lists every test score, newest first, the baseline last', d.tests.scores.map((x) => x.testId).join() === [final, topicTest, mock, null].join() && d.tests.scores[0].name === `Final ${stamp}` && d.tests.scores.at(-1).name === 'Baseline', d.tests.scores);
    check('with marks taken off showing in the test’s own score only', d.tests.scores[0].percent < finalPercent, d.tests.scores[0]);
  } catch (e) { fails++; console.log('FAIL  the test stopped:', e.stack?.slice(0, 600)); }
  finally { try { await cleanup(); } catch (e) { fails++; console.log('FAIL  clean-up:', e.message); } }
  if (fails) process.exit(1);
  console.log('All passed');
})();
