// Company patterns through the gateway (stack must be running):  node test/patterns.e2e.js
// Edits real patterns, checks them, and puts everything back. Internal endpoints are called from inside the containers.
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
const content = (m, p, t, b) => call('content', m, p, t, b);
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8' }).trim();
const inContainer = (service, js) => JSON.parse(sh('docker', ['compose', 'exec', '-T', service, 'node', '-e', js]));
const by = (list, code) => list.find((p) => p.code === code);
const shape = (p) => ({ name: p.name, secondsPerQuestion: p.secondsPerQuestion, active: p.active, notes: p.notes, sections: p.sections.map(({ name, questions, trackCodes }) => ({ name, questions, trackCodes })) });

(async () => {
  const A = (await call('auth', 'POST', '/login', null, { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD })).json.accessToken;
  const T = (await call('auth', 'POST', '/login', null, { email: DUMMY.STAFF.trainer, password: DUMMY.PASSWORDS.trainer })).json.accessToken;
  await content('DELETE', '/admin/company-patterns/TESTCO', A); // a previous run that stopped half way
  await content('PUT', '/admin/settings', A, { level: 'company', scopeId: 'TESTCO', values: { 'target.percentages': null } });

  let r = await content('GET', '/company-patterns');
  check('patterns need a sign-in', r.status === 401, r.status);
  r = await content('GET', '/company-patterns', T);
  check('a trainer can read patterns (to build mocks)', r.status === 200, r.status);
  const list = r.json.patterns;
  const before = JSON.stringify(list.map(shape));

  // ---- the six starting patterns are the specification's (section 17) ----
  check('six companies, in the specification\'s order', list.map((p) => p.code).join() === 'TCS,INFOSYS,WIPRO,ACCENTURE,COGNIZANT,CAPGEMINI', list.map((p) => p.code));
  check('seconds per question 75, 90, 60, 60, 75, 70', list.map((p) => p.secondsPerQuestion).join() === '75,90,60,60,75,70');
  const secs = (p) => p.sections.map((s) => `${s.name} ${s.questions} ${s.trackCodes.join('+')}`).join(' | ');
  check('TCS sections', secs(by(list, 'TCS')) === 'Numerical Ability 8 Q+D | Verbal Ability 6 V | Reasoning Ability 6 L', secs(by(list, 'TCS')));
  check('Infosys sections', secs(by(list, 'INFOSYS')) === 'Logical Reasoning 7 L | Mathematical Ability 7 Q | Verbal Ability 6 V');
  check('Wipro sections', secs(by(list, 'WIPRO')) === 'Quantitative 6 Q | Logical 6 L | Verbal 6 V');
  check('Accenture sections', secs(by(list, 'ACCENTURE')) === 'Verbal Ability 6 V | Reasoning and Analytical Ability 7 L+N | Problem Solving 5 Q');
  check('Cognizant sections', secs(by(list, 'COGNIZANT')) === 'Quantitative Aptitude 7 Q | Logical Reasoning 7 L | Verbal Ability 6 V');
  check('Capgemini sections', secs(by(list, 'CAPGEMINI')) === 'Quantitative 6 Q | Logical 6 L+N | English 4 V | Data Interpretation 4 D');
  check('totals: TCS 20 questions / 25 min, Capgemini 20 / 23.3 min', by(list, 'TCS').totalQuestions === 20 && by(list, 'TCS').totalMinutes === 25 && by(list, 'CAPGEMINI').totalQuestions === 20 && by(list, 'CAPGEMINI').totalMinutes === 23.3, [by(list, 'TCS').totalMinutes, by(list, 'CAPGEMINI').totalMinutes]);

  // ---- who can change them ----
  r = await content('PATCH', '/admin/company-patterns/TCS', T, { secondsPerQuestion: 80 });
  check('a trainer cannot change a pattern', r.status === 403, r.status);

  // ---- edits and refused edits ----
  r = await content('PATCH', '/admin/company-patterns/TCS', A, { secondsPerQuestion: 80 });
  check('seconds per question can be edited', r.status === 200 && r.json.pattern.secondsPerQuestion === 80 && r.json.pattern.totalMinutes === 26.7 && r.json.pattern.sections.every((s) => s.secondsPerQuestion === 80), r.json);
  r = await content('PATCH', '/admin/company-patterns/TCS', A, { secondsPerQuestion: 5 });
  check('seconds out of range refused', r.status === 400, r);
  r = await content('PATCH', '/admin/company-patterns/TCS', A, { sections: [{ name: 'Verbal', questions: 5, trackCodes: ['V'] }, { name: 'verbal', questions: 5, trackCodes: ['V'] }] });
  check('repeated section name refused with a plain message', r.status === 422 && r.json.code === 'PATTERN_INVALID' && /called/.test(r.json.error), r);
  r = await content('PATCH', '/admin/company-patterns/TCS', A, { sections: [{ name: 'Maths', questions: 5, trackCodes: ['Z'] }] });
  check('a track that does not exist refused', r.status === 422 && r.json.errors[0].code === 'UNKNOWN_TRACK', r);
  r = await content('PATCH', '/admin/company-patterns/TCS', A, { sections: [] });
  check('a pattern needs at least one section', r.status === 400, r);
  r = await content('PATCH', '/admin/company-patterns/TCS', A, { sections: [{ name: 'Maths', questions: 0, trackCodes: ['Q'] }] });
  check('a section needs at least one question', r.status === 400, r);
  r = await content('GET', '/company-patterns', A);
  check('refused edits changed nothing', by(r.json.patterns, 'TCS').sections.length === 3 && by(r.json.patterns, 'TCS').secondsPerQuestion === 80);
  r = await content('PATCH', '/admin/company-patterns/TCS', A, { sections: [{ name: 'Numerical Ability', questions: 10, trackCodes: ['Q', 'D'] }, { name: 'Verbal Ability', questions: 6, trackCodes: ['V'] }, { name: 'Reasoning Ability', questions: 6, trackCodes: ['L'] }] });
  check('questions in a section can be edited', r.status === 200 && r.json.pattern.totalQuestions === 22, r.json);
  r = await content('PATCH', '/admin/company-patterns/NOPE', A, { secondsPerQuestion: 60 });
  check('unknown company is a 404', r.status === 404, r);
  await content('PATCH', '/admin/company-patterns/TCS', A, shape(by(list, 'TCS')));

  // ---- what other services read ----
  let internal = inContainer('content-service', "fetch('http://localhost:4002/internal/v1/company-patterns',{headers:{'x-internal-key':process.env.INTERNAL_KEY}}).then(r=>r.text()).then(console.log)");
  check('internal list has the engine\'s shape (company, sections with name, questions, secondsPerQuestion)', internal.patterns.length === 6 && by(internal.patterns, 'TCS').company === 'TCS'
    && by(internal.patterns, 'TCS').sections[0].name === 'Numerical Ability' && by(internal.patterns, 'TCS').sections[0].questions === 8 && by(internal.patterns, 'TCS').sections[0].secondsPerQuestion === 75, by(internal.patterns, 'TCS'));
  const engine = inContainer('analyticsprogress-service', "require('./src/lib/config').getCompanyPatterns().then((p)=>console.log(JSON.stringify(p.map((x)=>({company:x.company,n:x.sections.length})))))");
  check('the learning engine now reads the real patterns instead of its sample', engine.length === 6 && engine.find((x) => x.company === 'Capgemini')?.n === 4, engine);

  // ---- inactive companies are hidden from other services ----
  r = await content('PATCH', '/admin/company-patterns/WIPRO', A, { active: false });
  internal = inContainer('content-service', "fetch('http://localhost:4002/internal/v1/company-patterns',{headers:{'x-internal-key':process.env.INTERNAL_KEY}}).then(r=>r.text()).then(console.log)");
  check('inactive company is hidden from other services but kept', r.status === 200 && internal.patterns.length === 5 && !by(internal.patterns, 'WIPRO'));
  await content('PATCH', '/admin/company-patterns/WIPRO', A, { active: true });

  // ---- adding and removing a company; settings use the same list ----
  const sectionsNew = [{ name: 'Aptitude', questions: 10, trackCodes: ['Q', 'L'] }, { name: 'English', questions: 5, trackCodes: ['V'] }];
  r = await content('POST', '/admin/company-patterns', A, { code: 'TESTCO', name: 'Test Company', secondsPerQuestion: 55, sections: sectionsNew });
  check('a new company can be added', r.status === 201 && r.json.pattern.totalQuestions === 15 && r.json.pattern.active === true, r);
  r = await content('POST', '/admin/company-patterns', A, { code: 'TESTCO', name: 'Another', secondsPerQuestion: 55, sections: sectionsNew });
  check('same code refused', r.status === 409, r);
  r = await content('POST', '/admin/company-patterns', A, { code: 'x y', name: 'Bad', secondsPerQuestion: 55, sections: sectionsNew });
  check('a bad code is refused', r.status === 400, r);
  r = await content('PUT', '/admin/settings', A, { level: 'company', scopeId: 'TESTCO', values: { 'target.percentages': 40 } });
  check('settings accept the new company', r.status === 200 && r.json.companies.includes('TESTCO'), r.json.companies);
  r = await content('DELETE', '/admin/company-patterns/TESTCO', A);
  check('a company with its own target times cannot be deleted', r.status === 409 && r.json.code === 'COMPANY_IN_USE', r);
  await content('PUT', '/admin/settings', A, { level: 'company', scopeId: 'TESTCO', values: { 'target.percentages': null } });
  r = await content('DELETE', '/admin/company-patterns/TESTCO', A);
  check('once unused it can be deleted', r.status === 204, r.status);
  r = await content('PUT', '/admin/settings', A, { level: 'company', scopeId: 'TESTCO', values: { 'target.percentages': 40 } });
  check('settings no longer accept a deleted company', r.status === 400, r);

  // ---- everything is back as it was ----
  r = await content('GET', '/company-patterns', A);
  check('patterns are exactly as before the test', JSON.stringify(r.json.patterns.map(shape)) === before);

  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
