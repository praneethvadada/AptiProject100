// The daily plan (R-08) through the student app's API (stack must be running):  node e2e/today.e2e.js
// Throwaway students work through a day; passing days are stood in for by moving their own records back. Cleans up.
const path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 700)}`); };
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const psql = (svc, db, sql) => sh('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql]);
const auth = (sql) => psql('auth-service-db', 'auth_db', sql);
const an = (sql) => psql('analyticsprogress-service-db', 'analyticsprogress_db', sql);
const quiz = (sql) => psql('quizpractice-service-db', 'quizpractice_db', sql);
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
const MINE = ['daily_plans', 'plans', 'answer_log', 'topic_progress', 'topic_reviews', 'activity', 'streaks', 'topic_pace', 'pace_changes', 'retention_checks', 'v1_topic_starts', 'v1_lesson_progress'];
const cleanup = () => {
  for (const { id, mobile } of students) {
    quiz(['mistake_book', 'remedials', 'practice_sessions'].map((t) => `delete from ${t} where user_id='${id}'`).join('; '));
    an(MINE.map((t) => `delete from ${t} where user_id='${id}'`).join('; '));
    auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'; delete from otp_codes where target like '%${mobile}'`);
  }
};
const F1 = 'number-sense-and-place-value', F2 = 'squares-cubes';
const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date";
const practised = (id, slug) => an(`insert into topic_progress (user_id, topic_slug, status) values ('${id}','${slug}','practised') on conflict (user_id, topic_slug) do update set status='practised'`);

(async () => {
  try {
    check('the daily plan needs a sign-in', (await call('/v1/today')).status === 401);
    const bank = new Map(quiz('select id, correct_key, topic_slug from questions where active').split('\n').map((l) => { const [id, right, topic] = l.split('|'); return [id, { right, topic }]; }));
    const wrong = (id) => ['A', 'B', 'C', 'D'].find((k) => k !== bank.get(id).right);

    // ---- a new student's first day ----
    const a = await student();
    const today = async (who = a) => (await who.get('/v1/today')).json;
    const item = (d, id) => d.items.find((i) => i.id === id);
    const run = async (who, body, wrongFirst = 0) => {
      const started = await who.post('/v1/practice/sessions', body);
      const s = started.json;
      if (!s.questions) throw new Error(`could not start ${JSON.stringify(body)}: ${started.status} ${JSON.stringify(s)}`);
      for (const [i, q] of s.questions.entries()) await who.post(`/v1/practice/sessions/${s.session.id}/answers`, { questionId: q.id, optionKey: i < wrongFirst ? wrong(q.id) : bank.get(q.id).right, sure: true, seconds: 8 });
      return { s, result: (await who.post(`/v1/practice/sessions/${s.session.id}/finish`, {})).json };
    };
    let d = await today();
    check('about 50 minutes: warm-up 8, new learning 30, review 12', d.minutes.daily === 50 && d.minutes.warmup === 8 && d.minutes.newLearning === 30 && d.minutes.review === 12, d.minutes);
    check('the first open topic with something to do is today\'s', d.topic?.code === 'F1' && d.week === null, d.topic);
    check('warm-up and practice to do; nothing to review yet', d.items.map((i) => i.id).join() === 'warmup,practise' && d.done === 0 && d.total === 2 && item(d, 'warmup').minutes === 8 && item(d, 'practise').minutes === 30 && item(d, 'practise').questions === 10, d.items);
    check('the warm-up leans to foundation skills that are open', d.warmup.focus.length >= 1 && d.warmup.focus.every((f) => ['F1', 'F2'].includes(f.code)) && d.streak === 0 && d.remedial === null, d.warmup);
    const focus = d.warmup.focus.map((f) => f.code).join();

    // ---- the warm-up ----
    const w = (await a.post('/v1/practice/sessions', { kind: 'warmup' })).json;
    check('a warm-up: 11 questions from open foundation skills, both included', w.session?.kind === 'warmup' && w.questions.length === 11 && w.questions.every((q) => [F1, F2].includes(q.topicSlug)) && new Set(w.questions.map((q) => q.topicSlug)).size === 2 && new Set(w.questions.map((q) => q.id)).size === 11, w);
    check('at the Learning pace it has no timer', w.questions.every((q) => q.limitSeconds === null));
    let r = (await a.get(`/v1/practice/sessions/${w.session.id}`)).json;
    check('it is called Warm-up', r.topic.name === 'Warm-up', r.topic);
    for (const [i, q] of w.questions.entries()) await a.post(`/v1/practice/sessions/${w.session.id}/answers`, { questionId: q.id, optionKey: i < 2 ? wrong(q.id) : bank.get(q.id).right, sure: false, seconds: 8 });
    check('half done is not done', item(await today(), 'warmup').done === false);
    r = (await a.post(`/v1/practice/sessions/${w.session.id}/finish`, {})).json;
    check('finishing records it topic by topic', r.kind === 'warmup' && r.topic.name === 'Warm-up' && r.topics.length === 2 && r.correct === 9, r);
    d = await today();
    check('the warm-up is ticked; one item alone is no streak yet', item(d, 'warmup').done === true && d.done === 1 && d.streak === 0, d);
    check('and still names the skills it was planned around', d.warmup.focus.map((f) => f.code).join() === focus, [focus, d.warmup.focus]);

    // ---- new learning ----
    await run(a, { topicId: F1 });
    d = await today();
    check('practising today\'s topic ticks it, and the topic does not change', item(d, 'practise').done === true && d.topic.code === 'F1' && d.done === 2 && d.total === 2, d);
    check('warm-up plus one more item: a one-day streak', d.streak === 1, d.streak);
    practised(a.id, F1);
    d = await today();
    check('even once practised, today\'s topic stays for the day', d.topic.code === 'F1' && item(d, 'practise').done === true, d.topic);

    // ---- mistakes and review join when due ----
    quiz(`update mistake_book set due_on = ${TODAY} where user_id='${a.id}'`);
    an(`insert into topic_progress (user_id, topic_slug, status, mastered_at) values ('${a.id}','${F1}','mastered', now()) on conflict (user_id, topic_slug) do update set status='mastered', mastered_at=now();
        insert into topic_reviews (user_id, topic_slug, step, due_on) values ('${a.id}','${F1}',0,${TODAY}) on conflict (user_id, topic_slug) do update set due_on=${TODAY}`);
    d = await today();
    check('a due topic and due mistakes appear, sharing the review minutes', item(d, 'review')?.topics === 1 && item(d, 'review').done === false && item(d, 'mistakes')?.due >= 2 && item(d, 'review').minutes + item(d, 'mistakes').minutes === 12 && d.total === 4, d.items);
    // Mistakes first: a warm-up or review can answer the same due questions, which would leave none for the mistake book.
    await run(a, { kind: 'mistakes' });
    await run(a, { kind: 'warmup' });
    check('a warm-up never counts as a topic\'s spaced review', an(`select reviews_done from topic_reviews where user_id='${a.id}' and topic_slug='${F1}'`) === '0');
    await run(a, { kind: 'review' });
    d = await today();
    check('both are ticked: the day is done', item(d, 'review').done && item(d, 'mistakes').done && d.done === d.total, d.items);

    // ---- the next day ----
    an(`update daily_plans set day = day - 1 where user_id='${a.id}'; update answer_log set created_at = created_at - interval '1 day' where user_id='${a.id}'`);
    d = await today();
    // F2, unless the warm-ups (which are practice too) have already made it Practised, which opens F3.
    const f2 = an(`select coalesce(max(status), 'not_started') from topic_progress where user_id='${a.id}' and topic_slug='${F2}'`);
    check('a new day starts unticked, with a new topic', d.done === 0 && d.topic.code === (f2 === 'practised' ? 'F3' : 'F2') && item(d, 'warmup').done === false, [f2, d.topic]);
    check('yesterday counts towards the streak', d.streak === 1, d.streak);
    an(`update answer_log set created_at = created_at - interval '1 day' where user_id='${a.id}'`);
    check('a missed day ends it', (await today()).streak === 0);

    // ---- a topic with a lesson ----
    const b = await student();
    practised(b.id, F1);
    d = await today(b);
    check('learn then practise, two parts a day', d.topic.code === 'F2' && item(d, 'learn')?.fromPart === 1 && item(d, 'learn').toPart === 2 && item(d, 'learn').minutes === 15 && item(d, 'practise').minutes === 15, d.items);
    await b.get(`/v1/content/topics/${F2}/lesson`);
    await b.post(`/v1/content/topics/${F2}/progress`, { chunkOrder: 0 });
    check('one part read is not enough', item(await today(b), 'learn').done === false);
    await b.post(`/v1/content/topics/${F2}/progress`, { chunkOrder: 1 });
    d = await today(b);
    check('two parts read ticks it, and the wording stays for the day', item(d, 'learn').done === true && item(d, 'learn').fromPart === 1, d.items);
    an(`update daily_plans set day = day - 1 where user_id='${b.id}'`);
    d = await today(b);
    check('next day it carries on from part 3', item(d, 'learn').fromPart === 3 && item(d, 'learn').toPart === 4 && item(d, 'learn').done === false, d.items);

    // ---- the free plan's two new lessons a week ----
    const c = await student();
    practised(c.id, F1);
    an(`insert into v1_topic_starts (user_id, topic_id) values ('${c.id}','used-lesson-one'), ('${c.id}','used-lesson-two')`);
    d = await today(c);
    check('with this week\'s lessons used, the new lesson is left out but practice stays', d.topic?.code === 'F2' && !item(d, 'learn') && !!item(d, 'practise'), d);

    // ---- with a study plan ----
    const p = await student();
    const topics = (await p.get('/v1/roadmap')).json.topics;
    const modes = Object.fromEntries(topics.map((t) => [t.id, t.trackCode === 'F' ? 'test_out' : 'full']));
    an(`insert into plans (user_id, start_date, placement, modes) values ('${p.id}', date_trunc('week', ${TODAY})::date, '{"clusters":[],"areas":[],"foundations":{}}', '${JSON.stringify(modes)}')`);
    for (const t of topics.filter((x) => x.trackCode === 'F')) an(`insert into topic_progress (user_id, topic_slug, status, mastered_at, tested_out_at) values ('${p.id}','${t.id}','mastered', now(), now())`);
    const plan = (await p.get('/v1/plan')).json;
    d = await today(p);
    const order = plan.weeks.flatMap((x) => x.topics);
    const firstReady = order.find((t) => !t.locked && (topics.find((x) => x.id === t.id).questionCount > 0 || topics.find((x) => x.id === t.id).lessonStatus === 'published'));
    check('with a plan, today\'s topic is the first ready one in its order, never a skipped one', d.week === 1 && d.totalWeeks === 12 && d.topic?.id === firstReady?.id && !d.topic.code.startsWith('F'), [d.topic, firstReady?.code]);
    check('skipped foundations still warm up', !!item(d, 'warmup') && d.warmup.focus.every((f) => f.code.startsWith('F')), d.warmup);
  } finally { cleanup(); }
  const left = students.map((x) => an(`select count(*) from daily_plans where user_id='${x.id}'`) + auth(`select count(*) from users where id='${x.id}'`)).join();
  check('the throwaway students and their records are gone', /^(00,?)+$/.test(left), left);
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); cleanup(); process.exit(1); });
