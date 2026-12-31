import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { createBattle, performAction } from '../rules/combat.js';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import { DIFFICULTIES as D, DIFFICULTY_IDS, scaleEnemy, claimUnique } from '../rules/difficulty.js';
import * as C from '../rules/crafting.js';
import * as S from '../rules/shop.js';
import { winRate, kit, DATA } from '../tools/sim.mjs';

const R = Object.fromEntries(JSON.parse(readFileSync('data/recipes.json', 'utf8')).map((r) => [r.id, r]));
const hero = (difficulty, o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1, difficulty }), level: 15, gold: 99999, ...o });

test('each step up is harder and opens better gear', () => {
  for (let i = 1; i < 4; i++) {
    const a = D[DIFFICULTY_IDS[i - 1]], b = D[DIFFICULTY_IDS[i]];
    assert.ok(b.hp > a.hp && b.atk > a.atk && b.forgeMax > a.forgeMax && b.shopMax >= a.shopMax && b.plusMax >= a.plusMax);
    assert.ok(R[b.unique].grade > R[a.unique].grade);
  }
  assert.deepEqual(scaleEnemy({ maxHp: 100, atk: 10, matk: 10, def: 3 }, D.normal), { maxHp: 100, atk: 10, matk: 10, def: 3 });
});
test('forging never goes past the difficulty limit, and can reach it', () => {
  for (const id of DIFFICULTY_IDS) {
    const mats = { copper_ore: [0, 0, 0, 9], greenwood: [0, 0, 0, 9] }, seen = new Set();
    for (let s = 1; s < 1500; s++) seen.add(C.craft(hero(id, { materials: mats, professions: { gathering: 0, smithing: 1500 } }), R.warrior_w1, { anvil: 30, rng: createRng(s * 7919) }).item.grade);
    assert.equal(Math.max(...seen), D[id].forgeMax, id);
  }
  for (const cap of [2, 3, 4, 5]) for (let avg = 0; avg <= 3; avg++) for (const anvil of [0, 30]) {
    const c = C.gradeChances({ avg, smithing: 15, anvil, cap }); assert.ok(Math.abs(c.reduce((a, b) => a + b) - 1) < 1e-9 && c.every((x) => x >= 0));
  }
});
test('the store sells only what the difficulty allows', () => {
  for (const id of DIFFICULTY_IDS) for (let g = 0; g < 6; g++) assert.equal(S.buyGearProblem(hero(id), R.warrior_w1, g), g <= D[id].shopMax ? null : 'Not sold here', `${id} ${g}`);
});
test('Grask drops each unique once, matched to the difficulty; uniques cannot be sold, salvaged, bought or forged', () => {
  let s = hero('normal');
  for (const id of DIFFICULTY_IDS) {
    s = { ...s, difficulty: id }; assert.equal(claimUnique(s, ['field_rat'], R).item, null);
    const x = claimUnique(s, ['grask'], R); assert.equal(x.item.recipe, D[id].unique); s = x.state;
    assert.equal(claimUnique(s, ['grask'], R).item, null);
    assert.throws(() => S.sell(s, x.item.id, R)); assert.throws(() => C.salvage(s, x.item.id, R));
    assert.ok(C.craftProblem(s, R[x.item.recipe])); assert.ok(S.buyGearProblem(s, R[x.item.recipe], 0));
    C.equip(s, x.item.id, R);
  }
  assert.deepEqual(deserialize(serialize(s)), s);
});
test('old saves become Normal; unknown difficulties are rejected', () => {
  const o = JSON.parse(serialize(hero('hard'))); assert.equal(deserialize(JSON.stringify(o)).difficulty, 'hard');
  assert.throws(() => deserialize(JSON.stringify({ ...o, difficulty: 'godmode' }))); delete o.difficulty; delete o.uniques;
  assert.equal(deserialize(JSON.stringify(o)).difficulty, 'normal');
});

const fighter = (id, side, o = {}) => ({ id, name: id, side, level: 1, stats: { maxHp: 200, maxMp: 0, atk: 40, matk: 0, def: 0, mdef: 0, speed: side === 'player' ? 9 : 1, crit: 0 }, hp: 200, mp: 0, skills: [], ...o });
const calm = () => ({ ...createRng(1), chance: () => false, next: () => 0.5 });
const duel = (effects, h = {}, e = {}) => createBattle({ player: fighter('hero', 'player', { effects, ...h }), enemies: [fighter('e0', 'enemy', e)], rng: calm() });
const hp = (b, i) => b.combatants[i].hp;
test('life steal heals; true sight never misses', () => {
  const b = duel(['life_steal'], { hp: 100 }); performAction(b, { type: 'attack' }); assert.equal(hp(b, 1), 160); assert.equal(hp(b, 0), 106);
  const m = duel(['true_sight']); m.rng.chance = () => true; assert.ok(!performAction(m, { type: 'attack' }).events.some((x) => x.kind === 'miss'));
});
test('thorns hurt attackers and can finish them; second wind saves you exactly once', () => {
  const b = duel(['thorns'], {}, { hp: 5 }); performAction(b, { type: 'defend' }); b.defending = {};
  const r = performAction(b, { type: 'attack' }); assert.equal(hp(b, 1), 0); assert.equal(r.events.at(-1).result, 'won');
  const w = duel(['second_wind'], { hp: 10 }); performAction(w, { type: 'defend' }); w.defending = {};
  performAction(w, { type: 'attack' }); assert.equal(hp(w, 0), 50); w.combatants[0].hp = 10;
  performAction(w, { type: 'defend' }); w.defending = {}; assert.equal(performAction(w, { type: 'attack' }).events.at(-1).result, 'lost');
});
test('balance: Sundered is winnable at the start, and Grask there needs great gear', () => {
  for (const c of DATA.classes) {
    assert.ok(winRate(c.id, 1, ['field_rat', 'field_rat'], 100, {}, 'manual', D.sundered).win >= 0.8, c.id);
    assert.ok(winRate(c.id, 12, ['grask#14'], 100, kit(c.id, 12, 3, 6, 12), 'manual', D.sundered).win >= 0.8, c.id);
  }
  const mid = DATA.classes.map((c) => winRate(c.id, 8, ['grask#9'], 100, kit(c.id, 8, 1, 1), 'manual', D.sundered).win).reduce((a, b) => a + b) / 6;
  assert.ok(mid < 0.75, `${mid}`);
});
