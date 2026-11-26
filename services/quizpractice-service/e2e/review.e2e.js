// Spaced review, the mistake book and remedial lessons (R-12, R-13) through the student app's API (stack must be running):
//   node e2e/review.e2e.js
// Signs up a throwaway student and stands in for the passing of days by moving that student's due dates, then deletes them.
const path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 700)}`); };
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const psql = (svc, db, sql) => sh('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql]);
const quiz = (sql) => psql('quizpractice-service-db', 'quizpractice_db', sql);
const progress = (sql) => psql('analyticsprogress-service-db', 'analyticsprogress_db', sql);
const call = async (url, { method = 'GET', body, cookie } = {}) => {
  const r = await fetch(GW + url, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), setCookie: r.headers.getSetCookie?.() ?? [] };
};
const F1 = 'number-sense-and-place-value', F2 = 'squares-cubes', F3 = 'fast-multiplication-and-division';
const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date";
const day = (n = 0) => { const d = new Date(Date.now() + 5.5 * 3600_000); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

(async () => {
  const mobile = `9${String(crypto.randomInt(0, 1e9)).padStart(9, '0')}`;
  let userId = null, cookie = '';
  const cleanup = () => {
    if (!userId) return;
    quiz(['mistake_book', 'remedials', 'practice_sessions'].map((t) => `delete from ${t} where user_id='${userId}'`).join('; '));
    progress(['answer_log', 'topic_progress', 'topic_reviews', 'activity', 'streaks', 'topic_pace', 'pace_changes', 'retention_checks', 'v1_topic_starts', 'v1_lesson_progress'].map((t) => `delete from ${t} where user_id='${userId}'`).join('; '));
    psql('auth-service-db', 'auth_db', `delete from refresh_tokens where user_id='${userId}'; delete from users where id='${userId}'; delete from otp_codes where target like '%${mobile}'`);
  };
  try {
    const ch = await call('/v1/auth/otp', { method: 'POST', body: { destination: mobile, channel: 'sms' } });
    const code = (await call(`/v1/dev/last-otp?destination=${mobile}`)).json.code;
    const v = await call('/v1/auth/verify', { method: 'POST', body: { challengeId: ch.json.challengeId, code } });
    cookie = v.setCookie.map((c) => c.split(';')[0]).join('; ');
    userId = psql('auth-service-db', 'auth_db', `select id from users where mobile like '%${mobile}'`);
    check('(set-up) a throwaway student signs in', v.status === 200 && !!userId, [ch.json, v.json]);
    const get = (u) => call(u, { cookie });
    const post = (u, body) => call(u, { method: 'POST', body, cookie });

    const rows = quiz("select id, correct_key, topic_slug, array_to_string(array(select (o->>'key') || '=' || coalesce(o->>'mistake','') from jsonb_array_elements(options) o), ',') from questions where active");
    const bank = new Map(rows.split('\n').map((l) => { const [id, right, topic, opts] = l.split('|'); return [id, { right, topic, mistakes: new Map(opts.split(',').map((p) => p.split('='))) }]; }));
    const wrongKey = (id) => [...bank.get(id).mistakes.keys()].find((k) => k !== bank.get(id).right);
    const answer = (s, q, key, seconds = 12) => post(`/v1/practice/sessions/${s.session.id}/answers`, { questionId: q.id, optionKey: key, sure: true, seconds });
    const finish = (s) => post(`/v1/practice/sessions/${s.session.id}/finish`, {});
    const begin = async (body) => (await post('/v1/practice/sessions', body));
    // Practise a topic: the first `wrong` questions are answered wrongly.
    const practise = async (topicId, wrong = 0) => {
      const s = (await begin({ topicId })).json;
      for (const [i, q] of s.questions.entries()) await answer(s, q, i < wrong ? wrongKey(q.id) : bank.get(q.id).right);
      return (await finish(s)).json;
    };
    const review = async () => (await get('/v1/review')).json;

    check('review needs a sign-in', (await call('/v1/review')).status === 401);
    let r = await review();
    check('a new student has nothing due, no mistakes and no lessons', r.due?.length === 0 && r.upcoming.length === 0 && r.mistakes.open === 0 && r.mistakes.due === 0 && r.remedials.length === 0 && r.mixTopics === 0, r);
    for (const kind of ['review', 'mistakes']) {
      const x = await begin({ kind });
      check(`starting ${kind} with nothing due says so`, x.status === 409 && x.json.error === 'nothing_due', x);
    }
    check('an unknown kind is refused', (await begin({ kind: 'surprise' })).status === 400);

    // ---------------------------------------------------------------- spaced review (R-13, LP-08)
    await practise(F1); await practise(F1);                                   // Practised
    progress(`insert into topic_pace (user_id, topic_slug, stage, stage_since) values ('${userId}','${F1}','test', now()) on conflict (user_id, topic_slug) do update set stage='test', stage_since=now()`);
    r = await practise(F1);
    check('(set-up) one good session at test pace', r.progress.after === 'practised', r.progress);
    progress(`update answer_log set created_at = created_at - interval '2 days' where user_id='${userId}' and session_id='${r.sessionId}'`);
    r = await practise(F1);
    check('(set-up) a second one on another day: Mastered', r.progress.after === 'mastered', r.progress);
    r = await review();
    check('a mastered topic joins the review queue, due the next day', r.due.length === 0 && r.upcoming.length === 1 && r.upcoming[0].topic.code === 'F1' && r.upcoming[0].dueOn === day(1), r);
    await practise(F1);
    check('practising before it is due does not move the review', progress(`select step||' '||reviews_done||' '||(due_on - ${TODAY}) from topic_reviews where user_id='${userId}'`) === '0 0 1');

    const comeDue = () => progress(`update topic_reviews set due_on = ${TODAY} where user_id='${userId}' and topic_slug='${F1}'`);
    comeDue();
    r = await review();
    check('on its day it is due', r.due.length === 1 && r.due[0].topic.id === F1 && r.due[0].status === 'mastered' && r.due[0].hasQuestions === true, r.due);
    let s = await begin({ kind: 'review' });
    check('a review session: five questions of the due topic, each timed at the topic\'s pace, topic named', s.status === 201 && s.json.session.kind === 'review' && s.json.questions.length === 5
      && s.json.questions.every((q) => q.topicSlug === F1 && q.limitSeconds > 0 && !('correct' in q)), s.json);
    s = s.json;
    r = (await get(`/v1/practice/sessions/${s.session.id}`)).json;
    check('it can be resumed, and is called Mixed review', r.topic.name === 'Mixed review' && r.questions[0].topic.code === 'F1', r.topic);
    for (const q of s.questions) await answer(s, q, bank.get(q.id).right, 5);
    r = (await finish(s)).json;
    check('passed: the next review is 3 days away', r.kind === 'review' && r.progress === null && r.topics.length === 1 && r.topics[0].topic.code === 'F1'
      && r.topics[0].progress.review?.passed === true && r.topics[0].progress.review.nextOn === day(3) && r.topics[0].progress.review.dropped === false, r);
    check('nothing is due again today', (await begin({ kind: 'review' })).json.error === 'nothing_due');
    r = (await get(`/v1/practice/sessions/${s.session.id}/results`)).json;
    check('review results can be read later', r.topic.name === 'Mixed review' && r.correct === 5, r);

    comeDue();
    s = (await begin({ kind: 'review' })).json;
    for (const [i, q] of s.questions.entries()) await answer(s, q, i < 3 ? wrongKey(q.id) : bank.get(q.id).right);
    r = (await finish(s)).json;
    check('failed: the topic drops to Practised and comes back tomorrow', r.topics[0].progress.review?.passed === false && r.topics[0].progress.review.dropped === true
      && r.topics[0].progress.review.nextOn === day(1) && r.topics[0].progress.after === 'practised', r.topics[0].progress);
    const rm = (await get('/v1/roadmap')).json;
    check('the roadmap shows Practised, and the topic stays in the review queue', rm.topics.find((t) => t.id === F1).status === 'practised' && (await review()).upcoming.some((x) => x.topic.id === F1));
    r = await practise(F1);
    check('one good session does not give Mastered straight back', r.progress.after === 'practised', r.progress);

    // ---------------------------------------------------------------- mistake book (PC-06)
    r = (await get('/v1/practice/mistakes')).json;
    check('the three wrong answers are in the mistake book, due tomorrow', r.mistakes.length === 3 && r.steps === 5 && r.mistakes.every((m) => m.due === false && m.dueOn === day(1) && m.topic.code === 'F1' && m.stem), r);
    check('and counted on the review page', (await review()).mistakes.open === 3);
    quiz(`update mistake_book set due_on = ${TODAY} where user_id='${userId}'`);
    comeDue();
    const before = progress(`select reviews_done from topic_reviews where user_id='${userId}' and topic_slug='${F1}'`);
    s = (await begin({ kind: 'mistakes' })).json;
    check('a mistakes session holds exactly those questions, without a timer', s.questions?.length === 3 && s.questions.every((q) => q.limitSeconds === null) && s.session.kind === 'mistakes', s);
    await answer(s, s.questions[0], bank.get(s.questions[0].id).right, 900);
    r = await answer(s, s.questions[1], bank.get(s.questions[1].id).right, 900);
    check('however long it takes, nothing is over time', r.json.overTime === false, r.json);
    await answer(s, s.questions[2], wrongKey(s.questions[2].id));
    r = (await finish(s)).json;
    check('results of a mistakes session', r.kind === 'mistakes' && r.correct === 2 && r.topic.name === 'My mistakes', r);
    const book = quiz(`select question_id||' '||step||' '||times_wrong||' '||(due_on - ${TODAY}) from mistake_book where user_id='${userId}'`).split('\n');
    check('right ones come back in 3 days; the wrong one tomorrow, counted twice', book.includes(`${s.questions[0].id} 1 1 3`) && book.includes(`${s.questions[2].id} 0 2 1`), book);
    check('working through mistakes is not the topic\'s spaced review', progress(`select reviews_done from topic_reviews where user_id='${userId}' and topic_slug='${F1}'`) === before);
    quiz(`update mistake_book set step = 4, due_on = ${TODAY} where user_id='${userId}' and question_id='${s.questions[0].id}'`);
    s = (await begin({ kind: 'mistakes' })).json;
    await answer(s, s.questions[0], bank.get(s.questions[0].id).right); await finish(s);
    r = (await get('/v1/practice/mistakes')).json;
    check('passed at the last gap: it leaves the book', r.mistakes.length === 2 && !r.mistakes.some((m) => m.questionId === s.questions[0].id), r.mistakes.map((m) => m.questionId));

    // ---------------------------------------------------------------- remedial lesson and contrast set (MC-04)
    // A mistake that at least four open questions can show.
    const byCode = new Map();
    for (const [id, q] of bank) if (q.topic === F1 || q.topic === F2) for (const [k, c] of q.mistakes) if (c && k !== q.right) byCode.set(`${q.topic} ${c}`, [...(byCode.get(`${q.topic} ${c}`) ?? []), { id, key: k }]);
    const pick = [...byCode].map(([k, list]) => ({ topic: k.split(' ')[0], code: k.split(' ')[1], list: [...new Map(list.map((x) => [x.id, x])).values()] })).sort((a, b) => b.list.length - a.list.length)[0];
    check('(set-up) a mistake shared by several questions', pick && pick.list.length >= 4, pick);
    quiz(`delete from remedials where user_id='${userId}'; update session_answers set created_at = created_at - interval '20 days' where session_id in (select id from practice_sessions where user_id='${userId}')`);
    // Answer the chosen questions inside full-topic sessions; everything else in them is answered correctly.
    const makeMistake = async (n, skip = 0) => {
      const s = (await begin({ topicId: pick.topic, count: 10 })).json;
      const mine = new Map(pick.list.map((x) => [x.id, x.key]));
      let made = 0; const events = [];
      for (const q of s.questions) {
        if (mine.has(q.id) && made < n) { made++; events.push((await answer(s, q, mine.get(q.id))).json.remedials); }
      }
      return { s, made, events };
    };
    const until = async (total) => { const events = []; let made = 0; for (let i = 0; i < 12 && made < total; i++) { const x = await makeMistake(total - made); made += x.made; events.push(...x.events); if (x.made) await finish(x.s); } return events; };
    let events = await until(2);
    check('twice is not enough, and mistakes older than 14 days do not count', events.flat().filter((e) => e.type === 'opened' && e.code === pick.code).length === 0 && !(await review()).remedials.some((x) => x.code === pick.code), events);
    events = await until(1);
    const opened = events.flat().find((e) => e.code === pick.code && e.type === 'opened');
    check('the third time within 14 days opens a remedial lesson, said at once', !!opened && !!opened.title, events);
    await until(1);
    r = await review();
    const rem = r.remedials.find((x) => x.code === pick.code);
    check('one lesson per mistake, even if it happens again', r.remedials.filter((x) => x.code === pick.code).length === 1 && rem.need === 3 && rem.streak === 0 && rem.topic.code, r.remedials);
    r = await get(`/v1/practice/remedials/${rem.id}`);
    check('the lesson explains the mistake and shows the student\'s own wrong answers', r.status === 200 && r.json.title && r.json.description && r.json.yourQuestions.length >= 1 && r.json.yourQuestions.length <= 3
      && r.json.yourQuestions.every((q) => q.stem && q.yourAnswer && q.rightAnswer && q.yourAnswer !== q.rightAnswer), r.json);
    check('another lesson id is not found', (await get(`/v1/practice/remedials/${crypto.randomUUID()}`)).status === 404 && (await get('/v1/practice/remedials/nope')).status === 404);
    s = await begin({ kind: 'contrast', remedialId: rem.id });
    check('a contrast set: questions where that mistake is possible, no timer', s.status === 201 && s.json.questions.length >= 3 && s.json.questions.length <= 5
      && s.json.questions.every((q) => [...bank.get(q.id).mistakes.values()].includes(pick.code) && q.limitSeconds === null), s.json);
    s = s.json;
    await answer(s, s.questions[0], bank.get(s.questions[0].id).right);
    check('a right answer counts towards clearing', (await review()).remedials.find((x) => x.id === rem.id).streak === 1);
    await answer(s, s.questions[1], wrongKey(s.questions[1].id));
    check('a wrong one starts the count again', (await review()).remedials.find((x) => x.id === rem.id).streak === 0);
    await finish(s);
    s = (await begin({ kind: 'contrast', remedialId: rem.id })).json;
    let last = null;
    for (const q of s.questions.slice(0, 3)) last = await answer(s, q, bank.get(q.id).right);
    check('three right in a row clear it', last.json.remedials.some((e) => e.type === 'cleared' && e.id === rem.id), last.json);
    r = (await finish(s)).json;
    check('the results say the lesson was cleared', r.kind === 'contrast' && r.remedials.some((e) => e.type === 'cleared'), r.remedials);
    check('it leaves the review page and its contrast set closes', !(await review()).remedials.some((x) => x.id === rem.id) && (await begin({ kind: 'contrast', remedialId: rem.id })).json.error === 'remedial_not_found');
    events = await until(1);
    check('after clearing, one more slip does not reopen it', !events.flat().some((e) => e.type === 'opened' && e.code === pick.code), events);

    // ---------------------------------------------------------------- mixed practice (LP-09)
    progress(`insert into topic_progress (user_id, topic_slug, status, answers_total, answers_correct, mastered_at) select '${userId}', t, 'mastered', 20, 18, now() from unnest(array['${F1}','${F2}','${F3}']) t
      on conflict (user_id, topic_slug) do update set status='mastered', mastered_at=now()`);
    progress(`update topic_reviews set due_on = ${TODAY} + 30 where user_id='${userId}'`);
    r = await review();
    check('three mastered topics in a track switch on mixed practice', r.due.length === 0 && r.mixTopics === 3, r);
    s = await begin({ kind: 'review' });
    check('with nothing due, a mixed set of five from those topics', s.status === 201 && s.json.questions.length === 5 && s.json.questions.every((q) => [F1, F2, F3].includes(q.topicSlug)), s.json);
    s = s.json;
    for (const q of s.questions) await answer(s, q, bank.get(q.id).right);
    r = (await finish(s)).json;
    check('mixed practice is recorded topic by topic without counting as a review', r.topics.length >= 1 && r.topics.every((t) => t.progress.review === null) && progress(`select (due_on - ${TODAY})||' '||reviews_done from topic_reviews where user_id='${userId}' and topic_slug='${F1}'`) === '30 2', r.topics);
  } finally { cleanup(); }
  const left = userId ? [quiz(`select count(*) from mistake_book where user_id='${userId}'`), progress(`select count(*) from topic_reviews where user_id='${userId}'`), psql('auth-service-db', 'auth_db', `select count(*) from users where id='${userId}'`)].join('/') : '0/0/0';
  check('the throwaway student and everything about them are gone', left === '0/0/0', left);
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
