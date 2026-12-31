import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { newGameState } from '../rules/save.js';
import { salvage } from '../rules/crafting.js';
import * as S from '../rules/shop.js';

const load = (n) => JSON.parse(readFileSync(`data/${n}.json`, 'utf8'));
const recipes = load('recipes'), mats = load('materials'), R = Object.fromEntries(recipes.map((r) => [r.id, r])), M = Object.fromEntries(mats.map((m) => [m.id, m]));
const rich = (gold = 1000) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), gold });

test('buying gear and materials costs gold and is refused when broke', () => {
  const { state: s, item } = S.buyGear(rich(), R.warrior_w1, 1, createRng(1));
  assert.equal(s.gold, 910); assert.equal(item.affixes.length, 1); assert.equal(s.items.length, 1);
  const m = S.buyMaterial(s, M.copper_ore, 2); assert.equal(m.materials.copper_ore[2], 1); assert.ok(m.gold < s.gold);
  assert.throws(() => S.buyGear(rich(0), R.warrior_w1, 0, createRng(1)), /gold/); assert.throws(() => S.buyMaterial(rich(0), M.copper_ore, 1), /gold/);
});
test('the ogre trophy, its charm and Rare gear are never sold', () => {
  assert.throws(() => S.buyMaterial(rich(), M.ogre_tusk, 1)); assert.throws(() => S.buyGear(rich(), R.tusk_charm, 0, createRng(1)));
  assert.throws(() => S.buyGear(rich(), R.warrior_w1, 2, createRng(1)));
  assert.ok(!S.shopRecipes(recipes, 'mage').some((r) => r.id === 'tusk_charm' || r.classId === 'warrior'));
});
test('worn gear cannot be sold', () => {
  const { state: s, item } = S.buyGear(rich(), R.warrior_w1, 0, createRng(1));
  assert.throws(() => S.sell({ ...s, equipped: { ...s.equipped, weapon: item.id } }, item.id, R)); assert.equal(S.sell(s, item.id, R).gold, 968);
});
test('no money loops: reselling, salvaging or forging bought goods never profits', () => {
  for (const r of recipes.filter((x) => !x.notSold)) {
    const cheapest = Object.entries(r.needs).reduce((a, [id, n]) => a + n * M[id].price, 0);
    assert.ok(S.sellPrice({ grade: 1 }, r) < cheapest, `${r.id}: materials ${cheapest}`);
    for (const g of [0, 1]) {
      assert.ok(S.sellPrice({ grade: g }, r) < S.gearPrice(r, g));
      const { state, item } = S.buyGear({ ...rich(), quests: { active: {}, done: ['m5'] } }, r, g, createRng(1));
      const back = salvage(state, item.id, R).finds.reduce((a, f) => a + f.qty * (f.quality ? S.materialPrice(M[f.id], f.quality) : 0), 0);
      assert.ok(back < S.gearPrice(r, g), r.id);
    }
  }
});
