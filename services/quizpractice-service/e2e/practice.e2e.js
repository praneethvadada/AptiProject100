// The learning loop through the student app's API (stack must be running):  node e2e/practice.e2e.js
// Signs up a throwaway student, practises until topics become Practised and the next one opens, checks refusals and an outage,
// then deletes everything it created.
const path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 600)}`); };
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const psql = (svc, db, sql) => sh('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql]);
const call = async (url, { method = 'GET', body, cookie } = {}) => {
  const r = await fetch(GW + url, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), setCookie: r.headers.getSetCookie?.() ?? [] };
};
const correctKeys = () => new Map(psql('quizpractice-service-db', 'quizpractice_db', 'select id, correct_key from questions').split('\n').map((l) => l.split('|')));
const F1 = 'number-sense-and-place-value', F2 = 'squares-cubes', F3 = 'fast-multiplication-and-division';
const waitFor = async (fn, ms = 30000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return true; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 1000)); } return false; };

(async () => {
  const mobile = `9${String(crypto.randomInt(0, 1e9)).padStart(9, '0')}`;
  let userId = null, cookie = '';
  const cleanup = () => {
    if (!userId) return;
    psql('quizpractice-service-db', 'quizpractice_db', `delete from practice_sessions where user_id='${userId}'`);
    psql('analyticsprogress-service-db', 'analyticsprogress_db', ['answer_log', 'topic_progress', 'activity', 'streaks', 'topic_pace', 'pace_changes', 'retention_checks', 'v1_topic_starts', 'v1_lesson_progress'].map((t) => `delete from ${t} where user_id='${userId}'`).join('; '));
    psql('auth-service-db', 'auth_db', `delete from refresh_tokens where user_id='${userId}'; delete from users where id='${userId}'; delete from otp_codes where target like '%${mobile}'`);
  };
  try {
    // ---- a new student ----
    const ch = await call('/v1/auth/otp', { method: 'POST', body: { destination: mobile, channel: 'sms' } });
    const code = (await call(`/v1/dev/last-otp?destination=${mobile}`)).json.code;
    const v = await call('/v1/auth/verify', { method: 'POST', body: { challengeId: ch.json.challengeId, code } });
    cookie = v.setCookie.map((c) => c.split(';')[0]).join('; ');
    userId = psql('auth-service-db', 'auth_db', `select id from users where mobile like '%${mobile}'`);
    check('(set-up) a throwaway student signs in', v.status === 200 && !!userId, [ch.json, v.json]);
    const get = (u) => call(u, { cookie });
    const post = (u, body) => call(u, { method: 'POST', body, cookie });

    // ---- who may use it ----
    check('practice needs a sign-in', (await call(`/v1/practice/topics/${F1}`)).status === 401 && (await call('/v1/practice/sessions', { method: 'POST', body: { topicId: F1 } })).status === 401);

    // ---- before practising ----
    let r = await get(`/v1/practice/topics/${F1}`);
    check('an open topic: 15 questions (5 easy, 5 medium, 5 hard), not started, what Practised needs', r.status === 200 && r.json.locked === false && r.json.status === 'not_started'
      && r.json.questions.total === 15 && r.json.questions.easy === 5 && r.json.questions.medium === 5 && r.json.questions.hard === 5 && /Practised/.test(r.json.requirement), r.json);
    check('a new student is at the Learning pace: no timer', r.json.pace.stage === 'learning' && r.json.pace.limitSeconds === null && r.json.targetSeconds === null, r.json.pace);
    r = await get(`/v1/practice/topics/${F3}`);
    check('a locked topic says what it needs', r.json.locked === true && r.json.lock.needs.map((n) => n.code).sort().join() === 'F1,F2', r.json.lock);
    check('unknown topic', (await get('/v1/practice/topics/nope')).status === 404);

    r = await post('/v1/practice/sessions', { topicId: F3 });
    check('a locked topic cannot be practised', r.status === 423 && r.json.error === 'topic_locked' && /opens after/.test(r.json.message), r);
    r = await post('/v1/practice/sessions', { topicId: 'english-basics-parts-of-speech-tenses-agreement' });
    check('an open topic with no questions says so', r.status === 409 && r.json.error === 'no_questions', r);
    check('a bad level is refused', (await post('/v1/practice/sessions', { topicId: F1, level: 4 })).status === 400);

    // ---- one level only ----
    r = await post('/v1/practice/sessions', { topicId: F1, level: 2 });
    check('a medium-level session has only medium questions', r.status === 201 && r.json.questions.length === 5 && r.json.questions.every((x) => x.level === 2), r.json.questions?.map((x) => x.level));

    // ---- a full session ----
    const keys = correctKeys();
    const start = async (topicId) => (await post('/v1/practice/sessions', { topicId })).json;
    const answerAll = async (s, { wrongFirst = 0, seconds = 12 } = {}) => {
      const out = [];
      for (const [i, q] of s.questions.entries()) {
        const right = keys.get(q.id);
        const key = i < wrongFirst ? ['A', 'B', 'C', 'D'].find((k) => k !== right) : right;
        out.push(await post(`/v1/practice/sessions/${s.session.id}/answers`, { questionId: q.id, optionKey: key, sure: true, seconds }));
      }
      return out;
    };
    let s = await start(F1);
    check('a session has 10 questions with hints and no answers inside', s.questions?.length === 10 && s.questions.every((q) => q.hint && q.options.length === 4 && !('correct' in q) && q.options.every((o) => !('mistake' in o))), s.questions?.[0]);
    r = await get(`/v1/practice/sessions/${s.session.id}`);
    check('the session can be fetched again (resume), with the topic named', r.status === 200 && r.json.topic.code === 'F1' && r.json.answers.length === 0);
    check('finishing with nothing answered is refused', (await post(`/v1/practice/sessions/${s.session.id}/finish`, {})).json.error === 'nothing_answered');

    const q0 = s.questions[0], right0 = keys.get(q0.id), wrong0 = ['A', 'B', 'C', 'D'].find((k) => k !== right0);
    r = await post(`/v1/practice/sessions/${s.session.id}/answers`, { questionId: q0.id, optionKey: wrong0, sure: true, seconds: 500 });
    check('wrong answer: the right one, a worked solution and a shortcut come back', r.status === 200 && r.json.correct === false && r.json.correctKey === right0 && r.json.solution && r.json.shortcut, r.json);
    check('at the Learning pace nothing is ever over time', r.json.overTime === false, r.json);
    r = await post(`/v1/practice/sessions/${s.session.id}/answers`, { questionId: q0.id, optionKey: right0, sure: true, seconds: 1 });
    check('a question cannot be answered twice', r.status === 409 && r.json.error === 'already_answered', r);
    const wrongSomewhere = await (async () => {   // find a wrong option that names a mistake
      for (const q of s.questions.slice(1, 4)) {
        const row = psql('quizpractice-service-db', 'quizpractice_db', `select o->>'key' from questions, jsonb_array_elements(options) o where id='${q.id}' and o->>'mistake' is not null limit 1`);
        if (row) return { q, key: row };
      }
      return null;
    })();
    r = await post(`/v1/practice/sessions/${s.session.id}/answers`, { questionId: wrongSomewhere.q.id, optionKey: wrongSomewhere.key, sure: false, seconds: 9 });
    check('the mistake behind a wrong option is named and explained', r.json.correct === false && r.json.mistake?.title && r.json.mistake?.why, r.json);
    for (const q of s.questions.filter((x) => x.id !== q0.id && x.id !== wrongSomewhere.q.id)) await post(`/v1/practice/sessions/${s.session.id}/answers`, { questionId: q.id, optionKey: keys.get(q.id), sure: true, seconds: 10 });
    r = await post(`/v1/practice/sessions/${s.session.id}/finish`, {});
    check('results: 8 of 10, sure-but-wrong listed, progress recorded as Learning', r.status === 200 && r.json.correct === 8 && r.json.total === 10 && r.json.sureWrong.length === 1 && r.json.progress.after === 'learning' && r.json.progress.answeredTotal === 10, r.json);
    const again = await post(`/v1/practice/sessions/${s.session.id}/finish`, {});
    check('finishing again gives the same result and records nothing twice', again.status === 200 && again.json.correct === 8 && again.json.progress.answeredTotal === 10, again.json);
    r = await get(`/v1/practice/sessions/${s.session.id}/results`);
    check('results can be read later, with the topic named', r.status === 200 && r.json.topic.code === 'F1' && r.json.correct === 8);
    check('a finished session takes no more answers', (await post(`/v1/practice/sessions/${s.session.id}/answers`, { questionId: q0.id, optionKey: 'A', sure: true, seconds: 1 })).json.error === 'session_completed');
    check('someone else\'s (or an unknown) session is not found', (await get(`/v1/practice/sessions/${crypto.randomUUID()}`)).status === 404);

    // ---- Practised, pace moves up, and the next topic opens ----
    s = await start(F1); await answerAll(s);
    r = await post(`/v1/practice/sessions/${s.session.id}/finish`, {});
    check('after 20 answers at 90% the topic is Practised', r.json.progress.newStatus === 'practised' && r.json.progress.answeredTotal === 20, r.json.progress);
    check('and the pace moves up from Learning to Steady', r.json.progress.paceChange?.from === 'learning' && r.json.progress.paceChange?.to === 'steady', r.json.progress.paceChange);
    r = await get(`/v1/practice/topics/${F1}`);
    check('Steady pace now has a time limit', r.json.pace.stage === 'steady' && r.json.pace.limitSeconds > 0 && r.json.status === 'practised', r.json.pace);

    s = await start(F2); await answerAll(s); await post(`/v1/practice/sessions/${s.session.id}/finish`, {});
    check('F3 stays locked while only one of its two topics is Practised', (await get(`/v1/practice/topics/${F3}`)).json.locked === true);
    s = await start(F2); await answerAll(s);
    r = await post(`/v1/practice/sessions/${s.session.id}/finish`, {});
    check('F2 Practised: the results say F3 has opened', r.json.progress.newStatus === 'practised' && r.json.progress.topicsOpened.some((t) => t.slug === F3), r.json.progress);
    check('F3 can now be practised', (await post('/v1/practice/sessions', { topicId: F3 })).status === 201);
    const rm = (await get('/v1/roadmap')).json, by = (id) => rm.topics.find((t) => t.id === id);
    check('the roadmap shows it: F1 and F2 practised, F3 open, question counts', by(F1).status === 'practised' && by(F2).status === 'practised' && by(F3).locked === false && by(F3).questionCount === 15 && rm.summary.practised === 2, [by(F1).status, by(F3), rm.summary]);

    // ---- the progress service is down while finishing ----
    s = await start(F3); await answerAll(s);
    sh('docker', ['compose', 'stop', 'analyticsprogress-service']);
    r = await post(`/v1/practice/sessions/${s.session.id}/finish`, {});
    check('progress unavailable: the finish is refused, the session stays open', r.status === 503 && r.json.error === 'progress_unavailable', r);
    sh('docker', ['compose', 'start', 'analyticsprogress-service']);
    const ok = await waitFor(async () => { const x = await post(`/v1/practice/sessions/${s.session.id}/finish`, {}); if (x.status === 200) { r = x; return true; } return false; });
    check('once it is back, finishing works and nothing is lost', ok && r.json.correct === 10 && r.json.progress.answeredTotal === 10, r.json);
  } finally {
    try { sh('docker', ['compose', 'start', 'analyticsprogress-service']); } catch { /* already running */ }
    cleanup();
  }
  const left = userId ? psql('analyticsprogress-service-db', 'analyticsprogress_db', `select count(*) from answer_log where user_id='${userId}'`) + '/' + psql('auth-service-db', 'auth_db', `select count(*) from users where id='${userId}'`) : '0/0';
  check('the throwaway student and their answers are gone', left === '0/0', left);
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
