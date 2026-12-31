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
  for (const m of monsters.filter((x) => x.id in cap)) assert.ok(hitOn(m, 1) <= cap[m.id], `${m.id} hits for ${hitOn(m, 1)}`);
});

test('a level 1 warrior beats a field rat in 3-4 hits', () => {
  const rat = monsters.find((m) => m.id === 'field_rat');
  const p = deriveStats(warrior, 1), r = deriveStats(rat, rat.level);
  const hit = calcDamage({ power: p.atk, targetDef: r.def, rng: flat });
  const hits = Math.ceil(r.maxHp / hit);
  assert.ok(hits >= 3 && hits <= 4, `${hits} hits`);
});

test('a level takes roughly 6-10 starting-zone fights', () => {
  const xp = Object.fromEntries(monsters.map((m) => [m.id, m.xp]));
  const ratPack = xp.field_rat * 2.5, slimePack = xp.meadow_slime * 1.5;
  const fights = 1000 / ((ratPack + slimePack) / 2);
  assert.ok(fights >= 6 && fights <= 10, `${fights.toFixed(1)} fights`);
});

import { winRate, kit, DATA } from '../tools/sim.mjs';
test('every class: L1 beats 2 rats >=90%, L3 beats a spider >=70%, L6 beats 2 bandits >=60%, no one-shots', () => {
  for (const c of DATA.classes) {
    const a = winRate(c.id, 1, ['field_rat', 'field_rat'], 100);
    const b = winRate(c.id, 3, ['thicket_spider'], 100);
    const d = winRate(c.id, 6, ['bandit_scout', 'bandit_scout'], 100, {}, 'manual');
    assert.ok(a.win >= 0.9, `${c.id} L1 rats ${a.win}`);
    assert.ok(b.win >= 0.7, `${c.id} L3 spider ${b.win}`);
    assert.ok(d.win >= 0.6, `${c.id} L6 bandits ${d.win}`);
    assert.ok(a.avgTurns >= 2, `${c.id} one-shots rats`);
  }
});

test('Grask One-Eye: forging is what beats him', () => {
  for (const c of DATA.classes) {
    const bare = winRate(c.id, 7, ['grask'], 150, {}, 'auto').win, geared = winRate(c.id, 8, ['grask'], 150, kit(c.id, 8, 1, 1), 'manual').win;
    if (!['cleric', 'warden'].includes(c.id)) assert.ok(bare <= 0.35, `${c.id} L7 with no gear wins ${bare}`); // those two can outlast him slowly
    assert.ok(geared >= 0.6, `${c.id} L8 in forged tier 2 gear wins ${geared}`);
  }
});

test('playing by hand beats AUTO in hard fights, for every class', () => {
  const pair = ['bandit_scout', 'bandit_scout'];
  for (const c of DATA.classes) {
    const auto = winRate(c.id, 5, pair, 200).win, manual = winRate(c.id, 5, pair, 200, {}, 'manual').win;
    assert.ok(manual >= auto, `${c.id} auto ${auto} manual ${manual}`);
    if (auto < 0.8) assert.ok(manual >= auto + 0.15, `${c.id} auto ${auto} manual ${manual}`);
  }
});
