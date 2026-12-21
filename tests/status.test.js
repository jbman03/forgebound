import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, currentActor, performAction, battleResult, startTurn, BattleOverError } from '../rules/combat.js';

const rng = () => ({ next: () => 0.5, chance: () => false, int: (a) => a, pick: (a) => a[0], state: () => 1 });
const SK = [
  { id: 'venom', kind: 'physical', mult: 1, mp: 0, target: 'enemy', status: { id: 'poison', turns: 3, chance: 1, power: 0.1 } },
  { id: 'bash', kind: 'physical', mult: 1, mp: 0, target: 'enemy', status: { id: 'stun', turns: 1, chance: 1, power: 0 } },
  { id: 'mend', kind: 'heal', mult: 1, mp: 5, target: 'self' },
  { id: 'ward', kind: 'buff', mult: 0, mp: 0, target: 'self', status: { id: 'shield', turns: 3, chance: 1, power: 0.2 } },
  { id: 'chill', kind: 'debuff', mult: 0, mp: 0, target: 'enemy', status: { id: 'slow', turns: 3, chance: 1, power: 0 } },
  { id: 'bolt', kind: 'magic', mult: 1, mp: 0, target: 'enemy' },
  { id: 'sweep', kind: 'physical', mult: 1, mp: 0, target: 'all_enemies' },
];
const unit = (id, side, o = {}) => ({
  id, name: id, side, level: 1, hp: o.hp ?? 100, mp: o.mp ?? 20, skills: o.skills ?? SK.map((s) => s.id), boss: o.boss ?? false,
  stats: { maxHp: 100, maxMp: 20, atk: 20, matk: 30, def: 10, mdef: 40, speed: 5, crit: 0, ...(o.stats || {}) },
});
const mk = (o = {}) => createBattle({ player: unit('hero', 'player', o.player), enemies: o.enemies ?? [unit('rat', 'enemy', o.enemy)],
  opener: null, rng: rng(), skills: SK, ranks: o.ranks });
const hp = (b, id) => b.combatants.find((c) => c.id === id).hp;

test('poison ticks 10% of max HP at the start of the target\'s turn and expires after 3 turns', () => {
  const b = mk({ enemy: { hp: 100 } });
  performAction(b, { type: 'skill', skillId: 'venom', targetId: 'rat' }); // 15 dmg
  assert.equal(hp(b, 'rat'), 85);
  const { events } = performAction(b, { type: 'defend' }); // rat's turn: tick first
  assert.ok(events.some((e) => e.kind === 'status_tick' && e.amount === 10));
  assert.equal(hp(b, 'rat'), 75);
  for (let i = 0; i < 2; i++) { performAction(b, { type: 'defend' }); performAction(b, { type: 'defend' }); }
  assert.equal(hp(b, 'rat'), 55);
  performAction(b, { type: 'defend' }); performAction(b, { type: 'defend' });
  assert.equal(hp(b, 'rat'), 55, 'no 4th tick');
});

test('a poison tick that kills ends the battle and the dead never acts (focus 1)', () => {
  const b = mk({ enemy: { hp: 20 } });
  performAction(b, { type: 'skill', skillId: 'venom', targetId: 'rat' }); // rat 5
  const { events } = performAction(b, { type: 'attack', targetId: 'hero' }); // rat's turn
  assert.equal(battleResult(b), 'won');
  assert.ok(!events.some((e) => e.kind === 'damage' && e.actorId === 'rat'));
  assert.throws(() => performAction(b, { type: 'attack' }), BattleOverError);
});

test('stun skips exactly one turn (focus 2)', () => {
  const b = mk();
  performAction(b, { type: 'skill', skillId: 'bash', targetId: 'rat' });
  const t = startTurn(b);
  assert.equal(t.canAct, false);
  assert.ok(t.events.some((e) => e.kind === 'stunned'));
  assert.equal(currentActor(b).id, 'hero');
  performAction(b, { type: 'defend' });
  assert.equal(currentActor(b).id, 'rat');
  assert.equal(startTurn(b).canAct, true);
});

test('heal never exceeds max HP and still spends MP (focus 3)', () => {
  const b = mk({ player: { hp: 95 } });
  const { events } = performAction(b, { type: 'skill', skillId: 'mend' });
  assert.equal(hp(b, 'hero'), 100);
  assert.equal(events.find((e) => e.kind === 'heal').amount, 5);
  assert.equal(b.combatants[0].mp, 15);
});

test('shield absorbs damage, then breaks', () => {
  const b = mk({ enemy: { stats: { atk: 30 } } }); // rat hits for 25
  performAction(b, { type: 'skill', skillId: 'ward' }); // shield 20
  const { events } = performAction(b, { type: 'attack', targetId: 'hero' });
  assert.ok(events.some((e) => e.kind === 'absorbed' && e.amount === 20));
  assert.equal(hp(b, 'hero'), 95);
  assert.ok(!b.combatants[0].statuses.shield);
});

test('slow cuts speed by 30% and reorders the next round', () => {
  const b = mk({ enemy: { stats: { speed: 6 } } }); // rat faster
  assert.equal(currentActor(b).id, 'rat');
  performAction(b, { type: 'defend' });
  performAction(b, { type: 'skill', skillId: 'chill', targetId: 'rat' });
  assert.equal(currentActor(b).id, 'hero', 'slowed rat (4.2) now acts after hero (5)');
});

test('magic uses matk vs mdef; physical uses atk vs def', () => {
  const b = mk({ enemy: { stats: { mdef: 20 } } });
  const { events } = performAction(b, { type: 'skill', skillId: 'bolt', targetId: 'rat' });
  assert.equal(events.find((e) => e.kind === 'damage').amount, 20); // 30 - 20*0.5
});

test('rank 3 adds +30% power', () => {
  const b = mk({ ranks: { bolt: 3 }, enemy: { stats: { mdef: 0 } } });
  const { events } = performAction(b, { type: 'skill', skillId: 'bolt', targetId: 'rat' });
  assert.equal(events.find((e) => e.kind === 'damage').amount, 39); // 30 * 1.3
});

test('all-enemy skills hit every living enemy', () => {
  const b = mk({ enemies: [unit('a', 'enemy'), unit('b', 'enemy')] });
  const { events } = performAction(b, { type: 'skill', skillId: 'sweep' });
  assert.deepEqual(events.filter((e) => e.kind === 'damage').map((e) => e.targetId).sort(), ['a', 'b']);
});

test('re-applying a status refreshes its duration instead of stacking', () => {
  const b = mk();
  performAction(b, { type: 'skill', skillId: 'venom', targetId: 'rat' });
  performAction(b, { type: 'defend' });
  performAction(b, { type: 'skill', skillId: 'venom', targetId: 'rat' });
  assert.equal(b.combatants[1].statuses.poison.turns, 3);
});

import { chooseAutoAction } from '../rules/combat.js';
test('auto heals under 40% HP when a heal is affordable', () => {
  const b = mk({ player: { hp: 35, mp: 10 } });
  assert.deepEqual(chooseAutoAction(b), { type: 'skill', skillId: 'mend' });
});
test('auto does not heal above 40% HP; picks the best damage skill by expected damage', () => {
  const b = mk({ player: { hp: 60 }, enemy: { stats: { def: 10, mdef: 40 } } });
  const a = chooseAutoAction(b);
  // physical 1x atk 20 vs def 10 -> 15 beats magic 1x matk 30 vs mdef 40 -> 10
  assert.equal(a.type, 'skill'); assert.notEqual(a.skillId, 'mend'); assert.notEqual(a.skillId, 'bolt');
});
test('auto skips a skill the hero has not unlocked (not in its skill list)', () => {
  const b = mk({ player: { skills: ['bolt'] } });
  b.combatants[0].skills = []; // nothing usable
  assert.equal(chooseAutoAction(b).type, 'attack');
});
test('auto raises a shield below 60% HP when none is active, but not when shielded', () => {
  const b = mk({ player: { hp: 55, skills: ['ward', 'bolt'] } });
  assert.deepEqual(chooseAutoAction(b), { type: 'skill', skillId: 'ward' });
  b.combatants[0].statuses.shield = { turns: 2, power: 10 };
  assert.notEqual(chooseAutoAction(b).skillId, 'ward');
});

test('a boss stunned on its turn cannot be stunned again before it acts (fix m2)', () => {
  const b = mk({ enemy: { hp: 500, boss: true } });
  performAction(b, { type: 'skill', skillId: 'bash', targetId: 'rat' });
  assert.equal(startTurn(b).canAct, false, 'first stun skips the boss turn');
  performAction(b, { type: 'skill', skillId: 'bash', targetId: 'rat' });
  assert.equal(b.combatants.find((c) => c.id === 'rat').statuses.stun, undefined, 'immune while skipped');
  performAction(b, { type: 'defend' }); // rat acts now
  performAction(b, { type: 'skill', skillId: 'bash', targetId: 'rat' });
  assert.ok(b.combatants.find((c) => c.id === 'rat').statuses.stun, 'stunnable again after acting');
});

test('an ordinary monster can be stunned on consecutive turns (regression guard)', () => {
  const b = mk({ enemy: { hp: 500, boss: false } });
  performAction(b, { type: 'skill', skillId: 'bash', targetId: 'rat' });
  assert.equal(startTurn(b).canAct, false);
  performAction(b, { type: 'skill', skillId: 'bash', targetId: 'rat' });
  assert.ok(b.combatants.find((c) => c.id === 'rat').statuses.stun);
});
