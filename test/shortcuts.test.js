import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatShortcut } from '../public/util.js';

const input = { tagName: 'TEXTAREA' };
const key = (key, options = {}) => chatShortcut({ key, target: { tagName: 'BODY' }, ...options }, input);

test('slash focuses chat without taking over text entry or form controls', () => {
  assert.equal(key('/'), 'focus');
  assert.equal(key('/', { shiftKey: true, code: 'Digit7' }), 'focus');
  for (const target of [input, { tagName: 'INPUT' }, { tagName: 'SELECT' }, { isContentEditable: true }]) {
    assert.equal(key('/', { target }), null);
  }
  assert.equal(key('/', { altKey: true }), null);
  assert.equal(key('?', { code: 'Slash' }), null);
});

test('Alt+1 through Alt+9 work while drafting, including Option on macOS', () => {
  for (let n = 1; n <= 9; n++) {
    assert.equal(key(String(n), { altKey: true, target: input }), n);
  }
  assert.equal(key('™', { code: 'Digit2', altKey: true }), 2);
  assert.equal(key('0', { code: 'Digit0', altKey: true }), null);
  assert.equal(key('2'), null);
  assert.equal(key('2', { altKey: true, target: { tagName: 'TEXTAREA' } }), null);
});

test('ignore composition, handled events and other modifier combinations', () => {
  assert.equal(key('1', { altKey: true, shiftKey: true }), null);
  assert.equal(key('1', { altKey: true, getModifierState: (k) => k === 'AltGraph' }), null);
  for (const flag of ['isComposing', 'defaultPrevented', 'metaKey', 'ctrlKey']) {
    assert.equal(key('/', { [flag]: true }), null);
    assert.equal(key('1', { altKey: true, [flag]: true }), null);
  }
});
