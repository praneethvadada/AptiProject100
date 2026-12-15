// Creates a SAMPLE lesson for F2 (tables, squares and cubes) through the content studio, to show the topic page.
// Written as the admin and approved by the dummy reviewer (nobody approves their own work). Safe to run again.
//   node scripts/seed-sample-lesson.js
const fs = require('fs'), path = require('path');
const DUMMY = require('./dummy-accounts');
const env = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const GW = `http://localhost:${env.GATEWAY_PORT || 18080}/api`;
const SOURCE = 'SAMPLE lesson (F2)';
const TOPIC = 'squares-cubes';

const note = (order, heading, text, recallQuestion, recallAnswer) => ({ type: 'concept_note', data: { heading, text, order, recallQuestion, recallAnswer, diagram: null } });
const formula = (order, f, meaning, example) => ({ type: 'formula_card', data: { formula: f, meaning, example, order } });
const ITEMS = [
  note(1, 'Know your tables by heart', 'Most aptitude questions hide a multiplication. If 17 × 6 takes you ten seconds, a whole section slips away.\n\nTo rebuild a product you have forgotten, split one number: 17 × 6 = 10 × 6 + 7 × 6 = 60 + 42 = 102.', 'Work out 17 × 6 by splitting 17 into tens and ones.', '60 + 42 = 102'),
  note(2, 'Squares up to 30', 'A square is a number times itself: 13² = 13 × 13 = 169.\n\n- A number ending in 5: multiply the front part by the next number, then write 25. So 35² is 3 × 4 = 12, then 25: 1225.\n- A number near a round one: 29² = (30 − 1)² = 900 − 60 + 1 = 841.', 'What is 45²?', '4 × 5 = 20, then 25: 2025'),
  note(3, 'Cubes up to 10', 'A cube is a number multiplied three times: 6³ = 6 × 6 × 6 = 216. Square first, then multiply by the number once more.\n\nLearn these by heart: 1, 8, 27, 64, 125, 216, 343, 512, 729, 1000.', 'What is 7³?', '49 × 7 = 343'),
  formula(1, '(a+b)^2 = a^2 + 2ab + b^2', 'The square of a sum', '23² = 400 + 120 + 9 = 529'),
  formula(2, '(a-b)^2 = a^2 - 2ab + b^2', 'The square of a difference', '29² = 900 − 60 + 1 = 841'),
  formula(3, 'a^2 - b^2 = (a-b)(a+b)', 'The difference of two squares', '37² − 33² = 4 × 70 = 280'),
  { type: 'solved_example', data: { problem: 'Find 51² without long multiplication.', order: 1,
    steps: ['Write 51 as 50 + 1.', 'Use (a + b)² = a² + 2ab + b² with a = 50 and b = 1.', 'Work out the three parts: 2500 + 100 + 1.', 'Add them: 2601.'],
    fadeStep: 2, fadeAnswer: '2500 + 100 + 1', whyPrompt: 'Why is it easier to split 51 as 50 + 1 than as 40 + 11?', shortcut: 'Near 50: (50 + k)² = 2500 + 100k + k².' } },
];

const call = async (url, method, token, body) => {
  const r = await fetch(GW + url, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const login = async (email, password) => {
  const r = await call('/auth/login', 'POST', null, { email, password });
  if (r.status !== 200) throw new Error(`Could not sign in ${email}: ${r.json.error}`);
  return r.json.accessToken;
};

(async () => {
  const admin = await login(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
  const reviewer = await login(DUMMY.STAFF.reviewer, DUMMY.PASSWORDS.reviewer);
  const have = await call(`/author-editing/items?topic=${TOPIC}&limit=100`, 'GET', admin);
  if (have.status !== 200) throw new Error(`The content studio is not reachable (${have.status}). Is the stack running?`);
  const existing = [];
  for (const i of have.json.items) {
    const full = await call(`/author-editing/items/${i.id}`, 'GET', admin);
    if (full.json.item?.sourceTitle === SOURCE) existing.push(full.json.item);
  }
  if (existing.length) { console.log(`The sample lesson is already there (${existing.length} items). Nothing to do.`); return; }
  for (const item of ITEMS) {
    const created = await call('/author-editing/items', 'POST', admin, { type: item.type, topicSlug: TOPIC, data: item.data, sourceTitle: SOURCE });
    if (created.status !== 201) throw new Error(`Could not create ${item.type}: ${created.json.error}`);
    const id = created.json.item.id;
    for (const [action, token] of [['submit', admin], ['approve', reviewer]]) {
      const r = await call(`/author-editing/items/${id}/${action}`, 'POST', token, {});
      if (r.status !== 200) throw new Error(`Could not ${action} ${item.type}: ${r.json.error}`);
    }
    console.log(`published ${item.type.padEnd(15)} ${item.data.heading ?? item.data.meaning ?? item.data.problem}`);
  }
  console.log('\nSample lesson published. Open the F2 topic in the student app.');
})().catch((e) => { console.error(e.message); process.exit(1); });
