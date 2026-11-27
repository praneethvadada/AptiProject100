// R-08 daily plan rules (LP-06, FD-02; spec 7.7).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../src/lib/daily');

test('at the default 6 hours a week a day is 50 minutes: 8 warm-up, 30 new, 12 review', () => {
  assert.deepEqual(D.minutesFor(6), { daily: 50, warmup: 8, review: 12, newLearning: 30 });
});

test('warm-up stays within 5 to 10 minutes and review within 10 to 15, whatever the hours', () => {
  for (const h of [1, 3, 6, 10, 20, 40]) {
    const m = D.minutesFor(h);
    assert.ok(m.warmup >= 5 && m.warmup <= 10 && m.review >= 10 && m.review <= 15 && m.newLearning >= 10, JSON.stringify(m));
  }
  assert.equal(D.minutesFor(3).newLearning, 10);
  assert.equal(D.minutesFor(10).newLearning, 58);
  assert.deepEqual([5, 8, 10].map(D.warmupCount), [7, 11, 14]);
});

test('weak, slow and untried skills weigh more; strong ones keep some weight', () => {
  const w = (s, t = 30) => D.warmupWeight(s, t);
  assert.equal(w(undefined), 3);
  assert.equal(w({ answers: 10, correct: 10, medianSeconds: 10 }), 1);
  assert.equal(w({ answers: 10, correct: 10, medianSeconds: 60 }), 2);
  assert.equal(w({ answers: 10, correct: 5, medianSeconds: 10 }), 3);
  assert.ok(w({ answers: 10, correct: 1, medianSeconds: 90 }) > w({ answers: 10, correct: 8, medianSeconds: 10 }));
});

const t = (slug, extra) => ({ slug, week: 1, status: 'not_started', locked: false, parts: 0, partsRead: 0, lessonDone: false, lessonAllowed: true, questions: 0, ...extra });

test('the new topic is the first in plan order that is open, not yet practised and has something to do', () => {
  const list = [t('empty'), t('locked', { locked: true, questions: 9 }), t('done', { status: 'practised', questions: 9 }), t('skipped', { status: 'mastered', questions: 9 }), t('next', { questions: 9 }), t('later', { questions: 9 })];
  assert.equal(D.pickNew(list).slug, 'next');
  assert.equal(D.pickNew([t('a'), t('b')]), null);
});

test('a topic already being learnt comes first, unless it is in a later week', () => {
  const list = [t('first', { questions: 5 }), t('begun', { status: 'learning', questions: 5, week: 2 })];
  assert.equal(D.pickNew(list, 2).slug, 'begun');
  assert.equal(D.pickNew(list, 1).slug, 'first');
});

test('a lesson the free plan has not opened does not choose a topic on its own', () => {
  assert.equal(D.pickNew([t('shut', { parts: 5, lessonAllowed: false }), t('open', { parts: 5 })]).slug, 'open');
  assert.equal(D.pickNew([t('shut', { parts: 5, lessonAllowed: false, questions: 4 })]).slug, 'shut');   // it can still be practised
  assert.equal(D.pickNew([t('read', { parts: 5, lessonDone: true })]), null);
});

const state = (extra = {}) => ({ minutes: D.minutesFor(6), warmup: { available: true, done: false }, topic: { parts: 6, from: 2, read: 2, lessonDone: false, questions: 15, practised: false },
  review: { topics: 2, mix: 0, done: false }, mistakes: { due: 3, done: false }, ...extra });
const brief = (items) => items.map((i) => `${i.id}:${i.minutes}:${i.done ? 'y' : 'n'}`).join(' ');

test('a full day as on the wireframe: warm-up, learn, practise, review and mistakes', () => {
  const items = D.itemsFor(state());
  assert.equal(brief(items), 'warmup:8:n learn:15:n practise:15:n review:6:n mistakes:6:n');
  assert.deepEqual({ from: items[1].fromPart, to: items[1].toPart, q: items[2].questions }, { from: 3, to: 4, q: 10 });
});

test('each item is ticked by the work done', () => {
  const s = state({ warmup: { available: true, done: true }, topic: { parts: 6, from: 2, read: 4, lessonDone: false, questions: 15, practised: true },
    review: { topics: 0, mix: 0, done: true }, mistakes: { due: 0, done: true } });
  assert.ok(D.itemsFor(s).every((i) => i.done));
  assert.equal(D.itemsFor(state({ topic: { parts: 6, from: 2, read: 3, lessonDone: false, questions: 15, practised: false } }))[1].done, false);   // one part is not two
});

test('what there is nothing to do for is left out, and the minutes go to the rest', () => {
  const noLesson = D.itemsFor(state({ topic: { parts: 0, from: 0, read: 0, lessonDone: false, questions: 4, practised: false }, mistakes: { due: 0, done: false } }));
  assert.equal(brief(noLesson), 'warmup:8:n practise:30:n review:12:n');
  assert.equal(noLesson[1].questions, 4);
  assert.equal(brief(D.itemsFor(state({ topic: { parts: 6, from: 6, read: 6, lessonDone: true, questions: 15, practised: false }, review: { topics: 0, mix: 0, done: false } }))), 'warmup:8:n practise:30:n mistakes:12:n');
  assert.equal(D.itemsFor(state({ warmup: { available: false, done: false }, topic: null, review: { topics: 0, mix: 0, done: false }, mistakes: { due: 0, done: false } })).length, 0);
  assert.equal(D.itemsFor(state({ review: { topics: 0, mix: 3, done: false } }))[3].id, 'review');
});

test('the streak counts days with the warm-up and one more item', () => {
  const day = (d, ...kinds) => kinds.map((kind) => ({ day: d, kind }));
  const history = [...day('2026-11-23', 'warmup', 'topic'), ...day('2026-11-24', 'warmup', 'lesson'), ...day('2026-11-25', 'warmup', 'review')];
  assert.equal(D.streakFrom(history, '2026-11-26'), 3);                                    // today still to do
  assert.equal(D.streakFrom([...history, ...day('2026-11-26', 'warmup', 'mistakes')], '2026-11-26'), 4);
  assert.equal(D.streakFrom([...history, ...day('2026-11-26', 'warmup')], '2026-11-26'), 3);
  assert.equal(D.streakFrom(history, '2026-11-27'), 0);                                    // a day was missed
  assert.equal(D.streakFrom([...day('2026-11-25', 'topic', 'review')], '2026-11-26'), 0);   // no warm-up
});
