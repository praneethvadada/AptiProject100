// Settings API through the gateway (stack must be running):  node test/settings.e2e.js
// Changes real settings, checks them, and puts everything back. The internal endpoint is called from inside the content-service container.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DUMMY = require('../../../scripts/dummy-accounts');
const ROOT = path.join(__dirname, '..', '..', '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const GW = 'http://localhost:18080/api';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 500)}`); };
const call = async (svc, m, p, t, b) => {
  const r = await fetch(`${GW}/${svc}${p}`, { method: m, headers: { ...(t ? { Authorization: 'Bearer ' + t } : {}), ...(b ? { 'Content-Type': 'application/json' } : {}) }, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const get = (p, t) => call('content', 'GET', p, t);
const put = (t, level, scopeId, values) => call('content', 'PUT', '/admin/settings', t, { level, scopeId, values });
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const internal = (userId) => JSON.parse(sh('docker', ['compose', 'exec', '-T', 'content-service', 'node', '-e',
  `fetch('http://localhost:4002/internal/v1/settings${userId ? `?userId=${userId}` : ''}',{headers:{'x-internal-key':process.env.INTERNAL_KEY}}).then(r=>r.text()).then(console.log)`]));
const item = (j, key) => j.items.find((i) => i.key === key);
const target = (j, slug) => j.targets.find((t) => t.slug === slug);

(async () => {
  const A = (await call('auth', 'POST', '/login', null, { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD })).json.accessToken;
  const T = (await call('auth', 'POST', '/login', null, { email: DUMMY.STAFF.trainer, password: DUMMY.PASSWORDS.trainer })).json.accessToken;
  const row = sh('docker', ['compose', 'exec', '-T', 'auth-service-db', 'psql', '-U', 'postgres', '-d', 'auth_db', '-At', '-F', ' ', '-c', "select id, batch_id from users where role='student' and batch_id is not null limit 1"]).split(' ');
  const [studentId, batchId] = row.length === 2 ? row : [null, null];

  // Start clean (a previous run that stopped half way)
  await put(A, 'app', '', { 'pace.multipliers.steady': null });
  for (const co of ['TCS']) await put(A, 'company', co, { 'target.percentages': null, 'target.averages': null });
  if (batchId) await put(A, 'batch', batchId, { company: null, 'target.percentages': null });
  if (studentId) await put(A, 'student', studentId, { 'target.percentages': null });

  // ---- who can use it ----
  let r = await get('/admin/settings');
  check('settings need a sign-in', r.status === 401, r.status);
  r = await get('/admin/settings', T);
  check('a trainer cannot read or change settings', r.status === 403, r.status);
  r = await put(T, 'app', '', { 'pace.multipliers.steady': 1.4 });
  check('a trainer cannot change settings', r.status === 403, r.status);

  // ---- the app level starts from the specification ----
  r = await get('/admin/settings?level=app', A);
  check('app level lists the settings with spec defaults', r.status === 200 && item(r.json, 'mastery.practised.accuracy').value === 0.7 && item(r.json, 'mastery.practised.minAnswers').value === 15
    && item(r.json, 'pace.multipliers.steady').value === 1.5 && item(r.json, 'review.gapsDays').value.join() === '1,3,7,14,30' && item(r.json, 'unlock.requiredLevel').value === 'practised', r.json.items?.length);
  check('app level has no per-topic targets (that is the roadmap)', r.json.targets.length === 0 && !item(r.json, 'company'));
  check('values the spec does not give are marked as assumed', item(r.json, 'pace.multipliers.learning').assumed === true && item(r.json, 'pace.multipliers.steady').assumed === false);

  // ---- refused changes leave nothing behind ----
  r = await put(A, 'app', '', { 'mastery.practised.minAnswers': 0 });
  check('out-of-range value refused in plain words', r.status === 422 && /from 1 to 200/.test(r.json.error), r);
  r = await put(A, 'app', '', { 'mastery.nonsense': 1 });
  check('unknown setting refused', r.status === 422 && r.json.errors[0].code === 'UNKNOWN_SETTING', r);
  r = await put(A, 'app', '', { 'target.percentages': 40 });
  check('a topic target cannot be set at app level (use the Roadmap)', r.status === 422 && r.json.errors[0].code === 'WRONG_LEVEL' && /Roadmap/.test(r.json.error), r);
  r = await put(A, 'app', '', { 'pace.multipliers.test': 1.8 });
  check('pace stages that stop getting tighter are refused', r.status === 422 && /less time/.test(r.json.error), r);
  r = await put(A, 'company', 'GOOGLE', { 'target.percentages': 40 });
  check('only the six companies are accepted', r.status === 400, r);
  r = await put(A, 'batch', 'not-an-id', { 'target.percentages': 40 });
  check('a batch needs a real id', r.status === 400, r);
  r = await get('/admin/settings?level=app', A);
  check('nothing was saved by the refused changes', item(r.json, 'pace.multipliers.test').value === 1 && item(r.json, 'mastery.practised.minAnswers').value === 15 && r.json.items.every((i) => !i.overridden), r.json.items.filter((i) => i.overridden));

  // ---- app level change and reset ----
  r = await put(A, 'app', '', { 'pace.multipliers.steady': 1.4 });
  check('app change saved and shown as changed', r.status === 200 && item(r.json, 'pace.multipliers.steady').value === 1.4 && item(r.json, 'pace.multipliers.steady').overridden === true && item(r.json, 'pace.multipliers.steady').source === 'app', r.json.items && item(r.json, 'pace.multipliers.steady'));
  check('and it remembers what it would be without the change', item(r.json, 'pace.multipliers.steady').inherited === 1.5 || item(r.json, 'pace.multipliers.steady').default === 1.5);
  // The learning engine (analytics service) reads settings from here; a person it has not seen before avoids its one-minute cache.
  const fresh = require('crypto').randomUUID();
  const engine = JSON.parse(sh('docker', ['compose', 'exec', '-T', 'analyticsprogress-service', 'node', '-e',
    `require('./src/lib/config').getSettings('${fresh}').then((s)=>console.log(JSON.stringify({steady:s.pace.multipliers.steady,gaps:s.mastery.practised.minAnswers})))`]));
  check('the learning engine sees the changed pace multiplier', engine.steady === 1.4 && engine.gaps === 15, engine);
  r = await get('/admin/settings/history?limit=5', A);
  check('the change is in the history', r.status === 200 && r.json.entries[0].key === 'pace.multipliers.steady' && r.json.entries[0].new === 1.4 && r.json.entries[0].old === null, r.json.entries?.[0]);

  // ---- company level: a company's own target time ----
  r = await put(A, 'company', 'TCS', { 'target.percentages': 40, 'target.averages': 44 });
  const tp = target(r.json, 'percentages');
  check('company target shown against the roadmap time', r.status === 200 && tp.appTarget === 45 && tp.value === 40 && tp.source === 'company' && tp.overridden && tp.inherited === 45, tp);
  r = await put(A, 'company', 'TCS', { 'target.number-sense-and-place-value': 20 });
  check('a drill topic can be given seconds at company level', r.status === 200, r);
  await put(A, 'company', 'TCS', { 'target.number-sense-and-place-value': null });
  r = await put(A, 'company', 'TCS', { 'target.not-a-topic': 40 });
  check('a target for a topic that does not exist is refused', r.status === 422, r);

  if (!batchId) { console.log('SKIP  no student in a batch to test batch and student levels'); }
  else {
    // ---- batch and student ----
    r = await put(A, 'batch', batchId, { company: 'TCS', 'target.percentages': 35 });
    check('batch given a target company and its own percentages time', r.status === 200 && r.json.company === 'TCS' && target(r.json, 'percentages').value === 35 && target(r.json, 'percentages').source === 'batch', target(r.json, 'percentages'));
    check('batch picks up the company time where it has none of its own', target(r.json, 'averages').value === 44 && target(r.json, 'averages').source === 'company', target(r.json, 'averages'));
    check('batch can be stricter than the app (mastery rules at batch level)', (await put(A, 'batch', batchId, { 'unlock.requiredLevel': 'mastered' })).status === 200);
    await put(A, 'batch', batchId, { 'unlock.requiredLevel': null });
    r = await put(A, 'batch', batchId, { 'mastery.practised.accuracy': 0.8 });
    check('batch rule applies', r.status === 200 && item(r.json, 'mastery.practised.accuracy').value === 0.8 && item(r.json, 'mastery.practised.accuracy').source === 'batch');
    await put(A, 'batch', batchId, { 'mastery.practised.accuracy': null });
    r = await put(A, 'student', studentId, { 'target.percentages': 30 });
    check('student scope finds the student\'s batch and company', r.status === 200 && r.json.batchId === batchId && r.json.company === 'TCS', { batchId: r.json.batchId, company: r.json.company });
    check('student value is the most specific', target(r.json, 'percentages').value === 30 && target(r.json, 'percentages').source === 'student' && target(r.json, 'percentages').inherited === 35, target(r.json, 'percentages'));
    r = await put(A, 'student', studentId, { 'mastery.practised.accuracy': 0.9 });
    check('mastery rules cannot be set for one student', r.status === 422 && r.json.errors[0].code === 'WRONG_LEVEL', r);

    // ---- what other services read ----
    let s = internal(studentId);
    check('internal: the student gets the most specific target', s.targets.percentages === 30 && s.targets.averages === 44 && s.company === 'TCS' && s.batchId === batchId, s);
    check('internal: nested settings in the shape the learning engine reads, with the app change', s.settings.pace.multipliers.steady === 1.4 && s.settings.mastery.practised.minAnswers === 15 && s.settings.review.gapsDays.length === 5 && s.settings.unlock.requiredLevel === 'practised', s.settings);
    check('internal: says where changed values come from', s.sources['pace.multipliers.steady'] === 'app' && s.sources['target.percentages'] === 'student', s.sources);
    s = internal(null);
    check('internal: no user gives the app values and no targets', s.settings.pace.multipliers.steady === 1.4 && Object.keys(s.targets).length === 0 && s.company === null, s);
    await put(A, 'student', studentId, { 'target.percentages': null });
    s = internal(studentId);
    check('removing the student value falls back to the batch', s.targets.percentages === 35, s.targets);
  }

  // ---- put everything back ----
  await put(A, 'app', '', { 'pace.multipliers.steady': null });
  await put(A, 'company', 'TCS', { 'target.percentages': null, 'target.averages': null });
  if (batchId) await put(A, 'batch', batchId, { company: null, 'target.percentages': null });
  if (studentId) await put(A, 'student', studentId, { 'target.percentages': null });
  r = await get('/admin/settings?level=app', A);
  const left = sh('docker', ['compose', 'exec', '-T', 'content-service-db', 'psql', '-U', 'postgres', '-d', 'content_db', '-At', '-c', 'select count(*) from settings_overrides']);
  check('everything put back (no changes left)', r.json.items.every((i) => !i.overridden) && left === '0', { left });

  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
