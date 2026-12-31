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
test('every class can climb to level 100 with gear from the depth before', () => {
  for (const c of DATA.classes) for (const d of [2, 5, 9, 14, 20, 26, 31]) {
    const lv = Math.min(100, 10 + 3 * (d - 1)), win = winRate(c.id, lv, [`vorl@${d}`], 60, kit(c.id, lv, 2, 2, Math.max(5, lv - 3)), 'manual').win;
    assert.ok(win >= 0.45, `${c.id} depth ${d}: ${win}`);
  }
});

test('enemies keep pace: 75-80% of your level, guardians 110-120%, never below the area level', async () => {
  const { paced } = await import('../rules/depths.js');
  const rat = DATA.monsters.find((m) => m.id === 'field_rat'), grask = DATA.monsters.find((m) => m.id === 'grask');
  for (let L = 15; L <= 100; L++) {
    const a = paced(rat, L).level / L, b = paced(grask, L).level / L; assert.ok(a >= 0.74 && a <= 0.82, `${L} ${a}`); assert.ok(b >= 1.1 && b <= 1.21, `${L} ${b}`);
  }
  assert.equal(paced(grask, 3).level, 8, 'too early is still dangerous'); assert.equal(paced(rat, 1), rat);
});
test('reforging brings any item to your level, uniques too, and costs gold and materials', async () => {
  const { reforge, reforgeProblem, itemStats: st } = await import('../rules/crafting.js');
  const item = { id: 0, recipe: 'first_hammer', grade: 5, plus: 3, affixes: [] }, s = fresh({ level: 30, gold: 999, items: [item], nextItemId: 1, materials: { scrap_iron: [9, 0, 0, 0] } }), t = reforge(s, 0, R);
  assert.equal(t.items[0].lv, 30); assert.equal(t.items[0].plus, 3); assert.ok(t.gold < s.gold && t.materials.scrap_iron[0] < 9);
  assert.ok(st(t.items[0], R.first_hammer).power > st(item, R.first_hammer).power * 2); assert.match(reforgeProblem(t, 0, R), /Already/); assert.match(reforgeProblem({ ...s, gold: 0 }, 0, R), /gold/);
});
test('at these levels every class can win from 6 to 50 with gear at its level', () => {
  for (const L of [6, 10, 15, 20, 30, 40, 50, 65, 80, 100]) for (const c of DATA.classes) {
    const g = kit(c.id, L, 2, 2, L), mob = Math.max(5, Math.round(L * 0.78)), boss = Math.max(8, Math.round(L * 1.15));
    const a = winRate(c.id, L, [`bandit_scout#${mob}`, `bandit_scout#${mob}`], 40, g, 'manual').win, b = winRate(c.id, L, [`grask#${boss}`], 40, g, 'manual').win;
    assert.ok(a >= 0.85, `${c.id} L${L} pair ${a}`); assert.ok(b >= 0.6, `${c.id} L${L} boss ${b}`);
  }
});
