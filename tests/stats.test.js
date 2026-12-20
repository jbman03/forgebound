import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deriveStats, levelUpStats, emptyAlloc } from '../rules/stats.js';

const classes = JSON.parse(readFileSync('data/classes.json', 'utf8'));
const warrior = classes.find((c) => c.id === 'warrior');

test('six starting classes with spec main stats', () => {
  const main = Object.fromEntries(classes.map((c) => [c.id, c.mainStats.join(',')]));
  assert.deepEqual(main, {
    warrior: 'STR,VIT', ranger: 'DEX,WIS', mage: 'INT,WIS',
    cleric: 'WIS,VIT', rogue: 'DEX,STR', warden: 'VIT,WIS',
  });
  for (const c of classes) {
    const sum = Object.values(c.base).reduce((a, b) => a + b, 0);
    assert.equal(sum, 30, c.id);
    for (const m of c.mainStats) assert.equal(c.base[m], 8, `${c.id} ${m}`);
  }
  assert.equal(classes.filter((c) => c.enabled).length, 6);
});

test('warrior level 1 stats', () => {
  assert.deepEqual(deriveStats(warrior, 1), {
    maxHp: 110, maxMp: 55, atk: 17, matk: 9, def: 12, mdef: 8, speed: 5, crit: 0.07,
  });
});

test('levelUpStats adds 3 points: main stats +1 each, free stat +1', () => {
  const a = levelUpStats(warrior, emptyAlloc(), 'DEX');
  assert.deepEqual(a, { STR: 1, DEX: 1, INT: 0, WIS: 0, VIT: 1 });
});

test('alloc adds onto base stats', () => {
  const s = deriveStats(warrior, 1, { STR: 2, DEX: 0, INT: 0, WIS: 0, VIT: 0 });
  assert.equal(s.atk, 21);
});

test('crit is capped at 0.5', () => {
  const s = deriveStats(warrior, 1, { STR: 0, DEX: 500, INT: 0, WIS: 0, VIT: 0 });
  assert.equal(s.crit, 0.5);
});

test('classes can attack with DEX and cast with WIS instead of STR/INT', () => {
  const ranger = classes.find((c) => c.id === 'ranger'), cleric = classes.find((c) => c.id === 'cleric');
  assert.equal(ranger.attackStat, 'DEX');
  assert.equal(deriveStats(ranger, 1).atk, 8 * 2 + 1);
  assert.equal(cleric.magicStat, 'WIS');
  assert.equal(deriveStats(cleric, 1).matk, 8 * 2 + 1);
  assert.equal(deriveStats(warrior, 1).atk, 17, 'defaults stay STR/INT');
});
