// Roadmap API through the gateway (stack must be running):  node test/roadmap.e2e.js
// Uses temporary topics with codes N901-N905 and removes them at the end.
const fs = require('fs'), path = require('path');
const DUMMY = require('../../../scripts/dummy-accounts');
const env = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', '..', '..', '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const GW = 'http://localhost:18080/api';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 400)}`); };
const call = async (svc, m, p, t, b) => {
  const r = await fetch(`${GW}/${svc}${p}`, { method: m, headers: { ...(t ? { Authorization: 'Bearer ' + t } : {}), ...(b ? { 'Content-Type': 'application/json' } : {}) }, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const content = (m, p, t, b) => call('content', m, p, t, b);
const topic = (code, week, prerequisites = [], extra = {}) => ({ code, name: `Temp ${code}`, slug: `temp-${code.toLowerCase()}`, trackCode: 'N', week, prerequisites, ...extra });

(async () => {
  const A = (await call('auth', 'POST', '/login', null, { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD })).json.accessToken;
  const T = (await call('auth', 'POST', '/login', null, { email: DUMMY.STAFF.trainer, password: DUMMY.PASSWORDS.trainer })).json.accessToken;
  // Deleted in this order so nothing goes while another temporary topic still needs it.
  const slugs = ['temp-n905', 'temp-n903', 'temp-n904', 'temp-n902', 'temp-n901'];
  const cleanup = async () => { for (const s of slugs) await content('DELETE', `/admin/roadmap/topics/${s}`, A); };
  await cleanup();

  let r = await content('GET', '/roadmap');
  check('roadmap needs a sign-in', r.status === 401, r);
  r = await content('GET', '/roadmap', A);
  const before = r.json.total;
  check('admin reads the roadmap: 6 tracks, 4 phases, valid', r.status === 200 && r.json.tracks.length === 6 && r.json.phases.length === 4 && r.json.valid === true, { s: r.status, valid: r.json.valid, errs: r.json.errors });
  const rm = r.json;
  check('live roadmap is the 78 spec topics with no warnings', rm.total === 78 && rm.warnings.length === 0 && rm.topics.every((t) => t.code), { total: rm.total, warnings: rm.warnings });
  check('track counts F10 Q30 L15 N5 V11 D7', rm.tracks.map((t) => t.topicCount).join() === '10,30,15,5,11,7', rm.tracks);
  const q9 = rm.topics.find((t) => t.code === 'Q9'), f2 = rm.topics.find((t) => t.code === 'F2');
  check('Q9 Percentages: needs F4, week 4, 45 s, lesson kept', q9.prerequisites.length === 1 && rm.topics.find((t) => t.slug === q9.prerequisites[0]).code === 'F4' && q9.week === 4 && q9.targetSeconds === 45 && q9.status === 'ready', q9);
  check('Foundations are drills with a fluency target', f2.drill === true && f2.targetSeconds === null && /2 seconds/.test(f2.fluencyTarget), f2);
  r = await content('GET', '/topics', A);
  check('learner topic list still gives every topic a number of seconds', r.status === 200 && r.json.topics.length === 78 && r.json.topics.every((t) => Number.isInteger(t.targetSeconds)), r.status);
  if (T) {
    r = await content('GET', '/roadmap', T);
    check('a trainer can read the roadmap', r.status === 200, r);
    r = await content('POST', '/admin/roadmap/topics', T, topic('N901', 3));
    check('a trainer cannot change it', r.status === 403, r);
  }

  r = await content('POST', '/admin/roadmap/topics', A, topic('N901', 3));
  check('admin adds a topic', r.status === 201 && r.json.topic.code === 'N901' && r.json.topic.trackCode === 'N', r);
  r = await content('POST', '/admin/roadmap/topics', A, topic('N902', 4, ['N901']));
  check('add a topic needing it (prerequisite written as a code)', r.status === 201 && r.json.topic.prerequisites[0] === 'temp-n901', r);
  r = await content('POST', '/admin/roadmap/topics', A, topic('N901', 5));
  check('duplicate code refused', r.status === 409 || r.status === 422, r);

  r = await content('PATCH', '/admin/roadmap/topics/temp-n901', A, { prerequisites: ['N902'] });
  check('a loop is refused', r.status === 422 && r.json.code === 'ROADMAP_INVALID' && r.json.errors.some((e) => e.code === 'LOOP'), r);
  r = await content('GET', '/roadmap', A);
  check('the refused change left nothing behind', r.json.topics.find((t) => t.slug === 'temp-n901').prerequisites.length === 0, r.json.topics.find((t) => t.slug === 'temp-n901'));

  r = await content('POST', '/admin/roadmap/topics', A, topic('N903', 2, ['N902']));
  check('a topic before its prerequisite is refused', r.status === 422 && r.json.errors.some((e) => e.code === 'PREREQUISITE_TOO_LATE'), r);
  r = await content('POST', '/admin/roadmap/topics', A, topic('N903', 5, ['Q999']));
  check('unknown prerequisite refused', r.status === 422 && r.json.code === 'UNKNOWN_PREREQUISITE', r);
  r = await content('PATCH', '/admin/roadmap/topics/temp-n901', A, { week: 6 });
  check('moving a prerequisite after its dependants is refused', r.status === 422 && r.json.errors.some((e) => e.code === 'PREREQUISITE_TOO_LATE'), r);
  r = await content('PATCH', '/admin/roadmap/topics/temp-n902', A, { week: 5, targetSeconds: 60 });
  check('a valid edit works', r.status === 200 && r.json.topic.week === 5 && r.json.topic.targetSeconds === 60, r);
  r = await content('POST', '/admin/roadmap/topics', A, { ...topic('N903', 5), trackCode: 'Z' });
  check('unknown track refused', r.status >= 400, r);

  r = await content('DELETE', '/admin/roadmap/topics/temp-n901', A);
  check('cannot delete a topic others need', r.status === 409 && r.json.code === 'TOPIC_IN_USE', r);

  // Import: forward references, dry run, then real, then update, then a loop that must be refused.
  const batch = [topic('N903', 6, ['N904']), topic('N904', 5, ['N902']), topic('N905', 7, ['N903', 'N904'])];
  r = await content('POST', '/admin/roadmap/import', A, { dryRun: true, topics: batch });
  check('import dry run reports counts', r.status === 200 && r.json.created === 3 && r.json.dryRun === true, r);
  r = await content('GET', '/roadmap', A);
  check('dry run saved nothing', r.json.total === before + 2, { total: r.json.total, before });
  r = await content('POST', '/admin/roadmap/import', A, { topics: batch });
  check('import saves, forward references allowed', r.status === 201 && r.json.created === 3 && r.json.total === before + 5, r);
  r = await content('POST', '/admin/roadmap/import', A, { topics: [{ ...batch[0], name: 'Temp N903 renamed' }] });
  check('importing again updates by code', r.status === 201 && r.json.updated === 1 && r.json.created === 0, r);
  r = await content('POST', '/admin/roadmap/import', A, { topics: [topic('N904', 5, ['N905'])] });
  check('import with a loop is refused as a whole', r.status === 422 && r.json.errors.some((e) => e.code === 'LOOP'), r);
  r = await content('GET', '/roadmap', A);
  check('map still valid and complete after the refusal', r.json.valid === true && r.json.total === before + 5, { valid: r.json.valid, total: r.json.total });
  r = await content('GET', '/admin/roadmap/validate', A);
  check('validate endpoint agrees', r.status === 200 && r.json.valid === true, r);
  r = await content('POST', '/admin/roadmap/import', A, { topics: [{ name: 'x' }] });
  check('bad input gets a plain error', r.status === 400, r);

  await cleanup();
  r = await content('GET', '/roadmap', A);
  check('cleanup restores the original count', r.json.total === before, { total: r.json.total, before });
  r = await content('GET', '/topics', A);
  check('existing learner topics endpoint unaffected', r.status === 200 && r.json.topics.length === before, r.status);

  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
