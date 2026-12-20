import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createBattle, currentActor, performAction, chooseAutoAction, chooseEnemyAction,
  battleResult, calcDamage, BattleOverError,
} from '../rules/combat.js';

const skills = JSON.parse(readFileSync('data/skills.json', 'utf8'));
// rng stub: variance 1.0 (next=0.5), never crits unless told
const stubRng = (next = 0.5) => ({ next: () => next, chance: () => false, int: (a) => a, pick: (a) => a[0], state: () => 1 });

const unit = (id, side, o = {}) => ({
  id, name: id, side, level: 1, hp: o.hp ?? 100, mp: o.mp ?? 20, skills: o.skills ?? [], boss: o.boss ?? false,
  stats: { maxHp: 100, maxMp: 20, atk: 20, matk: 10, def: 10, mdef: 5, speed: 5, crit: 0, ...(o.stats || {}) },
});
const battle = (o = {}) => createBattle({
  player: unit('hero', 'player', o.player), enemies: o.enemies ?? [unit('rat', 'enemy', o.enemy)],
  opener: o.opener ?? null, rng: o.rng ?? stubRng(), skills,
});

test('calcDamage: (power*mult - def*0.5) with variance, timing, opener', () => {
  const r = stubRng();
  assert.equal(calcDamage({ power: 20, mult: 1, targetDef: 10, crit: 0, rng: r, timingMult: 1, openerBonus: 1 }), 15);
  assert.equal(calcDamage({ power: 20, mult: 1, targetDef: 10, crit: 0, rng: r, timingMult: 1, openerBonus: 1.2 }), 18);
  assert.equal(calcDamage({ power: 20, mult: 1, targetDef: 10, crit: 0, rng: r, timingMult: 1.4, openerBonus: 1 }), 21);
});

test('damage is at least 1 against huge defense', () => {
  assert.equal(calcDamage({ power: 5, mult: 1, targetDef: 999, crit: 0, rng: stubRng(), timingMult: 1, openerBonus: 1 }), 1);
});

test('turn order by speed; ties go to the player', () => {
  assert.equal(currentActor(battle()).id, 'hero');
  assert.equal(currentActor(battle({ enemy: { stats: { speed: 9 } } })).id, 'rat');
});

test('player opener acts first with +20% on the opening move', () => {
  const b = battle({ opener: 'player', enemy: { stats: { speed: 9 } } });
  assert.equal(currentActor(b).id, 'hero');
  const { events } = performAction(b, { type: 'attack', targetId: 'rat' });
  assert.equal(events.find((e) => e.kind === 'damage').amount, 18);
});

test('opener bonus only applies once', () => {
  const b = battle({ opener: 'player' });
  performAction(b, { type: 'attack', targetId: 'rat' });
  performAction(b, { type: 'attack', targetId: 'hero' }); // rat
  const { events } = performAction(b, { type: 'attack', targetId: 'rat' });
  assert.equal(events.find((e) => e.kind === 'damage').amount, 15);
});

test('enemy opener: enemy acts first even when slower', () => {
  const b = battle({ opener: 'enemy', player: { stats: { speed: 9 } } });
  assert.equal(currentActor(b).id, 'rat');
});

test('battle stops when the last enemy dies', () => {
  const b = battle({ enemy: { hp: 1 } });
  const { events } = performAction(b, { type: 'attack', targetId: 'rat' });
  assert.equal(battleResult(b), 'won');
  assert.ok(events.some((e) => e.kind === 'defeated' && e.targetId === 'rat'));
  assert.ok(events.some((e) => e.kind === 'battle_end' && e.result === 'won'));
  assert.throws(() => performAction(b, { type: 'attack' }), BattleOverError);
});

test('battle stops at player 0 HP and hp never goes negative', () => {
  const b = battle({ opener: 'enemy', player: { hp: 1 }, enemy: { stats: { atk: 999 } } });
  performAction(b, chooseEnemyAction(b, stubRng()));
  assert.equal(battleResult(b), 'lost');
  assert.equal(b.combatants.find((c) => c.id === 'hero').hp, 0);
  assert.throws(() => performAction(b, { type: 'attack' }), BattleOverError);
});

test('defend halves the next hit taken', () => {
  const b = battle({ enemy: { stats: { speed: 9 } } });
  performAction(b, { type: 'defend' }); // rat defends
  const { events } = performAction(b, { type: 'attack', targetId: 'rat' });
  assert.equal(events.find((e) => e.kind === 'damage').amount, 8); // round(15/2)
});

test('flee chance is 0.5 + 0.05 * speed difference', () => {
  const ok = battle({ rng: stubRng(0.49) });
  performAction(ok, { type: 'flee' });
  assert.equal(battleResult(ok), 'fled');
  const fail = battle({ rng: stubRng(0.51) });
  const { events } = performAction(fail, { type: 'flee' });
  assert.ok(events.some((e) => e.kind === 'flee_fail'));
  assert.equal(battleResult(fail), 'ongoing');
});

test('flee always fails with a boss present', () => {
  const b = battle({ rng: stubRng(0), enemy: { boss: true } });
  const { events } = performAction(b, { type: 'flee' });
  assert.ok(events.some((e) => e.kind === 'flee_fail'));
});

test('skills cost MP and use their multiplier', () => {
  const b = battle({ player: { skills: ['power_strike'] } });
  const { events } = performAction(b, { type: 'skill', skillId: 'power_strike', targetId: 'rat' });
  assert.equal(events.find((e) => e.kind === 'damage').amount, 27); // (32-5)
  assert.equal(b.combatants.find((c) => c.id === 'hero').mp, 14);
});

test('auto never picks a skill it cannot afford', () => {
  assert.deepEqual(chooseAutoAction(battle({ player: { skills: ['power_strike'], mp: 0 } })).type, 'attack');
  const a = chooseAutoAction(battle({ player: { skills: ['power_strike'], mp: 20 } }));
  assert.equal(a.type, 'skill'); assert.equal(a.skillId, 'power_strike');
});

test('auto targets the lowest-HP enemy', () => {
  const b = battle({ enemies: [unit('a', 'enemy', { hp: 50 }), unit('b', 'enemy', { hp: 10 })] });
  assert.equal(chooseAutoAction(b).targetId, 'b');
});

test('createBattle rejects 0 or more than 3 enemies', () => {
  assert.throws(() => battle({ enemies: [] }));
  assert.throws(() => battle({ enemies: [1, 2, 3, 4].map((i) => unit('e' + i, 'enemy')) }));
});

test('a full round: everyone alive acts once, then a new round starts', () => {
  const b = battle({ enemies: [unit('a', 'enemy'), unit('b', 'enemy')] });
  const seen = [];
  for (let i = 0; i < 3; i++) { const a = currentActor(b); seen.push(a.id); performAction(b, { type: 'defend' }); }
  assert.deepEqual(seen.sort(), ['a', 'b', 'hero']);
  assert.equal(b.round, 2);
});
