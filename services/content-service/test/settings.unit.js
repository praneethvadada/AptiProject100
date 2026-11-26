// Settings rules, no database needed:  node test/settings.unit.js
const S = require('../src/lib/settings');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x).slice(0, 300)}`); };
const throws = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
const val = (layers, key) => S.resolve(layers, [key])[key];

// ---- defaults are the specification's ----
const d = S.defaults();
check('Practised default: 70% over 15 questions', d['mastery.practised.accuracy'] === 0.7 && d['mastery.practised.minAnswers'] === 15, d);
check('Mastered default: 80%, two sessions on two days, five medium/hard, at test pace', d['mastery.mastered.accuracy'] === 0.8 && d['mastery.mastered.minSessions'] === 2
  && d['mastery.mastered.minDistinctDays'] === 2 && d['mastery.mastered.minHardMedium'] === 5 && d['mastery.mastered.minPace'] === 'test');
check('Retained default: reviews on day 7 and 21', d['mastery.retained.reviewDays'].join() === '7,21');
check('Spaced review gaps 1, 3, 7, 14, 30 days', d['review.gapsDays'].join() === '1,3,7,14,30');
check('Pace stages x1.5, x1.0, x0.8; move up at 80% over 20', d['pace.multipliers.steady'] === 1.5 && d['pace.multipliers.test'] === 1 && d['pace.multipliers.exam_ready'] === 0.8 && d['pace.advance.accuracy'] === 0.8 && d['pace.advance.window'] === 20);
check('A topic opens when prerequisites are Practised', d['unlock.requiredLevel'] === 'practised');
check('the defaults satisfy their own rules', S.invariants(d).length === 0, S.invariants(d));

// ---- four levels: most specific wins ----
const app = { level: 'app', values: { 'pace.multipliers.steady': 1.6 } };
const company = { level: 'company', values: { 'pace.multipliers.steady': 1.4, 'target.percentages': 40 } };
const batch = { level: 'batch', values: { 'target.percentages': 35 } };
const student = { level: 'student', values: { 'target.percentages': 30 } };
check('nothing set: the default applies', val([], 'pace.multipliers.steady').source === 'default' && val([], 'pace.multipliers.steady').value === 1.5);
check('app beats default', val([app], 'pace.multipliers.steady').value === 1.6 && val([app], 'pace.multipliers.steady').source === 'app');
check('company beats app', val([app, company], 'pace.multipliers.steady').value === 1.4 && val([app, company], 'pace.multipliers.steady').source === 'company');
check('batch beats company', val([app, company, batch], 'target.percentages').value === 35 && val([app, company, batch], 'target.percentages').source === 'batch');
check('student beats batch', val([app, company, batch, student], 'target.percentages').value === 30 && val([app, company, batch, student], 'target.percentages').source === 'student');
check('a level that does not set a key does not hide a lower one', val([app, company, batch, student], 'pace.multipliers.steady').value === 1.4);
check('no target anywhere: no value (the roadmap time applies)', val([app, company], 'target.averages').value === null && val([app, company], 'target.averages').source === 'default');
check('company comes from the student first, then the batch', S.companyOf({ company: 'TCS' }, { company: 'WIPRO' }) === 'WIPRO' && S.companyOf({ company: 'TCS' }, {}) === 'TCS' && S.companyOf({}, {}) === null);

// ---- levels a setting may be changed at ----
check('mastery rules: app and batch only', S.defFor('mastery.practised.accuracy').levels.join() === 'app,batch');
check('pace multipliers: all four levels', S.defFor('pace.multipliers.test').levels.length === 4);
check('topic target: company, batch and student (the app value is the roadmap)', S.defFor('target.percentages').levels.join() === 'company,batch,student');
check('target company: batch and student', S.defFor('company').levels.join() === 'batch,student');
check('unknown key has no definition', S.defFor('mastery.nonsense') === null && S.defFor('target.Not A Slug') === null);

// ---- value checks ----
const def = (k) => S.defFor(k);
check('whole number in range accepted', S.checkValue(def('mastery.practised.minAnswers'), 12) === 12);
check('out of range refused with a plain message', /from 1 to 200/.test(throws(() => S.checkValue(def('mastery.practised.minAnswers'), 0))));
check('fraction refused for a count', throws(() => S.checkValue(def('mastery.practised.minAnswers'), 12.5)) !== null);
check('percentage must be 10 to 100', throws(() => S.checkValue(def('mastery.practised.accuracy'), 70)) !== null && S.checkValue(def('mastery.practised.accuracy'), 0.75) === 0.75);
check('enum refuses a stage that does not exist', throws(() => S.checkValue(def('mastery.mastered.minPace'), 'fast')) !== null && S.checkValue(def('mastery.mastered.minPace'), 'steady') === 'steady');
check('days must increase', throws(() => S.checkValue(def('review.gapsDays'), [3, 1, 7])) !== null && S.checkValue(def('review.gapsDays'), [2, 5, 10]).join() === '2,5,10');
check('too many review days refused', throws(() => S.checkValue(def('mastery.retained.reviewDays'), [1, 2, 3, 4, 5, 6, 7])) !== null);
check('only the six companies are accepted', S.checkValue(def('company'), 'TCS') === 'TCS' && throws(() => S.checkValue(def('company'), 'Google')) !== null);
check('target seconds 5 to 900', S.checkValue(def('target.percentages'), 40) === 40 && throws(() => S.checkValue(def('target.percentages'), 2)) !== null);

// ---- rules that tie settings together ----
const eff = (o) => ({ ...S.defaults(), ...o });
check('pace stages must get tighter', S.invariants(eff({ 'pace.multipliers.test': 1.8 })).length === 1);
check('Practised window cannot be below the questions needed', S.invariants(eff({ 'mastery.practised.window': 10 })).length === 1);
check('distinct days cannot exceed the sessions', S.invariants(eff({ 'mastery.mastered.minDistinctDays': 3 })).length === 1);
check('a stricter but sensible set passes', S.invariants(eff({ 'mastery.practised.minAnswers': 20, 'mastery.practised.window': 25, 'pace.multipliers.steady': 1.4 })).length === 0);

// ---- shape the learning engine reads ----
const nested = S.nest({ 'pace.multipliers.steady': 1.5, 'mastery.retained.reviewDays': [7, 21], company: 'TCS', 'target.percentages': 40, 'unlock.requiredLevel': 'practised' });
check('nested settings: dotted keys become objects; company and targets are left out', nested.pace.multipliers.steady === 1.5 && nested.mastery.retained.reviewDays.length === 2 && nested.unlock.requiredLevel === 'practised' && !('company' in nested) && !JSON.stringify(nested).includes('target'), nested);

console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
