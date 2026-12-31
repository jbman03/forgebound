import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { xpToNext, applyXp, LEVEL_CAP } from '../rules/leveling.js';
import { newGameState } from '../rules/save.js';

const warrior = JSON.parse(readFileSync('data/classes.json', 'utf8')).find((c) => c.id === 'warrior');
const fresh = () => newGameState({ name: 'A', classId: 'warrior', seed: 1 });

test('the first levels cost 1000 XP, then each asks for 300 more', () => {
  assert.deepEqual([1, 5, 6, 10, 24, 49, 50, 99].map(xpToNext), [1000, 1000, 1300, 2500, 6700, 14200, 14500, 24300]);
});

test('xp under the threshold does not level', () => {
  const r = applyXp(fresh(), warrior, 999);
  assert.equal(r.levelsGained, 0); assert.equal(r.state.level, 1); assert.equal(r.state.xp, 999);
});

test('one kill can grant several levels; leftover xp carries', () => {
  const r = applyXp(fresh(), warrior, 2005);
  assert.equal(r.levelsGained, 2); assert.equal(r.state.level, 3); assert.equal(r.state.xp, 5);
});

test('each level gives +1 to both main stats automatically (no free points) and a full heal', () => {
  const s = fresh(); s.hp = 3; s.mp = 1;
  const r = applyXp(s, warrior, 1000);
  assert.deepEqual(r.state.alloc, { STR: 1, DEX: 0, INT: 0, WIS: 0, VIT: 1 });
  assert.equal(r.state.unspent, 0);
  assert.equal(r.state.hp, null); assert.equal(r.state.mp, null);
});

test('level cap in this build: xp stops at the cap', () => {
  const s = fresh(); s.level = LEVEL_CAP;
  const r = applyXp(s, warrior, 99999);
  assert.equal(r.levelsGained, 0); assert.equal(r.state.level, 100); assert.equal(r.state.xp, 0);
});
