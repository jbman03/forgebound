import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import { clearArea } from '../rules/areas.js';
import * as Q from '../rules/quests.js';

const load = (n) => JSON.parse(readFileSync(`data/${n}.json`, 'utf8'));
const all = load('quests'), by = Object.fromEntries(all.map((q) => [q.id, q])), cls = load('classes')[0];
const fresh = (o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), ...o });

test('quest data points at real monsters, materials and stats', () => {
  const mon = new Set(load('monsters').map((m) => m.id)), mat = new Set(load('materials').map((m) => m.id));
  for (const q of all) {
    if (q.goal.type === 'kill') assert.ok(mon.has(q.goal.monster), q.id);
    if (q.goal.type === 'bring') assert.ok(mat.has(q.goal.material), q.id);
    for (const id of Object.keys(q.reward.materials || {})) assert.ok(mat.has(id), q.id);
    assert.ok(q.text && q.after && q.reward.xp > 0);
  }
});
test('the first story reward covers a level 1 weapon for every class, the second covers the hide armor', () => {
  const recipes = load('recipes');
  for (const r of recipes.filter((x) => x.slot === 'weapon' && x.level === 1)) for (const [id, n] of Object.entries(r.needs)) assert.ok((by.m1.reward.materials[id] || 0) >= n, `${r.id} ${id}`);
  const need = {}; for (const r of recipes.filter((x) => ['hide_cap', 'hide_vest', 'hide_boots'].includes(x.id))) for (const [id, n] of Object.entries(r.needs)) need[id] = (need[id] || 0) + n;
  for (const [id, n] of Object.entries(need)) assert.ok((by.m2.reward.materials[id] || 0) + (id === 'rough_hide' ? 2 : 0) >= n, `${id} needs ${n}`);
});
test('the whole story chain can be finished in order', () => {
  let s = fresh();
  for (const id of ['m1', 'm2', 'm3', 'c1', 'c2', 'm4', 'm5', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6']) {
    const q = by[id]; assert.equal(Q.mainQuest(s, all).id, id); assert.throws(() => Q.turnIn(s, q, all, cls), /Not finished/);
    if (q.goal.type === 'kill') s = Q.questKills(s, all, new Array(q.goal.n).fill(q.goal.monster));
    else if (q.goal.type === 'reach') s = Q.questReach(s, all, q.goal.zone);
    else if (q.goal.type === 'clear') s = clearArea(s, q.goal.area);
    else s = { ...s, equipped: { ...s.equipped, ...Object.fromEntries(q.goal.slots.map((x) => [x, 1])) } };
    const gold = s.gold; s = Q.turnIn(s, q, all, cls).state; assert.equal(s.gold, gold + q.reward.gold); assert.ok(Q.isDone(s, id));
    assert.throws(() => Q.turnIn(s, q, all, cls), 'no double reward');
  }
  assert.equal(Q.mainQuest(s, all), null);
});
test('kills count only for accepted quests and the right monster', () => {
  let s = Q.questKills(fresh(), all, ['meadow_slime', 'field_rat']);
  assert.deepEqual(s.quests.active, { m1: 1 });
  s = Q.questKills(Q.acceptQuest(s, by.s1), all, ['meadow_slime']); assert.equal(s.quests.active.s1, 1);
  assert.throws(() => Q.acceptQuest(s, by.s1)); assert.throws(() => Q.acceptQuest(s, by.m2));
});
test('bring quests take the lowest quality first; rewards raise stats and skill points for good', () => {
  let s = Q.acceptQuest(fresh({ materials: { flax: [4, 3, 1, 0] } }), by.s2);
  s = Q.turnIn(s, by.s2, all, cls).state; assert.deepEqual(s.materials.flax, [0, 1, 1, 0]); assert.equal(s.alloc.WIS, 1);
  let c = Q.acceptQuest(fresh(), by.s4); c = Q.questCraft(c, all, { grade: 0 }); assert.equal(Q.questProgress(c, by.s4).ready, false);
  c = Q.turnIn(Q.questCraft(c, all, { grade: 2 }), by.s4, all, cls).state; assert.equal(c.skillPoints, 1);
});
test('quest XP can level you up', () => { const r = Q.turnIn(Q.questKills(fresh({ xp: 900 }), all, Array(4).fill('field_rat')), by.m1, all, cls); assert.equal(r.levelsGained, 1); assert.equal(r.state.level, 2); });
test('saves keep quests; old saves start the story; damaged quests are rejected', () => {
  const s = Q.questKills(fresh(), all, ['field_rat']); assert.deepEqual(deserialize(serialize(s)), s);
  const old = JSON.parse(serialize(s)); delete old.quests; assert.deepEqual(deserialize(JSON.stringify(old)).quests, Q.emptyQuests());
  for (const bad of [null, { active: { m1: -1 }, done: [] }, { active: {}, done: 5 }]) assert.throws(() => deserialize(JSON.stringify({ ...old, quests: bad })), (e) => e.reason === 'corrupt');
});
