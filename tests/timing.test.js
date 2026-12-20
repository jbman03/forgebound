import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgeTap, attackMult, blockFraction } from '../rules/timing.js';

const w = { windowStartMs: 600, windowEndMs: 900, setting: 'on' }; // center 750

test('tap within 80 ms of the window center is perfect', () => {
  assert.equal(judgeTap({ ...w, tapMs: 750 }), 'perfect');
  assert.equal(judgeTap({ ...w, tapMs: 830 }), 'perfect');
});
test('tap inside the window is good', () => {
  assert.equal(judgeTap({ ...w, tapMs: 610 }), 'good');
  assert.equal(judgeTap({ ...w, tapMs: 900 }), 'good');
});
test('tap outside the window or no tap is a miss', () => {
  assert.equal(judgeTap({ ...w, tapMs: 500 }), 'miss');
  assert.equal(judgeTap({ ...w, tapMs: 901 }), 'miss');
  assert.equal(judgeTap({ ...w, tapMs: null }), 'miss');
});
test('timed taps off gives average for any tap', () => {
  assert.equal(judgeTap({ ...w, setting: 'off', tapMs: null }), 'average');
  assert.equal(judgeTap({ ...w, setting: 'off', tapMs: 750 }), 'average');
});
test('an interrupted window (tab hidden) is average, never a miss', () => {
  assert.equal(judgeTap({ ...w, tapMs: null, interrupted: true }), 'average');
});
test('multipliers and block fractions', () => {
  assert.deepEqual(['perfect', 'good', 'average', 'miss'].map(attackMult), [1.4, 1.25, 1.15, 1]);
  assert.deepEqual(['perfect', 'good', 'average', 'miss'].map(blockFraction), [0.3, 0.3, 0.15, 0]);
});

import { BAR } from '../src/ui/TimingBar.js';
test('timing bar zones are sane: green inside the run, gold inside green', () => {
  assert.ok(BAR.windowStartMs > 0 && BAR.windowEndMs < BAR.durationMs);
  const mid = (BAR.windowStartMs + BAR.windowEndMs) / 2;
  const j = (tapMs) => judgeTap({ tapMs, ...BAR, setting: 'on' });
  assert.equal(j(mid), 'perfect');
  assert.equal(j(BAR.windowStartMs + 1), 'good');
  assert.equal(j(BAR.windowStartMs - 50), 'miss');
  assert.ok((BAR.windowEndMs - BAR.windowStartMs) >= 250, 'green zone at least 250 ms wide');
});
