// The progress page (R-15, RP-01) through the student app's API (stack must be running):  node e2e/dashboard.e2e.js
// A throwaway student's records are written directly to stand in for weeks of study. Cleans up.
const path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 700)}`); };
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const psql = (svc, db, sql) => sh('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql]);
const auth = (sql) => psql('auth-service-db', 'auth_db', sql);
const an = (sql) => psql('analyticsprogress-service-db', 'analyticsprogress_db', sql);
const as = (sql) => psql('assessment-service-db', 'assessment_db', sql);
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
  const id = auth(`select id from users where mobile like '%${mobile}'`);
  if (!id) throw new Error('could not create the throwaway student');
  students.push({ id, mobile });
  return { id, get: (u) => call(u, { cookie }) };
}
const cleanup = () => {
  for (const { id, mobile } of students) {
    as(`delete from attempts where user_id='${id}'`);
    an(['plans', 'answer_log', 'topic_progress', 'topic_reviews', 'activity', 'streaks'].map((t) => `delete from ${t} where user_id='${id}'`).join('; '));
    auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'; delete from otp_codes where target like '%${mobile}'`);
  }
};
const day = (n = 0) => { const d = new Date(Date.now() + 5.5 * 3600_000); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

(async () => {
  try {
    check('the progress page needs a sign-in', (await call('/v1/dashboard')).status === 401);
    const s = await student();
    const get = async () => (await s.get('/v1/dashboard')).json;
    let d = await get();
    check('a new student: five areas adding up to the 78 topics, nothing mastered', d.areas?.length === 5 && d.areas.map((a) => a.total).join() === '10,30,20,11,7' && d.areas.every((a) => a.mastered === 0 && a.speed.state === 'not_started'), d.areas);
    check('too early for trends; no tests, mistakes or plan yet', d.activity.early === true && d.activity.days === 0 && d.activity.quietWeek === false && d.speed.length === 0 && d.tests.available && d.tests.scores.length === 0
      && d.mistakes.common.length === 0 && d.mistakes.book === 0 && d.planBuilt === false && d.planCompletion === null, d);

    // ---- weeks of study ----
    const topics = (await s.get('/v1/roadmap')).json.topics;
    const id = (code) => topics.find((t) => t.code === code).id;
    const log = (code, n, right, seconds, daysAgo, mistake = null, sure = false) => an(
      `insert into answer_log (user_id, topic_slug, session_id, question_no, correct, sure, seconds, mistake_title, created_at)
       select '${s.id}', '${id(code)}', gen_random_uuid(), g, g <= ${right}, ${sure}, ${seconds}, case when g > ${right} then ${mistake ? `'${mistake}'` : 'null'} end, now() - interval '${daysAgo} days' from generate_series(1, ${n}) g`);
    log('Q9', 10, 9, 63, 4, 'taking the percentage of the new value'); log('Q8', 10, 4, 20, 3, 'adding the ratio terms', true); log('L1', 6, 6, 20, 2); log('F1', 5, 5, 10, 1);
    d = await get();
    check('after four days it is still too early for trends', d.activity.days === 4 && d.activity.early === true, d.activity);
    log('F1', 5, 5, 10, 0);
    for (const code of ['F1', 'F2', 'F3', 'Q9', 'N1']) an(`insert into topic_progress (user_id, topic_slug, status) values ('${s.id}','${id(code)}','${code === 'F3' ? 'retained' : code === 'Q9' ? 'practised' : 'mastered'}')`);
    d = await get();
    const area = (k) => d.areas.find((a) => a.key === k);
    check('five days of answers: trends show', d.activity.early === false && d.activity.active === 5 && d.activity.of === 5, d.activity);
    check('mastery by area, non-verbal counted in logical', area('foundations').mastered === 3 && area('foundations').percent === 30 && area('quant').practised === 1 && area('logical').mastered === 1 && area('logical').total === 20, d.areas);
    check('speed: the two patterns, named, and one word for each area', d.speed.length === 2 && d.speed.some((x) => x.flag === 'accurate_slow' && x.topic.code === 'Q9') && d.speed.some((x) => x.flag === 'fast_careless' && x.topic.code === 'Q8')
      && area('quant').speed.state === 'slow' && area('quant').speed.ratio === 1.4 && area('foundations').speed.state !== 'not_started' && area('verbal').speed.state === 'not_started', [d.speed, d.areas.map((a) => a.speed)]);
    check('common mistakes with their topic, and how often sure answers were wrong', d.mistakes.common.length === 2 && d.mistakes.common[0].times === 6 && d.mistakes.common[0].topic.code === 'Q8' && d.mistakes.sureWrong === 6 && d.mistakes.sure === 10, d.mistakes);

    // ---- the plan, a test score and a quiet week ----
    const modes = Object.fromEntries(topics.map((t) => [t.id, 'full']));
    an(`insert into plans (user_id, start_date, placement, modes) values ('${s.id}', '${day(-20)}', '{"clusters":[],"areas":[],"foundations":{}}', '${JSON.stringify(modes)}')`);
    as(`insert into attempts (user_id, status, finished_at, result) values ('${s.id}', 'finished', now() - interval '20 days', '{"score":{"percent":52},"items":[]}')`);
    d = await get();
    check('plan completion counts the weeks reached', d.planBuilt && d.week === 3 && d.planCompletion.due > 5 && d.planCompletion.done === 3 && d.planCompletion.percent === Math.round((d.planCompletion.done / d.planCompletion.due) * 100), d.planCompletion);
    check('days active are counted from the start of the plan', d.activity.of === 21 && d.activity.active === 5, d.activity);
    check('the baseline score is shown', d.tests.scores.length === 1 && d.tests.scores[0].name === 'Baseline' && d.tests.scores[0].percent === 52, d.tests);
    an(`update answer_log set created_at = created_at - interval '10 days' where user_id='${s.id}'`);
    check('a week without practice is noticed', (await get()).activity.quietWeek === true);
  } finally { cleanup(); }
  const left = students.map((x) => an(`select count(*) from answer_log where user_id='${x.id}'`) + auth(`select count(*) from users where id='${x.id}'`)).join();
  check('the throwaway student is gone', /^(00,?)+$/.test(left), left);
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); cleanup(); process.exit(1); });
