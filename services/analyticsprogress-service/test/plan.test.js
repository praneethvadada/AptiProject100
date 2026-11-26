// R-07 placement and plan rules (BT-03, LP-04, LP-05, FD-04), on the specification's own 78 topics.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const PL = require('../src/lib/placement');
const PN = require('../src/lib/plan');
const { DEFAULT_SETTINGS } = require('../src/lib/config');

// The specification's roadmap (content-service seed) as the topic list.
const spec = require(path.join(__dirname, '..', '..', 'content-service', 'src', 'seed', 'roadmap-spec.js'));
// Rows are [code, name, needs, week, seconds]. The position keeps the table's order inside a week, prerequisites first.
const topics = spec.ROADMAP_ROWS.map(([code, name, needs, week], i) => ({ code, slug: code.toLowerCase(), name, week, position: i, prerequisites: needs.map((n) => n.toLowerCase()) }));
const rules = DEFAULT_SETTINGS.placement;
const item = (topicCode, section, correct, withinTarget = correct) => ({ topicCode, section, answered: true, correct, withinTarget, seconds: withinTarget ? 20 : 200, targetSeconds: 60 });
const spread = (placement) => Object.fromEntries(placement.clusters.map((k) => [k.key, k.mode]));
const week = (layout) => new Map(layout.weeks.flatMap((w) => w.topics.map((t) => [t.slug, w.week])));
const inOrder = (layout, modes) => {
  const at = week(layout);
  return topics.flatMap((t) => t.prerequisites.filter((p) => at.has(t.slug) && at.has(p) && at.get(p) > at.get(t.slug)).map((p) => `${t.code} before ${p}`));
};
const plan = (modes, weeks = 12, hours = 6, extra = {}) => PN.layoutPlan(topics, modes, { weeks, hoursPerWeek: hours, rules: DEFAULT_SETTINGS.plan, ...extra });
const all = Object.fromEntries(topics.map((t) => [t.slug, 'full']));

test('every one of the 78 topics is in exactly one cluster', () => {
  assert.equal(topics.length, 78);
  const codes = PL.CLUSTERS.flatMap((k) => k.codes);
  assert.equal(codes.length, new Set(codes).size);
  assert.deepEqual(topics.map((t) => t.code).filter((c) => !codes.includes(c)), []);
  assert.equal(codes.length, 78);
});

test('a cluster is tested out, reviewed quickly or learnt in full from accuracy and time', () => {
  const d = (asked, correct, within) => PL.decide({ asked, correct, within }, rules);
  assert.deepEqual(d(2, 2, 2), { mode: 'test_out', reason: 'strong' });
  assert.deepEqual(d(5, 5, 4), { mode: 'test_out', reason: 'strong' });
  assert.deepEqual(d(5, 5, 3), { mode: 'quick_review', reason: 'slow' });
  assert.deepEqual(d(2, 1, 1), { mode: 'quick_review', reason: 'unsteady' });
  assert.deepEqual(d(1, 1, 1), { mode: 'quick_review', reason: 'few_questions' });   // one question never skips anything
  assert.deepEqual(d(3, 1, 1), { mode: 'full', reason: 'weak' });
  assert.deepEqual(d(0, 0, 0), { mode: 'full', reason: 'not_asked' });
});

test('placement from a baseline, per cluster and per area', () => {
  const items = [item('Q8', 'quant', true), item('Q9', 'quant', true), item('Q14', 'quant', true), item('Q10', 'quant', true, false), item('Q11', 'quant', true, false),
    item('L1', 'logical', false), item('L2', 'logical', false), item('F1', 'foundations', true), item('F4', 'foundations', true)];
  const p = PL.place(items, topics, rules);
  assert.equal(spread(p)['Q-ratio'], 'test_out');
  assert.equal(spread(p)['Q-money'], 'quick_review');
  assert.equal(spread(p)['L-series'], 'full');
  assert.equal(spread(p)['D-sets'], 'full');
  assert.deepEqual(p.foundations, { eligible: true, withinPercent: 100 });
  const modes = PL.topicModes(p, topics, { skipFoundations: false });
  assert.equal(modes.q13, 'test_out');          // the whole cluster goes with it
  assert.equal(modes.f9, 'full');
  const skipped = PL.topicModes(p, topics, { skipFoundations: true });
  assert.ok(topics.filter((t) => t.code.startsWith('F')).every((t) => skipped[t.slug] === 'test_out'));
  const areas = Object.fromEntries(PL.areaModes(p, skipped).map((a) => [a.key, a]));
  assert.equal(areas.foundations.mode, 'test_out');
  assert.equal(areas.logical.mode, 'full');
  assert.equal(areas.quant.slow, false);
  // An area takes the word for most of its topics; ties show the more careful one.
  const word = (m) => PL.areaModes(p, { ...skipped, ...m }).find((a) => a.key === 'di').mode;
  const di = (n) => Object.fromEntries(topics.filter((t) => t.code.startsWith('D')).map((t, i) => [t.slug, i < n ? 'test_out' : 'full']));
  assert.deepEqual([word(di(7)), word(di(6)), word(di(3))], ['test_out', 'test_out', 'full']);
});

test('the foundations can be skipped only when most are right within target time', () => {
  const items = Array.from({ length: 10 }, (_, i) => item('F1', 'foundations', true, i < 7));
  assert.deepEqual(PL.place(items, topics, rules).foundations, { eligible: false, withinPercent: 70 });
  const p = PL.place(items, topics, rules);
  assert.equal(PL.topicModes(p, topics, { skipFoundations: true }).f9, 'full');     // asking to skip changes nothing when not eligible
});

test('the 12-week plan of a beginner is the specification\'s own weeks, and fits 6 hours a week', () => {
  const l = plan(all);
  assert.deepEqual([...week(l)].filter(([s, w]) => topics.find((t) => t.slug === s).week !== w), []);
  assert.equal(l.tooTight, false);
  assert.equal(l.weeks.length, 12);
});

test('6, 8 and 16 week programmes keep every topic and the prerequisite order', () => {
  for (const weeks of [6, 8, 12, 16]) {
    for (const hours of [2, 6, 12]) {
      const l = plan(all, weeks, hours);
      assert.equal(week(l).size, 78, `${weeks} weeks, ${hours} h`);
      assert.deepEqual(inOrder(l), [], `${weeks} weeks, ${hours} h`);
      assert.equal(l.weeks.length, weeks);
    }
  }
});

test('no teaching week is empty in any programme length', () => {
  for (const weeks of [6, 8, 12, 16]) {
    const l = plan(all, weeks, 12);
    const teaching = PN.scaleWeek(11, weeks);
    assert.deepEqual(l.weeks.slice(0, teaching).filter((w) => !w.topics.length).map((w) => w.week), [], `${weeks} weeks`);
  }
});

test('a short or light programme says how many hours it really needs', () => {
  const six = plan(all, 6, 6);
  assert.equal(six.tooTight, true);
  assert.ok(six.hoursNeeded > 6 && six.hoursNeeded <= 10, String(six.hoursNeeded));
  assert.equal(plan(all, 6, six.hoursNeeded).tooTight, false);
  assert.equal(plan(all, 16, 6).tooTight, false);
});

test('when the default weeks are too heavy but the hours suffice overall, topics are spread out', () => {
  const l = plan(all, 12, 4.5);   // 135 minutes a week: week 10 alone needs 150
  assert.equal(l.evened, true);
  assert.equal(l.tooTight, false, JSON.stringify(l.weeks.map((w) => w.minutes)));
  assert.deepEqual(inOrder(l), []);
});

test('testing out shortens the plan; quick reviews take less time', () => {
  const modes = { ...all };
  for (const t of topics) { if (t.code.startsWith('F')) modes[t.slug] = 'test_out'; if (t.code.startsWith('V')) modes[t.slug] = 'quick_review'; }
  const l = plan(modes);
  assert.equal(week(l).size, 68);
  assert.ok(l.minutesNeeded < plan(all).minutesNeeded - 150);
  // Week 1 was all foundations: the rest moves up, so no teaching week is left empty, and the order holds.
  assert.deepEqual(l.weeks.slice(0, 11).filter((w) => !w.topics.length).map((w) => w.week), []);
  assert.deepEqual(inOrder(l), []);
  assert.equal(l.tooTight, false);
  assert.equal(plan(all, 12, 6, { done: ['q1'] }).weeks.flatMap((w) => w.topics).some((t) => t.slug === 'q1'), false);
});

test('weeks are counted from the Monday the plan starts', () => {
  assert.equal(PN.mondayOf('2026-11-26'), '2026-11-23');
  assert.equal(PN.mondayOf('2026-11-29'), '2026-11-23');
  assert.equal(PN.weekNow('2026-11-23', '2026-11-26', 12), 1);
  assert.equal(PN.weekNow('2026-11-23', '2026-11-30', 12), 2);
  assert.equal(PN.weekNow('2026-12-07', '2026-11-26', 12), 1);
  assert.equal(PN.weekNow('2026-01-05', '2026-11-26', 12), 12);
  assert.deepEqual([0, 1, 2, 3, 5, 6].map((i) => PN.reviewDelay(i)), [0, 0, 0, 1, 1, 2]);
});
