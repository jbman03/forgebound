import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import { evolve, evolveProblem, nextEvolution, itemName, gradePlus } from '../rules/evolve.js';
import { shelfItems, buyShelf, payRestock, restockCost, restock, SHELF_ODDS } from '../rules/shelf.js';
import { itemStats, upgrade, GRADES } from '../rules/crafting.js';
import { DIFFICULTIES } from '../rules/difficulty.js';

const recipes = JSON.parse(readFileSync('data/recipes.json', 'utf8')), R = Object.fromEntries(recipes.map((r) => [r.id, r]));
const mats = Object.fromEntries(JSON.parse(readFileSync('data/materials.json', 'utf8')).map((m) => [m.id, [200, 0, 0, 0]]));
const rich = (o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), level: 20, gold: 1e6, materials: mats, difficulty: 'sundered', ...o });

test('one Copper Sword can become the Worldsplitter, getting stronger at every step', () => {
  let s = rich({ items: [{ id: 0, recipe: 'warrior_w1', grade: 0, plus: 0, affixes: [] }], nextItemId: 1 }), names = [], last = 0;
  const rng = createRng(4), power = () => itemStats(s.items[0], R[s.items[0].recipe]).power;
  for (let guard = 0; guard < 40 && nextEvolution(s, s.items[0], R); guard++) {
    const need = nextEvolution(s, s.items[0], R).plus;
    if (s.items[0].plus < need) { assert.match(evolveProblem(s, s.items[0], R), /Upgrade/); s = upgrade(s, 0, R); continue; }
    last = power(); const plus = s.items[0].plus; s = evolve(s, 0, R, rng); names.push(itemName(s.items[0], R[s.items[0].recipe]));
    assert.ok(power() > last, names.at(-1)); assert.equal(s.items[0].plus, plus, 'keeps upgrades');
  }
  assert.deepEqual(names, ['Iron Longsword', 'Iron Longsword', 'Iron Longsword', 'Dawnsteel Longsword', 'Oathkeeper', 'Worldsplitter']);
  assert.equal(s.items[0].affixes.length, 5); assert.equal(new Set(s.items[0].affixes.map((a) => a.stat)).size, 5); assert.deepEqual(deserialize(serialize(s)), s);
});
test('every step is reachable within the upgrades its difficulty allows', () => {
  for (const d of Object.values(DIFFICULTIES)) for (let g = 0; g < d.forgeMax; g++) assert.ok(gradePlus(g) <= d.plusMax, `${d.id} ${GRADES[g]}`);
  for (const r of recipes.filter((x) => x.into)) { const t = R[r.into]; assert.equal(t.slot, r.slot); assert.equal(t.classId, r.classId); assert.ok(t.tier > r.tier); }
});
test('evolving is blocked by difficulty, gold and materials', () => {
  const it = { id: 0, recipe: 'warrior_w2', grade: 3, plus: 5, affixes: [] };
  assert.match(evolveProblem(rich({ difficulty: 'normal' }), it, R), /harder/); assert.match(evolveProblem(rich({ gold: 0 }), it, R), /gold/); assert.match(evolveProblem(rich({ materials: {} }), it, R), /materials/); assert.equal(evolveProblem(rich(), it, R), null);
});
test('the shelf: three different usable items at your level, same until restocked, odds as promised', () => {
  assert.ok(Math.abs(SHELF_ODDS.reduce((a, b) => a + b) - 1) < 1e-9);
  const seen = [0, 0, 0, 0, 0, 0];
  for (let i = 1; i <= 3000; i++) {
    const s = rich({ shelf: { seed: i * 7919, lv: 20, bought: [] } }), x = shelfItems(s, recipes); assert.equal(new Set(x.map((y) => y.item.recipe)).size, 3);
    for (const y of x) { seen[y.item.grade]++; assert.equal(y.item.lv, 20); assert.ok(!R[y.item.recipe].classId || R[y.item.recipe].classId === 'warrior'); assert.equal(y.item.affixes.length, y.item.grade); }
    if (i < 50) { assert.deepEqual(shelfItems(s, recipes), x); assert.ok(shelfItems({ ...s, difficulty: 'easy' }, recipes).every((y) => y.item.grade <= 2)); }
  }
  assert.ok(seen[5] > 40 && seen[5] < 150, `mythic ${seen[5]} of 9000`); assert.ok(seen[4] > 330 && seen[4] < 570);
});
test('buying from the shelf sells that spot once; restocking costs gold or is free after a guardian', () => {
  const s = rich({ gold: 1e5 }), { state: t, item } = buyShelf(s, recipes, 1); assert.ok(t.gold < s.gold); assert.equal(t.items[0].id, item.id); assert.throws(() => buyShelf(t, recipes, 1), /sold/);
  const u = payRestock(t, createRng(2)); assert.equal(u.gold, t.gold - restockCost(t)); assert.deepEqual(u.shelf.bought, []); assert.equal(restock(t, createRng(2)).gold, t.gold); assert.deepEqual(deserialize(serialize(t)), t);
  assert.throws(() => buyShelf(rich({ gold: 0 }), recipes, 0), /gold/); const o = JSON.parse(serialize(s)); delete o.shelf; assert.equal(deserialize(JSON.stringify(o)).shelf.lv, 20);
});
