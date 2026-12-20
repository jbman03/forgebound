import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { xpToNext, applyXp, spendPoint, LEVEL_CAP } from '../rules/leveling.js';
import { newGameState } from '../rules/save.js';

const warrior = JSON.parse(readFileSync('data/classes.json', 'utf8')).find((c) => c.id === 'warrior');
const fresh = () => newGameState({ name: 'A', classId: 'warrior', seed: 1 });

test('xp needed per level: round(40 * level^1.5)', () => {
  assert.deepEqual([1, 2, 3, 4].map(xpToNext), [40, 113, 208, 320]);
});

test('xp under the threshold does not level', () => {
  const r = applyXp(fresh(), warrior, 39);
  assert.equal(r.levelsGained, 0); assert.equal(r.state.level, 1); assert.equal(r.state.xp, 39);
});

test('one kill can grant several levels; leftover xp carries', () => {
  const r = applyXp(fresh(), warrior, 40 + 113 + 5);
  assert.equal(r.levelsGained, 2); assert.equal(r.state.level, 3); assert.equal(r.state.xp, 5);
});

test('each level gives +1 to both main stats, 1 free point, and a full heal', () => {
  const s = fresh(); s.hp = 3; s.mp = 1;
  const r = applyXp(s, warrior, 40);
  assert.deepEqual(r.state.alloc, { STR: 1, DEX: 0, INT: 0, WIS: 0, VIT: 1 });
  assert.equal(r.state.unspent, 1);
  assert.equal(r.state.hp, null); assert.equal(r.state.mp, null);
});

test('level cap 15 in this build: xp stops at the cap', () => {
  const s = fresh(); s.level = LEVEL_CAP;
  const r = applyXp(s, warrior, 99999);
  assert.equal(r.levelsGained, 0); assert.equal(r.state.level, 15); assert.equal(r.state.xp, 0);
});

test('spendPoint moves one unspent point into a stat', () => {
  const s = { ...fresh(), unspent: 2 };
  const r = spendPoint(s, 'DEX');
  assert.equal(r.unspent, 1); assert.equal(r.alloc.DEX, 1);
  assert.throws(() => spendPoint({ ...fresh(), unspent: 0 }, 'DEX'));
  assert.throws(() => spendPoint({ ...s }, 'LUCK'));
});
