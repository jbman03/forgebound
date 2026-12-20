import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deriveStats } from '../rules/stats.js';
import { calcDamage } from '../rules/combat.js';

const monsters = JSON.parse(readFileSync('data/monsters.json', 'utf8'));
const warrior = JSON.parse(readFileSync('data/classes.json', 'utf8')).find((c) => c.id === 'warrior');
const flat = { next: () => 0.5, chance: () => false };
const hitOn = (mon, level) => {
  const m = deriveStats(mon, mon.level), p = deriveStats(warrior, level);
  return calcDamage({ power: m.atk, targetDef: p.def, rng: flat });
};

test('Greenvale monsters hit a level 1 warrior (110 HP) fairly', () => {
  const cap = { field_rat: 6, meadow_slime: 8, thicket_spider: 14, bandit_scout: 16 };
  for (const m of monsters) assert.ok(hitOn(m, 1) <= cap[m.id], `${m.id} hits for ${hitOn(m, 1)}`);
});

test('a level 1 warrior beats a field rat in 3-4 hits', () => {
  const rat = monsters.find((m) => m.id === 'field_rat');
  const p = deriveStats(warrior, 1), r = deriveStats(rat, rat.level);
  const hit = calcDamage({ power: p.atk, targetDef: r.def, rng: flat });
  const hits = Math.ceil(r.maxHp / hit);
  assert.ok(hits >= 3 && hits <= 4, `${hits} hits`);
});
