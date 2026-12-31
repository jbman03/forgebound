import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { createBattle, performAction } from '../rules/combat.js';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import * as P from '../rules/potions.js';

const load = (n) => JSON.parse(readFileSync(`data/${n}.json`, 'utf8'));
const all = load('potions'), by = Object.fromEntries(all.map((p) => [p.id, p])), mats = Object.fromEntries(load('materials').map((m) => [m.id, m]));
const fresh = (o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), potions: {}, level: 10, gold: 500, ...o });
const max = { maxHp: 100, maxMp: 50 };

test('potion data: icons and materials exist, and brewing costs less than buying', () => {
  const frames = JSON.parse(readFileSync('assets/manifest.json')).frames;
  for (const p of all) {
    assert.ok(`icon_${p.icon}` in frames, p.icon); assert.ok(p.text && p.price > 0);
    const cost = Object.entries(p.needs).reduce((a, [id, n]) => a + mats[id].price * n, 0); assert.ok(cost <= p.price, `${p.id} ${cost} vs ${p.price}`);
  }
  for (const q of load('quests')) for (const id of Object.keys(q.reward.potions || {})) assert.ok(by[id], id);
});
test('buying costs gold and stops at the carry limit, level and purse', () => {
  let s = fresh(); for (let i = 0; i < P.CARRY; i++) s = P.buyPotion(s, by.hp1);
  assert.equal(s.gold, 500 - 15 * P.CARRY); assert.match(P.buyPotionProblem(s, by.hp1), /carry/);
  assert.match(P.buyPotionProblem(fresh({ level: 1 }), by.hp2), /level 6/); assert.match(P.buyPotionProblem(fresh({ gold: 1 }), by.hp1), /gold/); assert.throws(() => P.buyPotion(s, by.hp1));
});
test('brewing spends materials, trains alchemy, and never goes over the limit', () => {
  const s = fresh({ materials: { flax: [3, 3, 0, 0] } }), r = P.brew(s, by.hp1, createRng(1));
  assert.deepEqual(r.state.materials.flax, [1, 3, 0, 0]); assert.equal(r.state.professions.alchemy, P.BREW_XP); assert.equal(r.state.potions.hp1, r.made);
  for (let i = 1; i < 60; i++) assert.ok(P.brew({ ...s, potions: { hp1: 4 } }, by.hp1, createRng(i * 7919)).state.potions.hp1 <= P.CARRY);
  assert.match(P.brewProblem(fresh(), by.hp1), /materials/);
});
test('drinking outside battle heals, and is refused when it would be wasted', () => {
  const s = fresh({ hp: 30, mp: 50, potions: { hp1: 1, might: 1, mp1: 1 } }), t = P.drink(s, by.hp1, max);
  assert.equal(t.hp, 70); assert.equal(t.potions.hp1, 0); assert.match(P.drinkProblem(s, by.mp1, max), /full/); assert.match(P.drinkProblem(s, by.might, max), /battle/); assert.match(P.drinkProblem({ ...s, hp: null }, by.hp1, max), /full/);
});
test('battle items: heal, mana, cure, statuses, stronger hits and smoke', () => {
  const stats = { maxHp: 1000, maxMp: 100, atk: 100, matk: 0, def: 0, mdef: 0, speed: 9, crit: 0 };
  const make = (o = {}, boss = false) => createBattle({ player: { id: 'hero', name: 'h', side: 'player', level: 1, stats, hp: 300, mp: 10, skills: [], ...o }, enemies: [{ id: 'e0', name: 'e', side: 'enemy', level: 1, boss, stats: { ...stats, speed: 1 }, hp: 1000, mp: 0, skills: [] }], rng: { ...createRng(1), chance: () => false, next: () => 0.5 } });
  const use = (b, id) => performAction(b, { type: 'item', potion: by[id] }).events;
  let b = make(); use(b, 'hp1'); assert.equal(b.combatants[0].hp, 700); assert.equal(b.turnIndex, 1, 'takes the turn');
  b = make(); use(b, 'mp1'); assert.equal(b.combatants[0].mp, 60);
  b = make({ statuses: { slow: { turns: 5, power: 0 }, bleed: { turns: 5, power: 0.01 } } }); use(b, 'cure'); assert.deepEqual(b.combatants[0].statuses, {});
  b = make(); use(b, 'stone'); assert.equal(b.combatants[0].statuses.shield.power, 300);
  b = make({ statuses: { might: { turns: 4, power: 0.3 } } }); performAction(b, { type: 'attack' }); assert.equal(b.combatants[1].hp, 870);
  assert.equal(use(make(), 'smoke').at(-1).result, 'fled'); assert.throws(() => use(make({}, true), 'smoke'));
});
test('old saves get two healing potions; damaged ones are rejected', () => {
  const o = JSON.parse(serialize(fresh())); delete o.potions; delete o.professions.alchemy; const s = deserialize(JSON.stringify(o));
  assert.deepEqual(s.potions, { hp1: 2 }); assert.equal(s.professions.alchemy, 0);
  for (const bad of [null, { hp1: -1 }, { hp1: 99 }]) assert.throws(() => deserialize(JSON.stringify({ ...o, potions: bad })));
});
