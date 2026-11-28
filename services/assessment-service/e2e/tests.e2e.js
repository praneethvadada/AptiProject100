// Tests made by staff (R-17; AS-01, AS-02) through the gateway (stack must be running):  node e2e/tests.e2e.js
// Temporary trainers and students; a student takes the baseline so a final test can be built beside it. Cleans up.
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
const staff = [], students = [], made = [];
const cleanup = () => {
  const list = [...made].map((i) => `'${i}'`).join(',');
  if (list) db(`delete from tests where id in (${list})`);
  for (const id of staff) { db(`delete from tests where created_by='${id}'`); auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'`); }
  for (const { id, mobile } of students) {
    db(`delete from test_forms where user_id='${id}'; delete from attempts where user_id='${id}'`);
    auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'; delete from otp_codes where target like '%${mobile}'`);
  }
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
  // The student's own sign-in token, as the app keeps it, to try the staff routes with.
  const token = v.setCookie.map((c) => c.split(';')[0]).find((c) => c.startsWith('nbq_at='))?.slice('nbq_at='.length);
  return { id, token, send: (u, body, method = 'POST') => call(u, { method, body, cookie }) };
}
async function takeBaseline(s) {
  const device = 'device-e2e-tests';
  let view = (await s.send('/v1/baseline/start', { deviceId: device })).json;
  for (const stage of [1, 2]) {
    const keys = new Map(db(`select id, correct_key from questions where id in (${view.part.questions.map((q) => `'${q.id}'`).join(',')})`).split('\n').map((l) => l.split('|')));
    // About half right, so part 2 mixes hard and medium sections.
    await s.send('/v1/baseline/answers', { deviceId: device, stage, changes: view.part.questions.map((q) => ({ questionId: q.id, optionKey: ['foundations', 'quant'].includes(q.section) ? keys.get(q.id) : null, flagged: false, seconds: 10, at: Date.now() })) }, 'PUT');
    await s.send(`/v1/baseline/parts/${stage}/submit`, { deviceId: device });
    if (stage === 1) view = (await s.send('/v1/baseline/parts/2/start', { deviceId: device })).json;
  }
}
const questionInfo = () => new Map(db('select id, topic_slug, level, section, coalesce(set_id, \'\') from questions').split('\n').map((l) => { const [id, topic, level, section, set] = l.split('|'); return [id, { topic, level: Number(level), section, set }]; }));
const tally = (xs) => Object.entries(xs.reduce((c, x) => ({ ...c, [x]: (c[x] ?? 0) + 1 }), {})).sort().join('|');

(async () => {
  try {
    const stamp = `tst${Date.now().toString().slice(-7)}`;
    const login = async (email, password) => (await call('/api/auth/login', { method: 'POST', body: { email, password } })).json.accessToken;
    const ADMIN = await login(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
    const member = async (role, n = '') => {
      const password = `T!${crypto.randomBytes(9).toString('base64url')}7a`, email = `${role}${n}.${stamp}@apti.local`;
      const r = await call('/api/auth/admin/users', { method: 'POST', token: ADMIN, body: { role, fullName: `${role}${n} ${stamp}`, email, password } });
      staff.push(r.json.user.id);
      return login(email, password);
    };
    const T1 = await member('trainer', '1'), T2 = await member('trainer', '2'), AUTHOR = await member('content_author');
    const api = async (token, p, method = 'GET', body) => { const r = await call(`/api/assessment/tests${p}`, { token, method, body }); if (r.json.id) made.push(r.json.id); return r; };

    // ---- who may ----
    check('tests need a sign-in', (await call('/api/assessment/tests')).status === 401);
    check('a content author is not let in', (await api(AUTHOR, '')).status === 403);
    const s1 = await student();
    const asStudent = [await call('/api/assessment/tests', { token: s1.token }), await call('/api/assessment/tests', { token: s1.token, method: 'POST', body: { type: 'final' } })];
    check('nor is a signed-in student', !!s1.token && asStudent.every((r) => r.status === 403), asStudent);
    check('the internal routes stay private', (await call('/api/assessment/internal/baseline/x', { token: T1 })).status === 404);

    // ---- what can be made ----
    const o = await api(T1, '/options');
    check('options: five kinds, checks in weeks 4, 7, 10, the six companies and the questions per topic', o.status === 200 && o.json.types.length === 5 && o.json.checkWeeks.join() === '4,7,10' && o.json.companies.length >= 6 && o.json.topics.length >= 78 && o.json.topics.find((t) => t.slug === 'percentages').questions[2] >= 2, o);

    const mock = await api(T1, '', 'POST', { type: 'company_mock', company: 'TCS', negative: 0.25 });
    check('a company mock follows the pattern, with a mark rule', mock.status === 201 && mock.json.status === 'draft' && mock.json.questions === 20 && mock.json.minutes === 26 && mock.json.timing === 'sections' && mock.json.negative === 0.25 && mock.json.sections.map((s) => s.questions).join() === '8,6,6', mock);
    check('it is ready, and shows what every paper holds', mock.json.ready === true && mock.json.gaps.length === 0 && mock.json.plan.reduce((n, p) => n + p.questions, 0) === 20 && mock.json.plan.every((p) => p.name && p.level), mock.json);
    for (const company of o.json.companies.slice(1, 6).map((c) => c.code)) {
      const r = await api(T1, '', 'POST', { type: 'company_mock', company });
      check(`the ${company} classroom mock can be published`, r.status === 201 && (await api(T1, `/${r.json.id}/publish`, 'POST')).status === 200, r.json.gaps);
    }
    const full = await api(T1, '', 'POST', { type: 'full_mock' });
    check('a full mock: 55 questions in five timed sections', full.status === 201 && full.json.questions === 55 && full.json.minutes === 58 && full.json.sections.length === 5, full);
    check('and it can be published', (await api(T1, `/${full.json.id}/publish`, 'POST')).status === 200, full.json.gaps);
    for (const week of [4, 7, 10]) {
      const r = await api(T1, '', 'POST', { type: 'check', week });
      const p = await api(T1, `/${r.json.id}/publish`, 'POST');
      check(`the week ${week} check covers topics taught by then and publishes`, r.status === 201 && r.json.questions === 30 && r.json.minutes === 35 && p.status === 200
        && p.json.plan.every((x) => o.json.topics.find((t) => t.slug === x.topic).week <= week), p.json);
    }

    // ---- what is refused ----
    const refused = async (body) => api(T1, '', 'POST', body);
    check('a check in another week', (await refused({ type: 'check', week: 5 })).status === 422);
    check('an unknown company', (await refused({ type: 'company_mock', company: 'NOPE' })).status === 422);
    check('an unknown topic', (await refused({ type: 'topic', topicSlug: 'nothing' })).status === 422);
    check('levels that do not add up', (await refused({ type: 'full_mock', timing: 'total', minutes: 20, sections: [{ name: 'One', topics: ['percentages'], questions: 3, levels: { 2: 1 } }] })).status === 422);
    check('timed sections without their times', (await refused({ type: 'full_mock', timing: 'sections', sections: [{ name: 'One', topics: ['percentages'], questions: 2 }] })).status === 422);
    check('a mark rule beyond a whole mark', (await refused({ type: 'full_mock', negative: 2 })).status === 400);
    check('its own sections for a final test', (await refused({ type: 'final', sections: [{ name: 'One', topics: ['percentages'], questions: 2 }] })).status === 422);

    // ---- a topic test short of questions ----
    const topic = await api(T1, '', 'POST', { type: 'topic', topicSlug: 'percentages' });
    check('a topic test without enough questions says what is missing', topic.status === 201 && topic.json.ready === false && topic.json.gaps[0].missing > 0, topic.json);
    const no = await api(T1, `/${topic.json.id}/publish`, 'POST');
    check('and cannot be published', no.status === 409 && no.json.code === 'NOT_ENOUGH_QUESTIONS' && no.json.errors.length > 0, no);
    check('another trainer does not see the draft', (await api(T2, `/${topic.json.id}`)).status === 404 && !(await api(T2, '')).json.tests.some((t) => t.id === topic.json.id));
    check('the administrator does', (await api(ADMIN, `/${topic.json.id}`)).status === 200);
    const have = o.json.topics.find((t) => t.slug === 'percentages').questions;
    const fixed = await api(T1, `/${topic.json.id}`, 'PUT', { sections: [{ name: 'Percentages', topics: ['percentages'], questions: have[2], levels: { 2: have[2] } }], minutes: 3, title: 'Percentages, short' });
    check('asking for what there is makes it ready', fixed.status === 200 && fixed.json.ready === true && fixed.json.title === 'Percentages, short' && fixed.json.minutes === 3, fixed);
    check('only its maker or an administrator publishes it', (await api(T2, `/${topic.json.id}/publish`, 'POST')).status === 404);
    check('published', (await api(T1, `/${topic.json.id}/publish`, 'POST')).json.status === 'published');
    check('now others see it but cannot change it', (await api(T2, `/${topic.json.id}`)).status === 200 && (await api(T2, `/${topic.json.id}/archive`, 'POST')).status === 403);
    check('a published test is not changed or deleted', (await api(T1, `/${topic.json.id}`, 'PUT', { minutes: 9 })).json.code === 'NOT_DRAFT' && (await api(T1, `/${topic.json.id}`, 'DELETE')).json.code === 'NOT_DRAFT');
    check('it can be archived', (await api(T1, `/${topic.json.id}/archive`, 'POST')).json.status === 'archived');
    const spare = await api(T1, '', 'POST', { type: 'full_mock' });
    check('a draft can be deleted', (await api(T1, `/${spare.json.id}`, 'DELETE')).status === 204 && (await api(T1, `/${spare.json.id}`)).status === 404);

    // ---- papers of equal difficulty ----
    const published = await api(T1, `/${mock.json.id}/publish`, 'POST');
    check('the company mock publishes', published.status === 200 && published.json.publishedAt, published);
    const preview = await api(T1, `/${mock.json.id}/preview`);
    check('staff can read a sample paper, with answers', preview.status === 200 && preview.json.complete && preview.json.sections.flatMap((s) => s.questions).length === 20 && preview.json.sections[0].questions.every((q) => q.correctKey && q.stem), preview);
    check('reading it keeps nothing', db(`select count(*) from test_forms where test_id='${mock.json.id}'`) === '0');
    check('trainers do not prepare students’ papers yet', (await api(T1, `/${mock.json.id}/forms`, 'POST', { userIds: [s1.id] })).status === 403);
    const s2 = await student(), s3 = await student();
    const forms = await api(ADMIN, `/${mock.json.id}/forms`, 'POST', { userIds: [s1.id, s2.id, s3.id] });
    const info = questionInfo();
    const shape = (f) => f.sections.map((s) => tally(s.questionIds.map((id) => `${info.get(id).topic}:${info.get(id).level}`))).join(' / ');
    const f = forms.json.forms ?? [];
    check('three students each get a complete paper', forms.status === 200 && f.length === 3 && f.every((x) => x.ready && x.sections.map((s) => s.questionIds.length).join() === '8,6,6' && new Set(x.sections.flatMap((s) => s.questionIds)).size === 20), forms);
    check('of the same topics and difficulty', new Set(f.map(shape)).size === 1, f.map(shape));
    check('each in their own order', new Set(f.map((x) => JSON.stringify(x.sections.map((s) => s.questionIds)))).size === 3);
    const again = await api(ADMIN, `/${mock.json.id}/forms`, 'POST', { userIds: [s1.id] });
    check('a student’s paper never changes', JSON.stringify(again.json.forms[0].sections) === JSON.stringify(f[0].sections));

    // ---- the final test beside the baseline ----
    const final = await api(T1, '', 'POST', { type: 'final' });
    check('the final test is shaped by the baseline: 55 questions, 58 minutes', final.status === 201 && final.json.questions === 55 && final.json.minutes === 58 && final.json.ready === true, final.json.gaps);
    check('and publishes', (await api(T1, `/${final.json.id}/publish`, 'POST')).status === 200);
    const sample = await api(T1, `/${final.json.id}/preview`);
    check('a sample final paper reads through', sample.json.complete && sample.json.sections.map((s) => s.questions.length).join() === '26,29', sample.json.sections?.map((s) => s.questions.length));
    const none = await api(ADMIN, `/${final.json.id}/forms`, 'POST', { userIds: [s2.id] });
    check('no baseline, no final paper yet', none.json.forms[0].ready === false && none.json.forms[0].code === 'BASELINE_NOT_FINISHED', none);
    await takeBaseline(s1);
    const mine = await api(ADMIN, `/${final.json.id}/forms`, 'POST', { userIds: [s1.id] });
    const paper = mine.json.forms[0];
    const parts = db(`select array_to_string(p.question_ids, ',') from attempt_parts p join attempts a on a.id = p.attempt_id where a.user_id='${s1.id}' order by p.stage`).split('\n').map((l) => l.split(','));
    check('after the baseline the final paper has the same two parts', paper.ready && paper.sections.map((s) => s.questionIds.length).join() === parts.map((p) => p.length).join() && paper.sections.map((s) => s.minutes).join() === '26,32', paper);
    const used = new Set(parts.flat());
    check('with not one question from the baseline', paper.sections.every((s) => s.questionIds.every((id) => !used.has(id))));
    const levels = (ids) => tally(ids.map((id) => `${info.get(id).section}:${info.get(id).level}`));
    check('the same difficulty, area by area, part by part', paper.sections.every((s, i) => levels(s.questionIds) === levels(parts[i])), paper.sections.map((s, i) => [levels(s.questionIds), levels(parts[i])]));
    check('a hard section stays hard (the baseline went deeper where it went well)', parts[1].some((id) => info.get(id).level === 3) && paper.sections[1].questionIds.some((id) => info.get(id).level === 3));
    // A question from the mock comes back only when its topic had nothing else the student had not seen.
    const inMock = new Set(f[0].sections.flatMap((x) => x.questionIds)), inFinal = paper.sections.flatMap((x) => x.questionIds);
    const needless = inFinal.filter((id) => inMock.has(id) && !info.get(id).set && [...info].some(([other, q]) => !q.set && q.topic === info.get(id).topic && q.level === info.get(id).level
      && !inMock.has(other) && !used.has(other) && !inFinal.includes(other)));
    check('a question already seen in a mock is repeated only when there is no other', needless.length === 0, needless.map((id) => info.get(id)));
  } catch (e) { fails++; console.log('FAIL  the test stopped:', e.stack?.slice(0, 600)); }
  finally { try { cleanup(); } catch (e) { fails++; console.log('FAIL  clean-up:', e.message); } }
  if (fails) process.exit(1);
  console.log('All passed');
})();
