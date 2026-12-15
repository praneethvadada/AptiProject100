// Prerequisite locks and early open through the gateway (stack must be running):  node e2e/locks.e2e.js
// Temporarily assigns the dummy trainer to a batch, opens and withdraws topics, and puts everything back.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), crypto = require('crypto');
const DUMMY = require('../../../scripts/dummy-accounts');
const ROOT = path.join(__dirname, '..', '..', '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 500)}`); };
const call = async (url, m, t, b, cookie) => {
  const r = await fetch(GW + url, { method: m, headers: { ...(t ? { Authorization: 'Bearer ' + t } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(b ? { 'Content-Type': 'application/json' } : {}) }, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), setCookie: r.headers.getSetCookie?.() ?? [] };
};
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const psql = (svc, db, sql) => sh('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql]);
const inside = (service, js) => JSON.parse(sh('docker', ['compose', 'exec', '-T', service, 'node', '-e', js]));
const internal = (service, urlPath) => inside(service, `fetch('http://localhost:${service === 'analyticsprogress-service' ? 4007 : 4002}${urlPath}',{headers:{'x-internal-key':process.env.INTERNAL_KEY}}).then(r=>r.text()).then(console.log)`);
const locksOf = (uid) => internal('analyticsprogress-service', `/internal/v1/locks/${uid}`);
const unlocked = (uid, slug) => internal('analyticsprogress-service', `/internal/unlock?userId=${uid}&topic=${slug}`);
const open = (t, body) => call('/api/analyticsprogress/openings', 'POST', t, body);

(async () => {
  const A = (await call('/api/auth/login', 'POST', null, { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD })).json.accessToken;
  const T = (await call('/api/auth/login', 'POST', null, { email: DUMMY.STAFF.trainer, password: DUMMY.PASSWORDS.trainer })).json.accessToken;
  const trainerId = psql('auth-service-db', 'auth_db', `select id from users where email='${DUMMY.STAFF.trainer}'`);
  const students = psql('auth-service-db', 'auth_db', "select id, batch_id, right(mobile, 10) from users where role='student' and batch_id is not null order by created_at").split('\n').map((l) => l.split('|'));
  const [studentId, batchId, mobile] = students[0];
  const [otherStudent, otherBatch] = students.find((s) => s[1] !== batchId) ?? [];
  if (!studentId) { console.log('SKIP  no student in a batch'); process.exit(0); }

  const wipe = async () => {   // a previous run that stopped half way
    await call(`/api/auth/admin/batches/${batchId}/trainers/${trainerId}`, 'DELETE', A);
    const live = (await call(`/api/analyticsprogress/openings?batchId=${batchId}`, 'GET', A)).json.openings ?? [];
    for (const o of live) await call(`/api/analyticsprogress/openings/${o.id}`, 'DELETE', A, { reason: 'test cleanup' });
  };
  await wipe();

  // pick two topics that are locked for this student, and one that is open
  const lk = await locksOf(studentId);
  const lockedSlugs = Object.entries(lk.topics).filter(([, v]) => v.locked).map(([k]) => k);
  const [t1, t2] = lockedSlugs;
  const openSlug = 'number-sense-and-place-value'; // F1: no prerequisites
  check('the student has locked topics (the real roadmap is in force)', lockedSlugs.length > 40 && lk.requiredLevel === 'practised', { locked: lockedSlugs.length, level: lk.requiredLevel });
  const q = lk.topics[t1];
  check('a locked topic says what it needs, with each one\'s progress', q.needs.length >= 1 && q.needs.every((n) => n.name && n.status), q);
  check('prerequisite locks are in force for practice too', (await unlocked(studentId, t1)).unlocked === false);

  // ---- who may open topics early ----
  let r = await call('/api/analyticsprogress/openings', 'GET');
  check('early open needs a sign-in', r.status === 401, r.status);
  r = await open(T, { topicSlug: t1, scope: 'student', scopeId: studentId, reason: 'Class is ahead' });
  check('a trainer not assigned to the batch is refused', r.status === 403 && r.json.code === 'NOT_YOUR_BATCH', r.json);
  r = await open(T, { topicSlug: t1, scope: 'batch', scopeId: batchId, reason: 'Class is ahead' });
  check('and cannot open it for the whole batch either', r.status === 403 && r.json.code === 'NOT_YOUR_BATCH', r.json);
  r = await call(`/api/analyticsprogress/openings?batchId=${batchId}`, 'GET', T);
  check('nor list its openings', r.status === 403, r.status);

  r = await call(`/api/auth/admin/batches/${batchId}/trainers`, 'POST', A, { userId: trainerId });
  check('(set-up) admin assigns the trainer to the batch', r.status === 200 || r.status === 201, r.status);

  // ---- refused requests ----
  r = await open(T, { topicSlug: t1, scope: 'student', scopeId: studentId, reason: 'x' });
  check('a reason is required (at least 3 characters)', r.status === 400, r.json);
  r = await open(T, { topicSlug: t1, scope: 'student', scopeId: studentId });
  check('no reason at all is refused', r.status === 400, r.json);
  r = await open(T, { topicSlug: 'no-such-topic', scope: 'student', scopeId: studentId, reason: 'Class is ahead' });
  check('unknown topic', r.status === 404 && r.json.code === 'TOPIC_NOT_FOUND', r.json);
  r = await open(T, { topicSlug: t1, scope: 'batch', scopeId: crypto.randomUUID(), reason: 'Class is ahead' });
  check('unknown batch', r.status === 404 && r.json.code === 'BATCH_NOT_FOUND', r.json);
  r = await open(T, { topicSlug: t1, scope: 'student', scopeId: crypto.randomUUID(), reason: 'Class is ahead' });
  check('unknown student', r.status === 404 && r.json.code === 'STUDENT_NOT_FOUND', r.json);
  r = await open(T, { topicSlug: openSlug, scope: 'student', scopeId: studentId, reason: 'Class is ahead' });
  check('a topic that is already open is not "opened early"', r.status === 409 && r.json.code === 'ALREADY_OPEN', r.json);
  if (otherStudent) {
    r = await open(T, { topicSlug: t1, scope: 'student', scopeId: otherStudent, reason: 'Class is ahead' });
    check('a student in someone else\'s batch is refused', r.status === 403 && r.json.code === 'NOT_YOUR_BATCH', r.json);
    r = await call(`/api/analyticsprogress/openings?batchId=${otherBatch}`, 'GET', T);
    check('and another batch cannot be listed', r.status === 403, r.status);
  }

  // ---- open for one student ----
  r = await open(T, { topicSlug: t1, scope: 'student', scopeId: studentId, reason: '  Revision week before the test ' });
  const o1 = r.json.opening;
  check('the trainer opens a locked topic for one student, with a reason', r.status === 201 && o1.active && o1.reason === 'Revision week before the test' && o1.openedByRole === 'trainer' && o1.openedBy === trainerId && o1.topicName, r.json);
  check('the opening is tied to the student\'s batch', o1.batchId === batchId && o1.scope === 'student' && o1.scopeId === studentId);
  check('practice now lets the student in', (await unlocked(studentId, t1)).unlocked === true && (await unlocked(studentId, t1)).openedEarly === true);
  let now = (await locksOf(studentId)).topics[t1];
  check('the student is told it was opened early, and why', now.locked === false && now.openedEarly.reason === 'Revision week before the test' && now.needs.length >= 1, now);
  check('only that topic opened, not the ones after it', (await locksOf(studentId)).topics[t2]?.locked === true);
  r = await open(T, { topicSlug: t1, scope: 'student', scopeId: studentId, reason: 'Again' });
  check('the same topic cannot be opened twice', r.status === 409 && r.json.code === 'ALREADY_OPENED_EARLY', r.json);

  // ---- what the student app sees (/v1, signed in with the dev code) ----
  const dest = mobile;
  const ch = await call('/v1/auth/otp', 'POST', null, { destination: dest, channel: 'sms' });
  if (ch.status === 200) {
    const code = (await (await fetch(`${GW}/v1/dev/last-otp?destination=${dest}`)).json()).code;
    const v = await call('/v1/auth/verify', 'POST', null, { challengeId: ch.json.challengeId, code });
    const cookie = v.setCookie.map((c) => c.split(';')[0]).join('; ');
    const list = (await call('/v1/content/topics', 'GET', null, null, cookie)).json;
    const a = list.find((x) => x.id === t1), b = list.find((x) => x.id === t2), c = list.find((x) => x.id === openSlug);
    check('student app list: opened-early topic is not locked and carries the reason', a && a.locked === false && a.lock.openedEarly.reason === 'Revision week before the test', a);
    check('student app list: a locked topic says what it needs', b && b.locked === true && b.lock.needs.length >= 1 && b.lock.needs[0].name, b);
    check('student app list: an open topic has no lock', c && c.locked === false && c.lock === null, c);
    // ---- the roadmap screen's data (R-09) ----
    const rm = await call('/v1/roadmap', 'GET', null, null, cookie);
    const R = rm.json, rt = (id) => R.topics?.find((x) => x.id === id);
    check('roadmap: all 78 topics in six tracks with counts that add up', rm.status === 200 && R.topics.length === 78 && R.tracks.length === 6 && R.tracks.reduce((n, t) => n + t.total, 0) === 78
      && R.summary.total === 78 && R.summary.notStarted + R.summary.locked + R.summary.learning + R.summary.practised + R.summary.mastered + R.summary.retained === 78, R.summary);
    check('roadmap: a locked topic lists what it needs, each with its progress', rt(t2).locked === true && rt(t2).lock.needs.length >= 1 && rt(t2).lock.needs[0].name && rt(t2).lock.needs[0].status, rt(t2));
    check('roadmap: the topic a trainer opened early is open and says why', rt(t1).locked === false && rt(t1).lock.openedEarly.reason === 'Revision week before the test', rt(t1));
    check('roadmap: prerequisites and "opens" agree with each other', R.topics.every((x) => x.prerequisites.every((p) => rt(p).opens.includes(x.id))), 'mismatch');
    check('roadmap: Foundations are drills, others have seconds', R.topics.filter((x) => x.trackCode === 'F').every((x) => x.targetSeconds === null && x.fluencyTarget) && R.topics.filter((x) => x.trackCode !== 'F').every((x) => Number.isInteger(x.targetSeconds)));
    // A topic whose lesson the student opened counts as Learning and is never locked, even though practice has not started.
    const reading = 'percentages';   // Q9: published lesson, locked for a student with no progress
    if (!list.find((x) => x.id === reading)?.startedByMe) check('(set-up) Q9 is locked before the lesson is opened', rt(reading).locked === true && rt(reading).status === 'not_started', rt(reading));
    const alreadyStarted = list.find((x) => x.id === reading)?.startedByMe;   // never touch real progress
    const started = alreadyStarted ? { status: 0, json: { error: 'the student already started it' } } : await call(`/v1/content/topics/${reading}/progress`, 'POST', null, { chunkOrder: 1 }, cookie);
    if (started.status === 200) {
      const R2 = (await call('/v1/roadmap', 'GET', null, null, cookie)).json, q = R2.topics.find((x) => x.id === reading);
      check('roadmap: opening the lesson makes it Learning and unlocked', q.status === 'learning' && q.locked === false && q.lock === null, q);
      const S = R2.summary;
      check('roadmap: the counts still add up to 78 (nothing counted twice)', S.notStarted + S.locked + S.learning + S.practised + S.mastered + S.retained === 78, S);
      psql('analyticsprogress-service-db', 'analyticsprogress_db', `delete from v1_lesson_progress where user_id='${studentId}' and topic_id='${reading}'; delete from v1_topic_starts where user_id='${studentId}' and topic_id='${reading}'`);   // only the rows this test made
    } else { console.log('SKIP  could not start a lesson for the student (', started.status, started.json.error, ')'); }
    const noAuth = await call('/v1/roadmap', 'GET');
    check('roadmap: needs a sign-in', noAuth.status === 401, noAuth.status);
    const lesson = await call(`/v1/content/topics/${t2}/lesson`, 'GET', null, null, cookie);
    check('lessons stay readable in the student app while its enforcement switch is off', lesson.status === 200, lesson.status);
  } else { console.log('SKIP  could not sign the student in through /v1 (', ch.status, ch.json.error, ')'); }

  // ---- open for the whole batch ----
  r = await open(T, { topicSlug: t2, scope: 'batch', scopeId: batchId, reason: 'Catch-up class on Friday' });
  const o2 = r.json.opening;
  check('the trainer opens a topic for the whole batch', r.status === 201 && o2.scope === 'batch' && o2.batchId === batchId, r.json);
  now = (await locksOf(studentId)).topics[t2];
  check('a student in the batch gets it, marked as opened by their batch', now.locked === false && now.openedEarly.reason === 'Catch-up class on Friday' && now.openedEarly.by === 'your batch', now);

  // ---- listing ----
  r = await call(`/api/analyticsprogress/openings?batchId=${batchId}`, 'GET', T);
  check('the trainer lists their batch: both openings, newest first, with names', r.status === 200 && r.json.openings.length === 2 && r.json.openings[0].id === o2.id && r.json.openings[1].topicName, r.json.openings);

  // ---- pace: a trainer can only change their own students ----
  if (otherStudent) {
    r = await call(`/api/analyticsprogress/pace/${otherStudent}/${openSlug}`, 'PUT', T, { stage: 'steady', reason: 'Testing scope' });
    check('a trainer cannot change the pace of a student in another batch', r.status === 403 && r.json.code === 'NOT_YOUR_STUDENT', r.json);
  }
  r = await call(`/api/analyticsprogress/pace/${studentId}/${openSlug}`, 'PUT', T, { stage: 'steady', reason: 'Testing scope' });
  check('but can for their own student', r.status === 200 && r.json.stage === 'steady', r.json);
  await call(`/api/analyticsprogress/pace/${studentId}/${openSlug}`, 'PUT', T, { stage: 'learning', reason: 'Test put back' });

  // ---- withdrawing ----
  r = await call(`/api/analyticsprogress/openings/${o1.id}`, 'DELETE', T, { reason: 'Student not ready' });
  check('the trainer withdraws an opening', r.status === 200 && r.json.opening.active === false && r.json.opening.revokeReason === 'Student not ready' && r.json.opening.revokedBy === trainerId, r.json);
  check('the topic is locked again for the student', (await unlocked(studentId, t1)).unlocked === false);
  r = await call(`/api/analyticsprogress/openings/${o1.id}`, 'DELETE', T, {});
  check('withdrawing twice is refused', r.status === 409 && r.json.code === 'ALREADY_WITHDRAWN', r.json);
  r = await call(`/api/analyticsprogress/openings?batchId=${batchId}`, 'GET', T);
  check('the withdrawn opening leaves the live list', r.json.openings.length === 1 && r.json.openings[0].id === o2.id);
  r = await call(`/api/analyticsprogress/openings?batchId=${batchId}&includeWithdrawn=true`, 'GET', T);
  const kept = r.json.openings.find((x) => x.id === o1.id);
  check('but the record is kept: who, why, when opened and withdrawn', kept && kept.reason === 'Revision week before the test' && kept.revokedAt && kept.revokeReason === 'Student not ready' && kept.openedAt, kept);
  r = await open(T, { topicSlug: t1, scope: 'student', scopeId: studentId, reason: 'Opened again after review' });
  check('a withdrawn topic can be opened again', r.status === 201, r.json);
  await call(`/api/analyticsprogress/openings/${r.json.opening?.id}`, 'DELETE', T, {});

  // ---- an administrator may open for any batch ----
  r = await open(A, { topicSlug: t1, scope: 'batch', scopeId: batchId, reason: 'Admin decision' });
  check('an administrator can open a topic for any batch', r.status === 201 && r.json.opening.openedByRole === 'admin', r.json);
  r = await call('/api/analyticsprogress/openings', 'GET', A);
  check('and list every opening', r.status === 200 && r.json.openings.length >= 2, r.status);

  // ---- put everything back ----
  await wipe();
  r = await call('/api/analyticsprogress/openings', 'GET', A);
  check('everything put back (no live openings, trainer unassigned)', r.json.openings.length === 0 && (await call(`/api/analyticsprogress/openings?batchId=${batchId}`, 'GET', T)).status === 403, r.json.openings);
  check('the topic is locked again', (await unlocked(studentId, t2)).unlocked === false);

  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
