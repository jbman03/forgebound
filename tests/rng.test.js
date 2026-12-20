import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../rules/rng.js';

test('same seed gives same sequence', () => {
  const a = createRng(42), b = createRng(42);
  for (let i = 0; i < 5; i++) assert.equal(a.next(), b.next());
});

test('next is in [0,1)', () => {
  const r = createRng(7);
  for (let i = 0; i < 1000; i++) { const v = r.next(); assert.ok(v >= 0 && v < 1); }
});

test('int stays in range and hits every value', () => {
  const r = createRng(1), seen = new Set();
  for (let i = 0; i < 10000; i++) {
    const v = r.int(1, 6);
    assert.ok(v >= 1 && v <= 6 && Number.isInteger(v));
    seen.add(v);
  }
  assert.equal(seen.size, 6);
});

test('fromState resumes the sequence', () => {
  const r = createRng(99); r.next(); r.next();
  const resumed = createRng.fromState(r.state());
  assert.equal(resumed.next(), r.next());
});

test('chance and pick', () => {
  const r = createRng(3);
  assert.equal(r.chance(0), false);
  assert.equal(r.chance(1), true);
  assert.ok(['a', 'b'].includes(r.pick(['a', 'b'])));
});
