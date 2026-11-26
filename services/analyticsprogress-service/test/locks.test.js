// Prerequisite locks and early open (R-05, LP-02/03): the pure rules. Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/lib/progress');

const topic = (slug, prerequisites = []) => ({ slug, name: slug.toUpperCase(), code: slug.toUpperCase(), prerequisites });
// A: no prerequisites. B needs A. C needs A and B. D needs C.
const topics = [topic('a'), topic('b', ['a']), topic('c', ['a', 'b']), topic('d', ['c'])];
const prog = (o) => new Map(Object.entries(o).map(([slug, status]) => [slug, { status }]));
const grant = (reason = 'Class is ahead', scope = 'student') => ({ id: 1, reason, scope, openedAt: '2026-11-25' });
const at = (states, slug) => states.get(slug);

test('a topic with no prerequisites is open', () => {
  assert.equal(at(P.computeStates(topics, prog({})), 'a').locked, false);
});

test('a topic is locked until every prerequisite is Practised', () => {
  assert.equal(at(P.computeStates(topics, prog({})), 'b').locked, true);
  assert.equal(at(P.computeStates(topics, prog({ a: 'learning' })), 'b').locked, true, 'learning is not enough');
  assert.equal(at(P.computeStates(topics, prog({ a: 'practised' })), 'b').locked, false);
  assert.equal(at(P.computeStates(topics, prog({ a: 'practised' })), 'c').locked, true, 'C also needs B');
  assert.equal(at(P.computeStates(topics, prog({ a: 'mastered', b: 'practised' })), 'c').locked, false, 'mastered counts as better than practised');
});

test('the locked topic says what it still needs', () => {
  const s = P.computeStates(topics, prog({ a: 'practised' }));
  assert.deepEqual(at(s, 'c').needs, ['b']);
  assert.deepEqual(at(P.computeStates(topics, prog({})), 'c').needs, ['a', 'b']);
});

test('a strict programme can require Mastered', () => {
  const strict = { requiredLevel: 'mastered' };
  assert.equal(at(P.computeStates(topics, prog({ a: 'practised' }), strict), 'b').locked, true);
  assert.equal(at(P.computeStates(topics, prog({ a: 'mastered' }), strict), 'b').locked, false);
  assert.equal(at(P.computeStates(topics, prog({ a: 'retained' }), strict), 'b').locked, false, 'retained is better than mastered');
});

test('a trainer can open a locked topic early; the reason travels with it', () => {
  const s = P.computeStates(topics, prog({}), { grants: new Map([['c', grant('Revision week')]]) });
  assert.equal(at(s, 'c').locked, false);
  assert.equal(at(s, 'c').openedEarly.reason, 'Revision week');
  assert.deepEqual(at(s, 'c').needs, ['a', 'b'], 'it still remembers what it skipped');
});

test('an early open opens only that topic, not the ones after it', () => {
  const s = P.computeStates(topics, prog({}), { grants: new Map([['c', grant()]]) });
  assert.equal(at(s, 'd').locked, true, 'D needs C to be Practised, not just open');
  assert.equal(at(s, 'b').locked, true);
});

test('an early open on a topic that was never locked changes nothing', () => {
  const s = P.computeStates(topics, prog({ a: 'practised' }), { grants: new Map([['b', grant()]]) });
  assert.equal(at(s, 'b').locked, false);
  assert.equal(at(s, 'b').openedEarly, null, 'not reported as opened early when its prerequisites are met');
});

test('a topic already started never locks again, even if a prerequisite later drops', () => {
  const s = P.computeStates(topics, prog({ a: 'learning', b: 'learning' }));
  assert.equal(at(s, 'b').locked, false, 'B was started while A was practised; A has since dropped back');
});

test('a topic passed in the baseline test (mastered) is never locked', () => {
  assert.equal(at(P.computeStates(topics, prog({ c: 'mastered' })), 'c').locked, false);
});

test('lockView: a locked topic lists what it needs with their progress', () => {
  const s = P.computeStates(topics, prog({ a: 'learning' }));
  const v = P.lockView(topics, s, 'c', 'practised');
  assert.deepEqual(v.needs.map((n) => [n.slug, n.status]), [['a', 'learning'], ['b', 'not_started']]);
  assert.equal(v.requiredLevel, 'practised');
  assert.equal(v.openedEarly, null);
});

test('lockView: an early-opened topic says so, with the reason; an open topic has no lock view', () => {
  const s = P.computeStates(topics, prog({}), { grants: new Map([['b', grant('Catch-up class', 'batch')]]) });
  const v = P.lockView(topics, s, 'b');
  assert.equal(v.openedEarly.reason, 'Catch-up class');
  assert.equal(v.openedEarly.by, 'your batch');
  assert.equal(P.lockView(topics, P.computeStates(topics, prog({})), 'a'), null);
});
