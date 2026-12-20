import { test } from 'node:test';
import assert from 'node:assert/strict';
import { xpFromKill, defeatPenalty } from '../rules/rewards.js';

test('full XP until the monster is 8+ levels below', () => {
  assert.equal(xpFromKill(100, 1, 8), 100); // gap 7
  assert.equal(xpFromKill(100, 5, 1), 100); // monster above player
  assert.equal(xpFromKill(100, 1, 9), 85);  // gap 8
  assert.equal(xpFromKill(100, 1, 21), 10); // gap 20 floors at 10%
  assert.equal(xpFromKill(3, 1, 30), 1);    // never below 1
});

test('defeat costs 10% of carried gold, floored', () => {
  assert.deepEqual([0, 9, 125].map(defeatPenalty), [0, 0, 12]);
});
