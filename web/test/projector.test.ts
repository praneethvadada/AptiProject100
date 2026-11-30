// R-23 projector rules. Node 22.18 or newer (it reads TypeScript directly):  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backStep, keyCommand, nextStep } from '../src/modules/trainer/live/projectorKeys.ts';

type S = Parameters<typeof nextStep>[0];
const at = (stage: S['stage'], no: number | null, states: S['questions'][number]['state'][], status: S['status'] = 'open'): S =>
  ({ status, stage, current: no === null ? null : { no }, questions: states.map((state, i) => ({ no: i + 1, state })) });

test('forward walks through a class: show, close, result, next', () => {
  assert.deepEqual(nextStep(at('lobby', null, ['waiting', 'waiting'])), { path: 'show', no: 1 });
  assert.deepEqual(nextStep(at('voting', 1, ['voting', 'waiting'])), { path: 'close' });
  assert.deepEqual(nextStep(at('closed', 1, ['closed', 'waiting'])), { path: 'reveal' });
  assert.deepEqual(nextStep(at('revealed', 1, ['revealed', 'waiting'])), { path: 'show', no: 2 });
});

test('voting is never skipped straight to the result', () => {
  assert.notDeepEqual(nextStep(at('voting', 1, ['voting'])), { path: 'reveal' });
});

test('the next question is the first one not shown yet, even out of order', () => {
  assert.deepEqual(nextStep(at('revealed', 3, ['revealed', 'waiting', 'revealed'])), { path: 'show', no: 2 });
});

test('forward does nothing after the last question or once the class has ended', () => {
  assert.equal(nextStep(at('revealed', 2, ['revealed', 'revealed'])), null);
  assert.equal(nextStep(at('revealed', 2, ['closed', 'revealed'])), null);
  assert.equal(nextStep(at('ended', null, ['waiting'], 'ended')), null);
});

test('back only reopens a closed question', () => {
  assert.deepEqual(backStep(at('closed', 2, ['revealed', 'closed'])), { path: 'show', no: 2 });
  for (const s of [at('lobby', null, ['waiting']), at('voting', 1, ['voting']), at('revealed', 1, ['revealed']), at('ended', null, ['closed'], 'ended')]) assert.equal(backStep(s), null);
});

test('clicker and keyboard keys', () => {
  for (const key of ['PageDown', 'ArrowRight', ' ', 'Enter']) assert.equal(keyCommand({ key }), 'forward', key);
  for (const key of ['PageUp', 'ArrowLeft']) assert.equal(keyCommand({ key }), 'back', key);
  for (const key of ['b', 'B', '.']) assert.equal(keyCommand({ key }), 'blank', key);
  assert.equal(keyCommand({ key: 'f' }), 'fullscreen');
  assert.equal(keyCommand({ key: 'T' }), 'timer');
});

test('keys that must do nothing', () => {
  for (const key of ['a', 'Escape', 'Tab', 'F5', 'ArrowDown', 'Shift']) assert.equal(keyCommand({ key }), null, key);
  assert.equal(keyCommand({ key: 'PageDown', repeat: true }), null);
  for (const held of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) assert.equal(keyCommand({ key: 'f', ...held }), null);
  for (const target of ['INPUT', 'SELECT', 'TEXTAREA']) assert.equal(keyCommand({ key: 'PageDown', target }), null, target);
});

test('a focused button or link keeps Space and Enter, and the clicker still works', () => {
  for (const target of ['BUTTON', 'A']) {
    assert.equal(keyCommand({ key: ' ', target }), null);
    assert.equal(keyCommand({ key: 'Enter', target }), null);
    assert.equal(keyCommand({ key: 'PageDown', target }), 'forward');
  }
});
