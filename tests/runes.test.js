import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import * as R from '../rules/runes.js';
import { gearTotals, upgrade, salvage } from '../rules/crafting.js';
import { junk, wearBest } from '../rules/tidy.js';
import { evolve } from '../rules/evolve.js';
import { createBattle, performAction, startTurn, chooseAutoAction } from '../rules/combat.js';
import { nextScene, holds } from '../rules/story.js';
import { kit, winRate, DATA } from '../tools/sim.mjs';

const load = (n) => JSON.parse(readFileSync(`data/${n}.json`, 'utf8')), recipes = load('recipes'), BY = Object.fromEntries(recipes.map((r) => [r.id, r])), mats = load('materials');
const rich = (o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), level: 20, gold: 1e6, quests: { active: { a1: 0 }, done: ['m5'] }, materials: Object.fromEntries(mats.map((m) => [m.id, [99, 99, 99, 99]])),
  items: [{ id: 0, recipe: 'warrior_w3', grade: 1, plus: 3, affixes: [], lv: 20 }, { id: 1, recipe: 'ash_mail', grade: 1, plus: 0, affixes: [], lv: 20 }, { id: 2, recipe: 'ash_mail', grade: 1, plus: 0, affixes: [], lv: 20 }], nextItemId: 3, equipped: { weapon: 0, offhand: null, head: null, body: 1, feet: null, charm: null }, ...o });
const smith = (level, o) => rich({ second: { id: 'runesmith', level, xp: 0 }, ...o });

test('every rune costs real materials, does something at every rank, and gets better', () => {
  for (const id of R.RUNE_IDS) { const last = { v: 0 }; for (const rank of [1, 2, 3]) { const c = R.carveCost(id, rank); for (const m of Object.keys(c.needs)) assert.ok(mats.some((x) => x.id === m), m); const v = [...Object.values(R.runeStats(rich(), { id, rank })), ...Object.values(R.runeBattle(rich(), { id, rank }))].reduce((a, b) => a + b, 0); assert.ok(v > last.v, `${id} ${rank}`); last.v = v; } }
  for (const slot of ['weapon', 'offhand', 'head', 'body', 'feet', 'charm']) assert.ok(R.RUNE_IDS.filter((id) => R.RUNES[id].slots.includes(slot)).length >= 4, slot);
});
test('any smith carves one rank I rune per item; the rest needs the Runesmith class', () => {
  const s = rich(), x = R.carve(s, 0, BY, 0, 'might', 1); assert.deepEqual(x.state.items[0].runes, [{ id: 'might', rank: 1 }]); assert.ok(gearTotals(x.state, BY).power > gearTotals(s, BY).power); assert.equal(x.state.gold, s.gold - 150); assert.equal(x.ups, 0);
  assert.match(R.carveProblem(s, 0, BY, 0, 'might', 2), /Runesmith/); assert.match(R.carveProblem(x.state, 0, BY, 1, 'keen', 1), /slot/); assert.match(R.carveProblem(s, 0, BY, 0, 'stone', 1), /fit/); assert.match(R.carveProblem({ ...s, quests: { active: {}, done: [] } }, 0, BY, 0, 'might', 1), /known/); assert.match(R.carveProblem({ ...s, gold: 5 }, 0, BY, 0, 'might', 1), /gold/); assert.match(R.carveProblem({ ...s, materials: {} }, 0, BY, 0, 'might', 1), /materials/);
  assert.equal(R.slotCount(smith(1), BY.warrior_w3), 2); assert.equal(R.slotCount(smith(1), BY.ash_mail), 1); assert.equal(R.slotCount(smith(5), BY.ash_mail), 2);
  const two = R.carve(R.carve(smith(7), 0, BY, 0, 'might', 3).state, 0, BY, 1, 'keen', 3).state; assert.equal(two.items[0].runes.length, 2); assert.match(R.carveProblem(two, 0, BY, 1, 'might', 3), /already/); assert.match(R.carveProblem(two, 0, BY, 0, 'might', 3), /Already/);
  const swap = R.carve(two, 0, BY, 0, 'ember', 2).state; assert.deepEqual(swap.items[0].runes.map((r) => r.id), ['ember', 'keen']); assert.deepEqual(deserialize(serialize(swap)), swap);
});
test('runes survive upgrades and evolving, and carved gear is never swept up as junk', () => {
  let s = R.carve(rich(), 0, BY, 0, 'might', 1).state; s = upgrade(s, 0, BY); s = evolve(s, 0, BY, createRng(3)); assert.deepEqual(s.items[0].runes, [{ id: 'might', rank: 1 }]);
  const c = R.carve(rich(), 2, BY, 0, 'heart', 1).state; assert.equal(junk(rich(), BY).length, 1); assert.equal(junk(c, BY).length, 0); assert.equal(wearBest(c, BY).state.equipped.body, 2, 'the carved twin is better'); assert.ok(salvage(c, 2, BY));
});
test('the Runesmith is earned: 25 forged pieces, then the trial; levels come from work', () => {
  const at = (n) => rich({ path: { ...rich().path, crafts: { weapon: n } } }); assert.ok(!R.trialReady(at(24)) && R.trialReady(at(25))); assert.ok(!R.trialReady({ ...at(25), quests: { active: {}, done: [] } })); assert.ok(holds(at(25), 'forged:25'));
  const s = R.becomeRunesmith(at(25)); assert.ok(R.isRunesmith(s) && !R.trialReady(s)); assert.equal(R.becomeRunesmith(s), s); assert.ok(holds(s, 'second:runesmith')); assert.deepEqual(R.gainSecond(rich(), 500).state, rich()); assert.equal(R.gainSecond(s, 60).state.second.level, 2);
  const top = R.gainSecond(s, 1e6).state; assert.equal(top.second.level, 10); assert.equal(R.secondSkills(top).length, 3); assert.equal(R.topRank(top), 3); assert.ok(R.secondRank(top) <= 5); assert.deepEqual(deserialize(serialize(top)), top);
  const old = JSON.parse(serialize(rich())); delete old.second; assert.equal(deserialize(JSON.stringify(old)).second, null); assert.throws(() => deserialize(serialize({ ...rich(), second: { id: 'x', level: 1, xp: 0 } }))); assert.throws(() => deserialize(serialize({ ...rich(), items: [{ ...rich().items[0], runes: [{ id: 'nope', rank: 1 }] }] })));
});
const st = { maxHp: 1000, maxMp: 90, atk: 100, matk: 40, def: 0, mdef: 0, speed: 5, crit: 0 }, who = (id, side, o = {}) => ({ id, name: id, side, level: 1, hp: 1000, mp: 90, skills: [], ...o, stats: { ...st, ...o.stats } });
const rng = (yes) => ({ ...createRng(1), chance: (p) => (yes ? p > 0 : false), next: () => 0.5 });
test('battle runes: burning, slowing and mending; rune skills use your better stat', () => {
  const b = createBattle({ player: who('hero', 'player', { hp: 500, runes: { burn: 0.2, slow: 0.2, regen: 0.02 }, skills: ['rune_strike', 'ward_rune', 'rune_storm'], stats: { speed: 9 } }), enemies: [who('e0', 'enemy')], rng: rng(true), skills: DATA.skills });
  assert.equal(startTurn(b).events.find((e) => e.status === 'regen').amount, 20); const ev = performAction(b, { type: 'attack', targetId: 'e0' }, 1, { sure: true, noCrit: true }).events; assert.deepEqual(ev.filter((e) => e.kind === 'status_on').map((e) => e.status).sort(), ['burn', 'slow']);
  const dmg = (stats) => { const f = createBattle({ player: who('hero', 'player', { skills: ['rune_strike'], stats: { speed: 9, ...stats } }), enemies: [who('e0', 'enemy')], rng: rng(false), skills: DATA.skills }); return performAction(f, { type: 'skill', skillId: 'rune_strike', targetId: 'e0' }).events.find((e) => e.kind === 'damage').amount; };
  assert.equal(dmg({ atk: 100, matk: 40 }), 160); assert.equal(dmg({ atk: 40, matk: 100 }), 160); const f = createBattle({ player: who('hero', 'player', { skills: ['rune_strike'] }), enemies: [who('e0', 'enemy')], rng: rng(false), skills: DATA.skills }); f.order = ['hero']; f.turnIndex = 0; assert.equal(chooseAutoAction(f).skillId, 'rune_strike');
});
test('the effects of all worn runes add up, within a limit', () => {
  const s = smith(10, { items: [{ id: 0, recipe: 'warrior_w3', grade: 1, plus: 0, affixes: [], runes: [{ id: 'ember', rank: 3 }, { id: 'frost', rank: 3 }] }, { id: 1, recipe: 'ash_mail', grade: 1, plus: 0, affixes: [], runes: [{ id: 'mending', rank: 3 }] }] }), e = R.runeEffects(s); assert.ok(e.burn > 0.25 && e.burn <= 0.5 && e.slow <= 0.5 && e.regen <= 0.05);
});
test('the trial is a fair solo fight for every class', () => {
  for (const L of [16, 20, 24, 30, 45]) for (const c of DATA.classes) { const w = winRate(c.id, L, [`unfinished~${R.trialLevel(L)}`], 60, kit(c.id, L, 1, 2, L), 'manual'); assert.ok(w.win >= 0.45 && (L > 32 || w.avgTurns >= 3), `${c.id} L${L} ${w.win} ${w.avgTurns}`); }
});
