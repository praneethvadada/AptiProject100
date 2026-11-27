// Under 18: asking a guardian, and the guardian's answer (wireframes J4 to J6), through the student app's API.
// Throwaway college, batch, join code and learners; time limits are stood in for in the database. Cleans up.  node test/guardian.e2e.js
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..', '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 700)}`); };
const db = (sql) => execFileSync('docker', ['compose', 'exec', '-T', 'auth-service-db', 'psql', '-U', 'postgres', '-d', 'auth_db', '-At', '-F', '|', '-c', sql], { cwd: ROOT, encoding: 'utf8' }).trim();
const call = async (url, { method, body, cookie, token } = {}) => {
  const r = await fetch(GW + url, { method: method ?? (body ? 'POST' : 'GET'), headers: { ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), set: r.headers.getSetCookie?.() ?? [] };
};
const mobile = () => `9${String(crypto.randomInt(0, 1e9)).padStart(9, '0')}`;
const numbers = [], learners = [];
let ADMIN, college;
const born = (years) => { const d = new Date(); d.setFullYear(d.getFullYear() - years); d.setDate(d.getDate() - 40); return d.toISOString().slice(0, 10); };

async function signIn(number) {
  const ch = await call('/v1/auth/otp', { body: { channel: 'sms', destination: number } });
  const code = (await call(`/v1/dev/last-otp?destination=${number}`)).json.code;
  const v = await call('/v1/auth/verify', { body: { challengeId: ch.json.challengeId, code } });
  const cookie = v.set.map((c) => c.split(';')[0]).join('; ');
  if (!cookie) throw new Error(`could not sign in a throwaway learner: ${v.status} ${JSON.stringify(v.json)}`);
  return cookie;
}
async function learner(roll) {
  const number = mobile(); numbers.push(number);
  const cookie = await signIn(number);
  const id = db(`select id from users where mobile = '+91${number}'`); learners.push(id);
  return {
    id, number, cookie, roll,
    me: async () => (await call('/v1/me', { cookie })).json,
    request: async () => (await call('/v1/guardian/request', { cookie })).json,
    ask: (guardianMobile) => call('/v1/guardian/request', { cookie, body: guardianMobile === undefined ? {} : { guardianMobile }, method: 'POST' }),
    about: (code, age = 16) => call('/v1/onboarding', { cookie, body: { name: `Kavya ${roll}`, dateOfBirth: born(age), category: 'college', joinCode: code, registrationNumber: roll } }),
  };
}
const guardianNumber = () => { const n = mobile(); numbers.push(n); return n; };
const linkFor = async (n) => (await call(`/v1/dev/last-guardian-link?destination=${n}`)).json.link;
const G = (token, rest = '', body) => call(`/v1/guardian/consent/${token}${rest}`, body === undefined ? {} : { body });
const codeFor = async (token, n) => { const s = await G(token, '/code', {}); if (s.status !== 200) throw new Error(`no code: ${s.status} ${JSON.stringify(s.json)}`); return { sent: s, code: (await call(`/v1/dev/last-otp?destination=${n}`)).json.code }; };
// Lets the next request or code go at once: moves what was sent into the past.
const later = (id, n) => { db(`update guardian_consents set created_at = created_at - interval '2 minutes' where learner_id = '${id}'`); if (n) db(`update otp_codes set created_at = created_at - interval '2 minutes' where target = '+91${n}'`); };

const cleanup = async () => {
  for (const id of learners) db(`delete from refresh_tokens where user_id = '${id}'; delete from users where id = '${id}'`);   // consents and places go too
  for (const n of numbers) db(`delete from otp_codes where target like '%${n}'`);
  if (college) db(`delete from join_codes where college_id = '${college}'; delete from master_students where college_id = '${college}'; delete from batches where college_id = '${college}'; delete from branches where college_id = '${college}'; delete from colleges where id = '${college}'`);
};

(async () => {
  try {
    ADMIN = (await call('/api/auth/login', { body: { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD } })).json.accessToken;
    const admin = async (p, body) => { const r = await call(`/api/auth/admin${p}`, { token: ADMIN, body }); if (r.status >= 300) throw new Error(`${p}: ${r.status} ${JSON.stringify(r.json)}`); return r.json; };
    const stamp = `grd${Date.now().toString().slice(-7)}`;
    college = (await admin('/colleges', { name: `Guardian College ${stamp}` })).college.id;
    const branch = (await admin(`/colleges/${college}/branches`, { name: 'CSE' })).branch.id;
    const batch = (await admin(`/colleges/${college}/batches`, { name: 'Batch G' })).batch.id;
    for (const n of [1, 2, 3]) await admin(`/branches/${branch}/students`, { rollNumber: `G-00${n}`, fullName: `Kavya G-00${n}` });
    const jc = (await admin('/join-codes', { label: `Guardian College ${stamp}, Batch G`, batchId: batch, requiresRegistration: true })).joinCode;

    // ---- a learner of 16 joins ----
    const a = await learner('G-001');
    check('before "About you" there is nothing to ask', (await a.request()).state === 'not_needed' && (await a.ask(mobile())).status === 409);
    const about = await a.about(jc.code);
    check('under 18, "About you" leads to the guardian step', about.status === 200 && about.json.next === 'guardian', about.json);
    let me = await a.me();
    check('the learner is waiting, not joined, in no batch', me.consentState === 'pending' && me.onboarded === false && db(`select batch_id is null and pending_join->>'joinCode' = '${jc.code}' from users where id='${a.id}'`) === 't' && db(`select count(*) from memberships where user_id='${a.id}'`) === '0', me);
    const blocked = await call('/v1/baseline', { cookie: a.cookie });
    check('nothing about learning is open yet', blocked.status === 403 && blocked.json.error === 'guardian_consent_required', blocked.json);
    check('nothing sent yet', (await a.request()).state === 'none');
    const own = await a.ask(a.number);
    check('their own number is refused', own.status === 400 && /your own number/.test(own.json.details?.fields?.guardianMobile ?? ''), own.json);
    check('a number that is not one is refused', (await a.ask('12345')).json.details?.fields?.guardianMobile?.includes('10-digit'));
    const mum = guardianNumber();
    const sent = await a.ask(`${mum.slice(0, 5)} ${mum.slice(5)}`);
    check('the request is sent, the number masked, for 7 days', sent.status === 200 && sent.json.state === 'pending' && sent.json.guardianMobileMasked.includes('••') && sent.json.days === 7, sent.json);
    check('the link never reaches the learner’s screen', !JSON.stringify(sent.json).includes('/g/') && !JSON.stringify(sent.json).includes(mum), sent.json);
    const link = await linkFor(mum);
    check('the guardian’s link opens the student app', /^http:\/\/localhost:13000\/g\/[A-Za-z0-9_-]{40,}$/.test(link ?? ''), link);
    const token = link.split('/').pop();
    const soon = await a.ask();
    check('sending again at once must wait', soon.status === 429 && soon.json.error === 'guardian_wait', soon.json);

    // ---- the guardian ----
    const v = await G(token);
    check('no sign-in: the page says who asks, and for which college', v.status === 200 && v.json.status === 'pending' && v.json.learnerName === 'Kavya G-001' && v.json.institution === `Guardian College ${stamp}` && v.json.context.includes('Batch G') && !JSON.stringify(v.json).includes(mum), v.json);
    check('a made-up link shows nothing', (await G('not-a-real-token')).status === 404 && (await G('not-a-real-token')).json.error === 'consent_link_not_found');
    const first = await codeFor(token, mum);
    check('the code goes to the guardian and is not in the reply', !!first.code && first.sent.json.maskedTarget.includes('••') && !JSON.stringify(first.sent.json).includes(first.code) && !JSON.stringify(first.sent.json).includes(mum), first.sent.json);
    check('another code must wait', (await G(token, '/code', {})).json.error === 'otp_resend_too_soon');
    const wrong = first.code === '000000' ? '000001' : '000000';
    check('agreeing needs the adult box', (await G(token, '/respond', { agree: true, code: first.code })).json.error === 'adult_confirmation_required');
    check('and a code', (await G(token, '/respond', { agree: true, confirmAdult: true })).json.error === 'code_required');
    const miss = await G(token, '/respond', { agree: true, confirmAdult: true, code: wrong });
    check('a wrong code does not agree', miss.json.error === 'otp_wrong_code' && miss.json.message.includes('2 tries') && (await a.me()).consentState === 'pending', miss.json);
    check('withdrawing is not possible before agreeing', (await G(token, '/withdraw', { code: first.code })).json.error === 'consent_not_given');
    const yes = await G(token, '/respond', { agree: true, confirmAdult: true, code: first.code });
    check('the right code records the agreement', yes.status === 200 && yes.json.status === 'granted', yes.json);

    // ---- the learner carries on ----
    me = await a.me();
    check('the learner is joined at once, with the place and batch', me.consentState === 'given' && me.onboarded === true && me.institution?.name === `Guardian College ${stamp}` && db(`select batch_id = '${batch}' and pending_join is null from users where id='${a.id}'`) === 't', me);
    check('their request reads as agreed', (await a.request()).state === 'granted' && (await a.request()).onboarded === true);
    check('learning is open', (await call('/v1/baseline', { cookie: a.cookie })).status === 200);
    check('an answered request cannot be answered again', (await G(token, '/respond', { agree: false })).json.error === 'consent_already_answered' && (await G(token)).json.status === 'granted');
    later(a.id);
    check('asking again once agreed is refused', (await a.ask(mum)).json.error === 'consent_already_given' && (await a.me()).consentState === 'given');

    // ---- withdrawing ----
    later(a.id, mum);
    const w = await codeFor(token, mum);
    check('withdrawing needs the right code', (await G(token, '/withdraw', { code: w.code === '000000' ? '000001' : '000000' })).json.error === 'otp_wrong_code' && (await a.me()).consentState === 'given');
    const gone = await G(token, '/withdraw', { code: w.code });
    check('the guardian withdraws', gone.json.status === 'withdrawn' && (await G(token)).json.status === 'withdrawn', gone.json);
    const paused = await call('/v1/baseline', { cookie: a.cookie });
    check('access pauses', (await a.me()).consentState === 'withdrawn' && paused.status === 403 && paused.json.error === 'consent_withdrawn', paused.json);
    check('no more codes on that link', (await G(token, '/code', {})).json.error === 'consent_not_pending');
    const re = await a.ask(mum);
    check('the learner can ask again', re.status === 200 && re.json.state === 'pending' && (await a.me()).consentState === 'pending', re.json);
    const token2 = (await linkFor(mum)).split('/').pop();
    later(a.id, mum);
    const c2 = await codeFor(token2, mum);
    await G(token2, '/respond', { agree: true, confirmAdult: true, code: c2.code });
    check('and a new agreement opens it again', token2 !== token && (await a.me()).consentState === 'given' && (await call('/v1/baseline', { cookie: a.cookie })).status === 200);

    // ---- declining, expiry, and a newer request ----
    const b = await learner('G-002');
    await b.about(jc.code);
    const dad = guardianNumber();
    await b.ask(dad);
    const t1 = (await linkFor(dad)).split('/').pop();
    db(`update guardian_consents set expires_at = now() - interval '1 minute' where learner_id='${b.id}'`);
    check('after seven days it has expired, on both sides', (await b.request()).state === 'expired' && (await G(t1)).json.status === 'expired' && (await G(t1, '/respond', { agree: false })).json.error === 'consent_expired');
    later(b.id);
    await b.ask();
    const t2 = (await linkFor(dad)).split('/').pop();
    later(b.id);
    await b.ask();
    const t3 = (await linkFor(dad)).split('/').pop();
    check('a newer request replaces the older link', (await G(t2)).json.status === 'expired' && (await G(t3)).json.status === 'pending');
    const no = await G(t3, '/respond', { agree: false });
    me = await b.me();
    check('declining is recorded without a code', no.json.status === 'declined' && (await b.request()).state === 'declined', no.json);
    check('the learner stays at the guardian step, and what waited is forgotten', me.consentState === 'pending' && me.onboarded === false && db(`select pending_join is null and batch_id is null from users where id='${b.id}'`) === 't', me);
    later(b.id);
    check('they may ask again', (await b.ask()).json.state === 'pending');

    // ---- limits ----
    later(b.id);
    check('five requests a day at most', (await b.ask()).status === 200 && (later(b.id), (await b.ask()).json.error === 'guardian_limit'));
    const c = await learner('G-003');
    await c.about(jc.code);
    check('and a number cannot be pestered from another account', (await c.ask(dad)).json.error === 'guardian_limit');

    // ---- the code closes while waiting ----
    const aunt = guardianNumber();
    await c.ask(aunt);
    const t4 = (await linkFor(aunt)).split('/').pop();
    db(`update join_codes set active = false where id='${jc.id}'`);
    const c4 = await codeFor(t4, aunt);
    await G(t4, '/respond', { agree: true, confirmAdult: true, code: c4.code });
    me = await c.me();
    check('the agreement stands, and the learner finishes joining with a current code', me.consentState === 'given' && me.onboarded === false && db(`select count(*) from memberships where user_id='${c.id}'`) === '0' && (await c.request()).state === 'granted', me);
    db(`update join_codes set active = true where id='${jc.id}'`);
    const fin = await c.about(jc.code);
    check('which they can, without asking the guardian twice', fin.json.next === 'home' && (await c.me()).onboarded === true, fin.json);
  } catch (e) { fails++; console.log('FAIL  the test stopped:', e.stack?.slice(0, 600)); }
  finally { try { await cleanup(); } catch (e) { fails++; console.log('FAIL  clean-up:', e.message); } }
  console.log(fails ? `${fails} failed` : 'All passed');
  if (fails) process.exit(1);
})();
