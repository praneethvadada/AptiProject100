// Speed drills and the speed report (R-14) through the student app's API (stack must be running):  node e2e/drills.e2e.js
// A throwaway student runs the drills; the passing of a sprint's minute is stood in for by moving its start back. Cleans up.
const path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 600)}`); };
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const psql = (svc, db, sql) => sh('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql]);
const quiz = (sql) => psql('quizpractice-service-db', 'quizpractice_db', sql);
const an = (sql) => psql('analyticsprogress-service-db', 'analyticsprogress_db', sql);
const auth = (sql) => psql('auth-service-db', 'auth_db', sql);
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
  return { id, get: (u) => call(u, { cookie }), post: (u, body) => call(u, { method: 'POST', body, cookie }) };
}
const cleanup = () => {
  for (const { id, mobile } of students) {
    quiz(`delete from drill_runs where user_id='${id}'`);
    an(`delete from answer_log where user_id='${id}'`);
    auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'; delete from otp_codes where target like '%${mobile}'`);
  }
};

(async () => {
  try {
    check('drills need a sign-in', (await call('/v1/drills')).status === 401 && (await call('/v1/speed')).status === 401);
    const s = await student();
    const catalogue = async () => (await s.get('/v1/drills')).json;
    let c = await catalogue();
    check('four kinds of drill, no best yet', c.sprintSeconds === 60 && c.sprints.length === 10 && c.shortcuts.length === 8 && c.calculation.questions === 20 && c.recognition.questions === 8 && c.sprints.every((x) => x.best === null && x.name), c);
    check('an unknown skill or kind is refused', (await s.post('/v1/drills', { kind: 'sprint', skill: 'toString' })).status === 404 && (await s.post('/v1/drills', { kind: 'sprint' })).status === 404 && (await s.post('/v1/drills', { kind: 'marathon' })).status === 400);

    const start = async (kind, skill) => (await s.post('/v1/drills', { kind, skill })).json;
    const age = (run, seconds) => quiz(`update drill_runs set started_at = now() - interval '${seconds} seconds' where id='${run.id}'`);
    const finish = (run, answers) => s.post(`/v1/drills/${run.id}/finish`, { answers });
    // The first `right` items answered rightly, the next `wrong` ones wrongly.
    const answers = (run, right, wrong = 0, ms = 1000) => run.items.slice(0, right + wrong).map((i, k) => ({ n: i.n, value: k < right ? i.answer : i.answer + 1, ms }));

    // ---- sprint ----
    let run = await start('sprint', 'squares');
    check('a 60-second sprint with its questions', run.seconds === 60 && run.title === 'Squares 1 to 30' && run.items.length === 90 && run.best === null && run.items.every((i) => { const a = Number(i.prompt.replace('²', '')); return i.answer === a * a; }), run.items?.slice(0, 3));
    check('finishing with nothing answered is refused', (await finish(run, [])).json.error === 'nothing_answered');
    age(run, 61);
    let r = await finish(run, answers(run, 3, 2));
    const res = r.json.result;
    check('marked: right, the ones missed with answers, typical time, a first best', r.status === 200 && res.correct === 3 && res.answered === 5 && res.wrong.length === 2 && res.wrong[0].answer === run.items[3].answer && res.medianSeconds === 1 && res.newBest === true && res.previousBest === null, res);
    check('finishing again changes nothing', (await finish(run, answers(run, 9))).json.result.correct === 3);
    check('and the questions are no longer handed out', r.json.items.length === 0 && r.json.finished === true);

    const second = await start('sprint', 'squares');
    check('the facts just missed come first next time', second.items[0].prompt === run.items[3].prompt && second.items[1].prompt === run.items[4].prompt && second.best.correct === 3, second.items.slice(0, 3));
    r = await finish(second, answers(second, 40));
    check('answers cannot claim more time than has passed', r.json.result.answered <= 3, r.json.result);
    run = await start('sprint', 'squares'); age(run, 100);
    r = await finish(run, answers(run, 80));
    check('and nothing counts after the minute', r.json.result.answered === 60 && r.json.result.correct === 60, r.json.result);
    check('a better sprint is a new best, with the old one told', r.json.result.newBest === true && r.json.result.previousBest.correct === 3, r.json.result);
    run = await start('sprint', 'squares'); age(run, 61);
    r = await finish(run, answers(run, 10));
    check('a lesser one is not', r.json.result.newBest === false && r.json.result.previousBest.correct === 60 && (await catalogue()).sprints.find((x) => x.skill === 'squares').best.correct === 60, r.json.result);

    // ---- calculation: a fixed set ----
    run = await start('calculation');
    check('a calculation drill: 20 questions, no time limit', run.items.length === 20 && run.seconds === null, run.items?.length);
    age(run, 300);
    r = await finish(run, answers(run, 10));
    check('left unfinished it is shown but never becomes the best', r.json.result.answered === 10 && r.json.result.newBest === false && (await catalogue()).calculation.best === null, r.json.result);
    run = await start('calculation'); age(run, 300); r = await finish(run, answers(run, 18, 2, 5000));
    check('finished: a best of 18 in 100 seconds', r.json.result.newBest === true && r.json.result.seconds === 100 && r.json.result.total === 20, r.json.result);
    run = await start('calculation'); age(run, 300); r = await finish(run, answers(run, 18, 2, 4000));
    check('as many right but quicker beats it', r.json.result.newBest === true && (await catalogue()).calculation.best.seconds === 80, r.json.result);

    // ---- shortcut ----
    run = await start('shortcut', 'times-11');
    check('a shortcut drill: 10 questions, each with its method', run.items.length === 10 && run.items.every((i) => i.method && i.prompt.endsWith('× 11') && i.answer === Number(i.prompt.split(' ')[0]) * 11), run.items?.slice(0, 2));
    age(run, 60); r = await finish(run, answers(run, 10));
    check('all right', r.json.result.correct === 10 && r.json.result.newBest === true, r.json.result);

    // ---- recognition ----
    run = await start('recognition');
    check('recognition: 8 questions to look at for 10 seconds, four topics and four first steps', run.items.length === 8 && run.recognitionSeconds === 10 && run.items.every((i) => i.question && i.topics.length === 4 && i.steps.length === 4), run.items?.[0]);
    age(run, 200);
    r = await finish(run, run.items.map((i, k) => ({ n: i.n, topic: i.topic, step: k === 0 ? i.steps.find((x) => x !== i.step) : i.step, ms: 8000 })));
    check('both the topic and the step must be right', r.json.result.correct === 7 && r.json.result.wrong.length === 1, r.json.result);

    // ---- private, and apart from mastery ----
    const other = await student();
    check('someone else\'s drill is not found', (await other.get(`/v1/drills/${run.id}`)).status === 404 && (await other.post(`/v1/drills/${run.id}/finish`, { answers: [] })).status === 404 && (await s.get('/v1/drills/nope')).status === 404);
    check('drills leave topic progress untouched', an(`select count(*) from answer_log where user_id='${s.id}'`) === '0');

    // ---- speed report (SP-06) ----
    r = await s.get('/v1/speed');
    check('no practice yet: an empty report', r.status === 200 && r.json.topics.length === 0, r.json);
    const log = (slug, n, right, seconds) => an(`insert into answer_log (user_id, topic_slug, session_id, question_no, correct, sure, seconds) select '${s.id}', '${slug}', gen_random_uuid(), g, g <= ${right}, false, ${seconds} from generate_series(1, ${n}) g`);
    log('percentages', 10, 9, 63); log('ratio-proportion', 10, 4, 20); log('number-sense-and-place-value', 10, 10, 90); log('profit-loss', 3, 3, 200);
    r = await s.get('/v1/speed');
    const by = (code) => r.json.topics.find((t) => t.topic.code === code);
    check('accurate but slow, against the topic target', by('Q9').flag === 'accurate_slow' && by('Q9').ratio === 1.4 && by('Q9').targetSeconds === 45 && by('Q9').medianSeconds === 63, by('Q9'));
    check('fast but careless', by('Q8').flag === 'fast_careless' && by('Q8').accuracyPercent === 40, by('Q8'));
    check('a drill topic shows its time without a flag, and few answers never flag', by('F1').flag === null && by('F1').targetSeconds === null && by('Q10').flag === null && by('Q10').enough === false, [by('F1'), by('Q10')]);
    check('flagged topics come first, named', r.json.topics.slice(0, 2).every((t) => t.flag && t.topic.name), r.json.topics.map((t) => [t.topic.code, t.flag]));
  } finally { cleanup(); }
  const left = students.map((x) => quiz(`select count(*) from drill_runs where user_id='${x.id}'`) + auth(`select count(*) from users where id='${x.id}'`)).join();
  check('the throwaway students and their drills are gone', /^(00,?)+$/.test(left), left);
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); cleanup(); process.exit(1); });
