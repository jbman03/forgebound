import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import { atDepth, clearDepth, depthLevels, recommendedDepth, MAX_DEPTH } from '../rules/depths.js';
import { openChest } from '../rules/areas.js';
import { equip, itemStats, itemLevel, upgrade } from '../rules/crafting.js';
import { winRate, kit, DATA } from '../tools/sim.mjs';

const recipes = DATA.recipes, R = Object.fromEntries(recipes.map((r) => [r.id, r])), vorl = DATA.monsters.find((m) => m.id === 'vorl');
const fresh = (o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), ...o });

test('depth 1 is the normal rift; each depth is stronger and pays more', () => {
  assert.equal(atDepth(vorl, 1), vorl); let last = vorl;
  for (let d = 2; d <= MAX_DEPTH; d++) { const m = atDepth(vorl, d); assert.ok(m.level === last.level + 3 && m.base.STR > last.base.STR && m.base.VIT > last.base.VIT && m.xp > last.xp && m.gold[0] > last.gold[0]); last = m; }
  assert.deepEqual(depthLevels([7, 10], 3), [13, 16]);
});
test('only beating your deepest rift opens the next one', () => {
  let s = clearDepth(fresh()); assert.equal(s.riftDepth, 2); s = clearDepth({ ...s, riftAt: 1 }); assert.equal(s.riftDepth, 2);
  assert.equal(clearDepth({ ...s, riftDepth: MAX_DEPTH, riftAt: MAX_DEPTH }).riftDepth, MAX_DEPTH);
  assert.equal(recommendedDepth(fresh({ level: 50, riftDepth: 4 })), 4); assert.equal(recommendedDepth(fresh({ level: 5, riftDepth: 4 })), 1);
});
test('leveled gear is stronger, needs its level, upgrades, and survives saving', () => {
  const base = { id: 0, recipe: 'warrior_w2', grade: 2, plus: 0, affixes: [] }, deep = { ...base, lv: 25 };
  assert.ok(itemStats(deep, R.warrior_w2).power > itemStats(base, R.warrior_w2).power * 2); assert.equal(itemLevel(deep, R.warrior_w2), 25);
  const s = fresh({ level: 20, gold: 9999, items: [deep], nextItemId: 1, materials: { scrap_iron: [9, 0, 0, 0] } });
  assert.throws(() => equip(s, 0, R), /level 25/); assert.equal(equip({ ...s, level: 25 }, 0, R).equipped.weapon, 0);
  assert.ok(itemStats(upgrade(s, 0, R).items[0], R.warrior_w2).power > itemStats(deep, R.warrior_w2).power);
  assert.deepEqual(deserialize(serialize(s)), s); assert.throws(() => deserialize(serialize({ ...s, items: [{ ...deep, lv: 'x' }] })));
  const { item } = openChest(fresh({ level: 30 }), recipes, 3, createRng(3), { lv: 30 }); assert.equal(item.lv, 30);
});
test('saves from before depths: a cleared rift counts as depth 1 done', () => {
  const o = JSON.parse(serialize(fresh({ cleared: ['1-1', '1-R'] }))); delete o.riftDepth; delete o.riftAt; assert.equal(deserialize(JSON.stringify(o)).riftDepth, 2);
  o.cleared = []; assert.equal(deserialize(JSON.stringify(o)).riftDepth, 1);
});
test('every class can climb to level 50 with gear from the depth before', () => {
  for (const c of DATA.classes) for (const d of [2, 5, 9, 14]) {
    const lv = Math.min(50, 10 + 3 * (d - 1)), win = winRate(c.id, lv, [`vorl@${d}`], 60, kit(c.id, lv, 2, 2, Math.max(5, lv - 3)), 'manual').win;
    assert.ok(win >= 0.45, `${c.id} depth ${d}: ${win}`);
  }
});
