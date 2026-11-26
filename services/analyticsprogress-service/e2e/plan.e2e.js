// Placement and the study plan (R-07) through the student app's API (stack must be running):  node e2e/plan.e2e.js
// Throwaway students take the real baseline test, then build their plans. A throwaway batch is made for one of them. Cleans up.
const path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..', '..');
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 700)}`); };
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const psql = (svc, db, sql) => sh('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql]);
const auth = (sql) => psql('auth-service-db', 'auth_db', sql);
const an = (sql) => psql('analyticsprogress-service-db', 'analyticsprogress_db', sql);
const call = async (url, { method = 'GET', body, cookie } = {}) => {
  const r = await fetch(GW + url, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), setCookie: r.headers.getSetCookie?.() ?? [] };
};
const students = [];
let batchId = null;
async function student() {
  const mobile = `9${String(crypto.randomInt(0, 1e9)).padStart(9, '0')}`;
  const ch = await call('/v1/auth/otp', { method: 'POST', body: { destination: mobile, channel: 'sms' } });
  const code = (await call(`/v1/dev/last-otp?destination=${mobile}`)).json.code;
  const v = await call('/v1/auth/verify', { method: 'POST', body: { challengeId: ch.json.challengeId, code } });
  const cookie = v.setCookie.map((c) => c.split(';')[0]).join('; ');
  const id = auth(`select id from users where mobile like '%${mobile}'`);
  if (!id) throw new Error('could not create the throwaway student');
  students.push({ id, mobile });
  return { id, get: (u) => call(u, { cookie }), post: (u, body) => call(u, { method: 'POST', body, cookie }), put: (u, body) => call(u, { method: 'PUT', body, cookie }) };
}
const cleanup = () => {
  for (const { id, mobile } of students) {
    psql('assessment-service-db', 'assessment_db', `delete from attempts where user_id='${id}'`);
    an(['plans', 'topic_progress', 'topic_reviews', 'answer_log', 'activity', 'streaks', 'topic_pace', 'pace_changes', 'retention_checks', 'v1_topic_starts', 'v1_lesson_progress'].map((t) => `delete from ${t} where user_id='${id}'`).join('; '));
    auth(`delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'; delete from otp_codes where target like '%${mobile}'`);
  }
  if (batchId) auth(`delete from batches where id='${batchId}'`);
};
const bank = () => new Map(psql('assessment-service-db', 'assessment_db', 'select id, correct_key, section, topic_code from questions').split('\n').map((l) => { const [id, key, section, code] = l.split('|'); return [id, { key, section, code }]; }));
// Takes the whole baseline. answer(info) -> { right: bool, seconds } or null to leave the question.
async function takeBaseline(s, answer) {
  const B = bank(), device = 'device-plan-e2e';
  let view = (await s.post('/v1/baseline/start', { deviceId: device })).json;
  for (let stage = 1; stage <= 2; stage++) {
    const changes = view.part.questions.flatMap((q) => {
      const info = B.get(q.id), a = answer(info);
      return a ? [{ questionId: q.id, optionKey: a.right ? info.key : ['A', 'B', 'C', 'D'].find((k) => k !== info.key), flagged: false, seconds: a.seconds, at: Date.now() }] : [];
    });
    if (changes.length) await s.put('/v1/baseline/answers', { deviceId: device, stage, changes });
    await s.post(`/v1/baseline/parts/${stage}/submit`, { deviceId: device });
    if (stage === 1) view = (await s.post('/v1/baseline/parts/2/start', { deviceId: device })).json;
  }
}
const inOrder = (plan, roadmap) => {
  const week = new Map(plan.weeks.flatMap((w) => w.topics.map((t) => [t.id, w.week])));
  return roadmap.topics.flatMap((t) => t.prerequisites.filter((p) => week.has(t.id) && week.has(p) && week.get(p) > week.get(t.id)).map((p) => `${t.code}<-${p}`));
};
const day = (n = 0) => { const d = new Date(Date.now() + 5.5 * 3600_000); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

(async () => {
  try {
    check('the plan needs a sign-in', (await call('/v1/plan')).status === 401 && (await call('/v1/placement')).status === 401);
    const s = await student();
    let r = await s.get('/v1/placement');
    check('no placement before the baseline', r.status === 409 && r.json.error === 'baseline_not_finished', r);
    check('no plan yet', (await s.get('/v1/plan')).json.built === false);
    check('and none can be built', (await s.post('/v1/plan', {})).json.error === 'baseline_not_finished');

    // Strong in foundations, ratio and data; money questions right but slow; logical all wrong; verbal left blank.
    await takeBaseline(s, (q) => {
      if (q.section === 'foundations' || q.section === 'di' || ['Q8', 'Q9', 'Q14'].includes(q.code)) return { right: true, seconds: 8 };
      if (['Q10', 'Q11', 'Q12'].includes(q.code)) return { right: true, seconds: 900 };
      if (q.section === 'logical') return { right: false, seconds: 30 };
      if (q.section === 'quant') return { right: false, seconds: 30 };
      return null;
    });
    r = await s.get('/v1/placement');
    const p = r.json, cl = (k) => p.clusters.find((x) => x.key === k), area = (k) => p.areas.find((x) => x.key === k);
    check('placement: five areas and every topic group', r.status === 200 && p.built === false && p.areas.length === 5 && p.clusters.length === 25, p);
    check('strong groups are tested out; right but slow gets a quick review; wrong or blank is learnt', cl('Q-ratio').mode === 'test_out' && cl('Q-money').mode === 'quick_review' && cl('Q-money').reason === 'slow'
      && cl('L-series').mode === 'full' && cl('V-grammar').mode === 'full' && cl('D-charts').mode === 'test_out' && cl('D-sets').reason === 'not_asked', [cl('Q-ratio'), cl('Q-money'), cl('L-series'), cl('D-sets')]);
    check('topics are named', cl('Q-ratio').topics.map((t) => t.code).join() === 'Q8,Q9,Q13,Q14', cl('Q-ratio').topics);
    check('areas are summed up, and skipping the foundations is offered', area('foundations').mode === 'test_out' && area('logical').mode === 'full' && area('verbal').answered === 0 && p.foundations.eligible === true && p.skipFoundations === true, [p.foundations, p.areas.map((a) => [a.key, a.mode])]);

    r = await s.post('/v1/plan', { skipFoundations: true });
    const plan = r.json;
    const out = plan.testedOut?.map((t) => t.code) ?? [];
    check('building the plan: 10 foundations, 4 ratio and 6 data topics are tested out', r.status === 200 && plan.built === true && out.length === 20 && ['F1', 'F10', 'Q13', 'D6'].every((c) => out.includes(c)) && !out.includes('Q10'), out);
    check('they are Mastered', plan.testedOut.every((t) => t.status === 'mastered') && plan.summary.mastered === 20 && an(`select count(*) from topic_progress where user_id='${s.id}' and status='mastered' and tested_out_at is not null`) === '20', plan.summary);
    const due = an(`select (due_on - (now() at time zone 'Asia/Kolkata')::date), count(*) from topic_reviews where user_id='${s.id}' group by 1 order by 1`).split('\n');
    check('and join spaced review, at most three falling due each day from tomorrow', due.join(' ') === '1|3 2|3 3|3 4|3 5|3 6|3 7|2', due);
    const planned = plan.weeks.flatMap((w) => w.topics);
    check('the other 58 topics are in 12 weeks, week 1 starting this week', planned.length === 58 && plan.totalWeeks === 12 && plan.hoursPerWeek === 6 && plan.currentWeek === 1 && !plan.tooTight && !planned.some((t) => out.includes(t.code)), { n: planned.length, plan: plan.totalWeeks });
    check('what was skipped is filled from later weeks: no teaching week is empty', plan.weeks.slice(0, 11).every((w) => w.topics.length > 0), plan.weeks.map((w) => w.topics.length));
    check('quick reviews are marked', planned.find((t) => t.code === 'Q10')?.mode === 'quick_review' && planned.find((t) => t.code === 'L1')?.mode === 'full');
    const roadmap = (await s.get('/v1/roadmap')).json;
    check('prerequisite order is kept', inOrder(plan, roadmap).length === 0, inOrder(plan, roadmap));
    check('the roadmap shows them mastered, and what they open is unlocked', roadmap.topics.find((t) => t.code === 'F1').status === 'mastered' && roadmap.topics.find((t) => t.code === 'Q1').locked === false && roadmap.summary.mastered === 20, roadmap.summary);
    const again = (await s.post('/v1/plan', { skipFoundations: false })).json;
    check('building again changes nothing', again.builtAt === plan.builtAt && again.testedOut.length === 20);
    check('the placement is now fixed', (await s.get('/v1/placement')).json.built === true);
    const review = (await s.get('/v1/review')).json;
    check('review shows them coming up', review.due.length === 0 && review.upcoming.length > 0 && review.upcoming[0].dueOn === day(1), review.upcoming?.slice(0, 2));

    // ---- a student in a 6-week batch with 4 hours a week, already two weeks in ----
    const t = await student();
    batchId = auth(`insert into batches (college_id, name, programme_weeks, hours_per_week, starts_on) select id, 'E2E plan ${Date.now()}', 6, 4, '${day(-15)}' from colleges limit 1 returning id`).split('\n')[0];
    auth(`update users set batch_id='${batchId}' where id='${t.id}'`);
    await takeBaseline(t, () => null);
    r = await t.get('/v1/placement');
    check('with nothing answered nothing is skipped', r.json.clusters.every((k) => k.mode === 'full') && r.json.foundations.eligible === false && r.json.skipFoundations === false, r.json.foundations);
    r = await t.post('/v1/plan', { skipFoundations: true });
    const b = r.json;
    check('asking to skip without being eligible skips nothing', b.testedOut?.length === 0 && b.weeks.flatMap((w) => w.topics).length === 78, b.testedOut);
    check('the plan follows the batch: 6 weeks, 4 hours, week 3 now', b.totalWeeks === 6 && b.hoursPerWeek === 4 && b.currentWeek === 3 && b.startDate === day(-15), { t: b.totalWeeks, h: b.hoursPerWeek, w: b.currentWeek, s: b.startDate });
    check('and says that 4 hours are not enough', b.tooTight === true && b.hoursNeeded > 4, b.hoursNeeded);
    check('order is still kept, and earlier weeks count as behind', inOrder(b, roadmap).length === 0 && b.summary.behind === b.weeks[0].topics.length + b.weeks[1].topics.length, b.summary);
    auth(`update batches set programme_weeks = 16, hours_per_week = 8 where id='${batchId}'`);
    await new Promise((res) => setTimeout(res, 100));
    r = await t.get('/v1/plan');
    check('a change to the batch refits the plan', r.json.totalWeeks === 16 && r.json.hoursPerWeek === 8 && r.json.tooTight === false && inOrder(r.json, roadmap).length === 0, { t: r.json.totalWeeks, tight: r.json.tooTight });
  } finally { cleanup(); }
  const left = students.map((x) => an(`select count(*) from plans where user_id='${x.id}'`) + auth(`select count(*) from users where id='${x.id}'`)).join();
  check('the throwaway students, their plans and the batch are gone', left === '00,00' && (!batchId || auth(`select count(*) from batches where id='${batchId}'`) === '0'), left);
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); cleanup(); process.exit(1); });
