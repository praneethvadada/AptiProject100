// Practising on a weak connection (R-16) through the student app's API (stack must be running):  node e2e/offline.e2e.js
// Throwaway students: the answer pack, answers sent late with the time they were given, repeats, and the light lesson.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 600)}`); };
const psql = (svc, db, sql) => execFileSync('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql], { cwd: ROOT, encoding: 'utf8' }).trim();
const auth = (sql) => psql('auth-service-db', 'auth_db', sql);
const quiz = (sql) => psql('quizpractice-service-db', 'quizpractice_db', sql);
const progress = (sql) => psql('analyticsprogress-service-db', 'analyticsprogress_db', sql);
const content = (sql) => psql('content-service-db', 'content_db', sql);
const call = async (url, { method = 'GET', body, cookie } = {}) => {
  const r = await fetch(GW + url, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), setCookie: r.headers.getSetCookie?.() ?? [] };
};
const students = [], lessonItems = [];
async function student() {
  const mobile = `9${String(crypto.randomInt(0, 1e9)).padStart(9, '0')}`;
  const ch = await call('/v1/auth/otp', { method: 'POST', body: { destination: mobile, channel: 'sms' } });
  const code = (await call(`/v1/dev/last-otp?destination=${mobile}`)).json.code;
  const v = await call('/v1/auth/verify', { method: 'POST', body: { challengeId: ch.json.challengeId, code } });
  const cookie = v.setCookie.map((c) => c.split(';')[0]).join('; ');
  const id = auth(`select id from users where mobile like '%${mobile}'`);
  if (!id) throw new Error('could not create the throwaway student');
  students.push({ id, mobile });
  return { id, get: (u) => call(u, { cookie }), post: (u, body) => call(u, { method: 'POST', body, cookie }) };
}
const cleanup = () => {
  for (const { id, mobile } of students) {
    quiz(['mistake_book', 'remedials', 'practice_sessions'].map((t) => `delete from ${t} where user_id='${id}'`).join('; '));
    progress(['answer_log', 'topic_progress', 'topic_reviews', 'topic_pace', 'pace_changes', 'activity', 'streaks', 'daily_plans'].map((t) => `delete from ${t} where user_id='${id}'`).join('; '));
    auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'; delete from otp_codes where target like '%${mobile}'`);
  }
  if (lessonItems.length) content(`delete from lesson_items where external_id in (${lessonItems.map((i) => `'${i}'`).join(',')})`);
};
const istDay = (t) => new Date(new Date(t).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

(async () => {
  try {
    const TOPIC = 'number-sense-and-place-value';
    const a = await student(), b = await student();
    const s = (await a.post('/v1/practice/sessions', { topicId: TOPIC, count: 4 })).json;
    const sid = s.session.id;
    check('a session without a pack carries no answers', !s.key && !JSON.stringify(s).includes('correctKey'), s);
    const pack = await a.get(`/v1/practice/sessions/${sid}/pack`);
    const key = pack.json.key ?? {};
    check('the pack is the session, named, with a key for every question', pack.status === 200 && pack.json.topic?.id === TOPIC && pack.json.questions.every((q) => key[q.id]?.correctKey), pack);
    check('another student cannot take it', (await b.get(`/v1/practice/sessions/${sid}/pack`)).status === 404);
    check('nor can a visitor', (await call(`/v1/practice/sessions/${sid}/pack`)).status === 401);

    // As if the pack was saved two days ago and answered yesterday, without a connection.
    quiz(`update practice_sessions set started_at = now() - interval '2 days' where id='${sid}'`);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    const [q1, q2, q3] = pack.json.questions;
    const wrongOf = (q) => q.options.find((o) => o.key !== key[q.id].correctKey).key;
    const send = (q, optionKey, answeredAt) => a.post(`/v1/practice/sessions/${sid}/answers`, { questionId: q.id, optionKey, sure: true, seconds: 12, ...(answeredAt ? { answeredAt } : {}) });
    const r1 = await send(q1, wrongOf(q1), yesterday);
    check('a late answer is marked by the server, as the key said', r1.status === 200 && r1.json.correct === false && r1.json.correctKey === key[q1.id].correctKey, r1);
    const expected = key[q1.id].mistakes[wrongOf(q1)];
    check('the key names the same mistake as the server', (r1.json.mistake?.code ?? null) === (expected?.code ?? null) && (r1.json.mistake?.why ?? null) === (expected?.why ?? null), { server: r1.json.mistake, expected });
    const again = await send(q1, key[q1.id].correctKey, yesterday);
    check('sending it twice changes nothing', again.status === 409 && again.json.error === 'already_answered', again);
    await send(q2, key[q2.id].correctKey, '2020-01-01T00:00:00.000Z');
    await send(q3, key[q3.id].correctKey, '2099-01-01T00:00:00.000Z');
    check('nonsense instead of a time is refused', (await send(pack.json.questions[3], 'A', 'yesterday')).status === 400);
    const times = quiz(`select extract(epoch from created_at) from session_answers where session_id='${sid}' order by question_no`).split('\n').map((t) => new Date(Number(t) * 1000));
    check('it keeps the time it was given', istDay(times[0]) === istDay(yesterday), times);
    check('never before the session began, never in the future', Date.now() - times[1] > 1.9 * 86_400_000 && Math.abs(Date.now() - times[2]) < 60_000, times);
    check('the mistake book counts from the day it was given', quiz(`select due_on = ((now() - interval '1 day') at time zone 'Asia/Kolkata')::date + 1 from mistake_book where user_id='${a.id}'`) === 't', quiz(`select due_on from mistake_book where user_id='${a.id}'`));

    const done = await a.post(`/v1/practice/sessions/${sid}/finish`);
    check('the finish sent later gives the results', done.status === 200 && done.json.answered === 3 && done.json.correct === 2, done);
    check('and sending the finish again gives the same', (await a.post(`/v1/practice/sessions/${sid}/finish`)).json.correct === 2);
    const days = progress(`select (created_at at time zone 'Asia/Kolkata')::date from answer_log where user_id='${a.id}' order by question_no`).split('\n');
    check('progress is dated by when the work was done', days[0] === istDay(yesterday) && days[2] === istDay(new Date()), days);
    const late = await send(pack.json.questions[3], 'A', yesterday);
    check('an answer after the finish is refused', late.status === 409 && late.json.error === 'session_completed', late);

    // The light lesson: a topic given a picture for this test only.
    const picture = `data:image/png;base64,${Buffer.alloc(4096, 1).toString('base64')}`;
    const id = `e2e-offline-${Date.now()}`;
    lessonItems.push(id);
    content(`insert into lesson_items (external_id, kind, topic_slug, version, position, data) values ('${id}','concept_note','${TOPIC}',1,99,'${JSON.stringify({ heading: 'Picture test', text: 'A chunk with a picture.', order: 99, recallQuestion: '', recallAnswer: '', diagram: { dataUrl: picture, alt: 'A test square' } })}'::jsonb)`);
    const full = (await b.get(`/v1/content/topics/${TOPIC}/lesson`)).json;
    const light = (await b.get(`/v1/content/topics/${TOPIC}/lesson?light=1`)).json;
    const part = full.chunks?.find((c) => c.diagram);
    const thin = light.chunks?.find((c) => c.order === part?.order)?.diagram;
    check('the lesson carries its picture', part?.diagram.src === picture, full.chunks?.map((c) => c.title));
    check('in light mode it is left out, with its size and words', thin?.src === '' && thin.later === true && thin.kb === 4 && thin.alt === 'A test square', thin);
    check('and the rest of the lesson is the same', light.chunks.length === full.chunks.length && JSON.stringify(light).length < JSON.stringify(full).length - 4000);
    const one = await b.get(`/v1/content/topics/${TOPIC}/parts/${part?.order}/diagram`);
    check('the picture comes when asked for', one.status === 200 && one.json.src === picture, one.status);
    check('a part without a picture says so', (await b.get(`/v1/content/topics/${TOPIC}/parts/999/diagram`)).status === 404);
    check('pictures need a signed-in student', (await call(`/v1/content/topics/${TOPIC}/parts/${part?.order}/diagram`)).status === 401);
  } catch (e) { fails++; console.log('FAIL  the test stopped:', e.message); }
  finally { try { cleanup(); } catch (e) { fails++; console.log('FAIL  clean-up:', e.message); } }
  if (fails) process.exit(1);
  console.log('All passed');
})();
