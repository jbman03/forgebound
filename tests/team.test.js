import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import { createBattle, performAction, battleResult, chooseEnemyAction, chooseAutoAction, currentActor, startTurn } from '../rules/combat.js';
import { joined, activeAllies, teamSize, bench, viewAs, withView, outfit, allyStats, allyFighter, scaleGuardian } from '../rules/team.js';
import { equip, unequip, isEquipped, wornHere, wornByOther, gearTotals, craftProblem, salvage } from '../rules/crafting.js';
import { wearBest, reforgeAll, junk } from '../rules/tidy.js';
import { worldOpen, inReach } from '../rules/worlds.js';
import { mainQuest } from '../rules/quests.js';
import { AREAS, townOf, worldOf, secretSpot, buildArea, areaOf, isUnlocked } from '../rules/areas.js';
import { clearDepth, depthOf, recommendedDepth } from '../rules/depths.js';
import { claimUnique, DIFFICULTIES } from '../rules/difficulty.js';
import { shopRecipes, shopMaterials } from '../rules/shop.js';
import { nextEvolution } from '../rules/evolve.js';
import { shelfItems } from '../rules/shelf.js';
import { winRate, kit, DATA } from '../tools/sim.mjs';

const load = (n) => JSON.parse(readFileSync(`data/${n}.json`, 'utf8'));
const allies = load('allies'), tess = allies[0], recipes = load('recipes'), R = Object.fromEntries(recipes.map((r) => [r.id, r])), SK = Object.fromEntries(load('skills').map((s) => [s.id, s])), quests = load('quests');
const fresh = (o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), ...o });
const DONE1 = ['m1', 'm2', 'm3', 'c1', 'c2', 'm4', 'm5'];
const two = (o = {}) => outfit(fresh({ level: 16, quests: { active: { a1: 0 }, done: DONE1 }, cleared: ['1-1', '1-2', '1-3'], scenesSeen: ['tess_joins'], ...o }), allies, R);
const st = { maxHp: 100, maxMp: 50, atk: 40, matk: 10, def: 0, mdef: 0, speed: 5, crit: 0 };
const who = (id, side, o = {}) => ({ id, name: id, side, level: 1, hp: 100, mp: 50, skills: [], ...o, stats: { ...st, ...o.stats } });
const calm = (o = {}) => ({ ...createRng(1), chance: () => false, next: () => 0.5, ...o });
const fight = (players, enemies, rng = calm()) => createBattle({ players, enemies, rng, skills: Object.values(SK) });

test('Tess joins through the story, dressed and armed, once; saves keep her', () => {
  assert.ok(!joined(fresh(), tess)); assert.equal(outfit(fresh(), allies, R).items.length, 0);
  const s = two(); assert.equal(teamSize(s, allies), 2); assert.equal(s.items.length, tess.kit.length); assert.equal(outfit(s, allies, R), s, 'nothing the second time');
  assert.ok(s.items.every((i) => isEquipped(s, i.id) && wornByOther(s, i.id) && !wornHere(s, i.id))); assert.deepEqual(deserialize(serialize(s)), s);
  const out = bench(s, 'tess'); assert.deepEqual(activeAllies(out, allies), []); assert.equal(teamSize(bench(out, 'tess'), allies), 2);
});
test('her gear is her own: it changes her stats, not yours, and nobody can wear the same item twice', () => {
  const s = two(), sword = { id: 50, recipe: 'iron_helm', grade: 3, plus: 0, affixes: [] }, t = { ...s, items: [...s.items, sword], nextItemId: 51 };
  const hers = withView(t, tess, equip(viewAs(t, tess), 50, R)); assert.equal(hers.equipped.head, null); assert.equal(hers.team.gear.tess.head, 50); assert.equal(hers.classId, 'warrior');
  assert.ok(allyStats(hers, tess, R).def !== allyStats(withView(hers, tess, unequip(viewAs(hers, tess), 'head')), tess, R).def); assert.deepEqual(gearTotals(hers, R), {});
  assert.throws(() => equip(hers, 50, R), /else/); assert.throws(() => salvage(hers, 50, R), /off/); const mine = equip(t, 50, R); assert.throws(() => equip(viewAs(mine, tess), 50, R), /else/);
  assert.ok(!Object.values(wearBest(hers, R).state.equipped).includes(50)); assert.deepEqual(junk(hers, R), t.items.filter((i) => i.recipe === 'iron_helm' && i.id !== 50)); assert.deepEqual(deserialize(serialize(hers)), hers);
  assert.throws(() => deserialize(serialize({ ...hers, equipped: { ...hers.equipped, head: 50 } }))); assert.throws(() => equip(fresh({ level: 20, items: [{ id: 0, recipe: 'tess_w2', grade: 0, plus: 0, affixes: [] }] }), 0, R), /class/);
  const up = reforgeAll({ ...hers, level: 20, gold: 1e5, materials: Object.fromEntries(load('materials').map((m) => [m.id, [99, 0, 0, 0]])) }, R); assert.ok(up.done >= 4, 'reforge all covers the whole team');
});
test('an ally keeps your level and starts rested', () => {
  const a = allyFighter(two({ level: 16 }), tess, R, SK), b = allyFighter(two({ level: 40 }), tess, R, SK);
  assert.equal(a.level, 16); assert.equal(a.hp, a.stats.maxHp); assert.ok(b.stats.maxHp > a.stats.maxHp && b.skills.length === 7 && a.skills.length === 4); assert.ok(b.ranks.hammer_blow > a.ranks.hammer_blow);
});
test('a team battle: everyone gets a turn, and it is lost only when all have fallen', () => {
  const b = fight([who('hero', 'player'), who('tess', 'player')], [who('e0', 'enemy', { stats: { atk: 400 } })]), order = [];
  for (let i = 0; i < 3; i++) { startTurn(b); order.push(currentActor(b).id); performAction(b, { type: 'defend' }); } assert.deepEqual(order.sort(), ['e0', 'hero', 'tess']);
  b.combatants[0].hp = 0; assert.equal(battleResult(b), 'ongoing'); assert.notEqual(currentActor(b).id, 'hero'); b.combatants[1].hp = 0; assert.equal(battleResult(b), 'lost');
});
test('enemies spread their attacks; team skills and healing reach the right people', () => {
  const b = fight([who('hero', 'player', { skills: ['heal'], hp: 90 }), who('tess', 'player', { hp: 20, skills: ['brace_line'], ranks: { brace_line: 1 } })], [who('e0', 'enemy')]), hit = { hero: 0, tess: 0 }, rng = createRng(9);
  b.order = ['e0']; b.turnIndex = 0; for (let i = 0; i < 400; i++) hit[chooseEnemyAction(b, rng).targetId]++; assert.ok(hit.hero > 140 && hit.tess > 140, JSON.stringify(hit));
  b.order = ['hero', 'tess', 'e0']; b.turnIndex = 0; const h = performAction(b, { type: 'skill', skillId: 'heal' }).events.find((e) => e.kind === 'heal'); assert.equal(h.targetId, 'tess');
  const on = performAction(b, { type: 'skill', skillId: 'brace_line' }).events.filter((e) => e.kind === 'status_on').map((e) => e.targetId); assert.deepEqual(on, ['hero', 'tess']);
  b.combatants[0].hp = 10; b.combatants[1].hp = 100; b.order = ['tess']; b.turnIndex = 0; b.turnStarted = null; assert.equal(performAction(b, { type: 'item', potion: { id: 'hp1', hp: 0.4 } }).events.find((e) => e.kind === 'heal').targetId, 'hero');
});
test('auto never crashes for an ally, at any level', () => {
  for (const L of [15, 22, 28, 38, 50]) for (let i = 1; i < 20; i++) { const b = fight([who('hero', 'player'), { ...allyFighter(two({ level: L }), tess, R, SK) }], [who('e0', 'enemy', { hp: 3000, stats: { maxHp: 3000 } })], createRng(i)); for (let k = 0; k < 30 && battleResult(b) === 'ongoing'; k++) { if (!startTurn(b).canAct) continue; performAction(b, currentActor(b).side === 'player' ? chooseAutoAction(b) : chooseEnemyAction(b, b.rng)); } }
});
test('guardians are tougher against a team and unchanged alone', () => { assert.equal(scaleGuardian(st, 1), st); const x = scaleGuardian(st, 2); assert.ok(x.maxHp >= 2 * st.maxHp && x.atk > st.atk); });
test('new unique effects: steadfast, searing, echo', () => {
  const hitFor = (effects, hp) => { const b = fight([who('hero', 'player', { effects, hp, stats: { speed: 1 } })], [who('e0', 'enemy')]); return performAction(b, { type: 'attack', targetId: 'hero' }).events.find((e) => e.kind === 'damage').amount; };
  assert.ok(hitFor(['steadfast'], 30) < hitFor([], 30)); assert.equal(hitFor(['steadfast'], 90), hitFor([], 90));
  const lucky = calm({ chance: (p) => p >= 0.2 }), act = (effects) => performAction(fight([who('hero', 'player', { effects, stats: { speed: 9 } })], [who('e0', 'enemy', { hp: 1000, stats: { maxHp: 1000 } })], lucky), { type: 'attack', targetId: 'e0' }, 1, { sure: true, noCrit: true }).events;
  assert.ok(act(['searing']).some((e) => e.kind === 'status_on' && e.status === 'burn')); assert.equal(act(['echo']).filter((e) => e.kind === 'damage').length, 2); assert.equal(act([]).filter((e) => e.kind === 'damage').length, 1);
});

test('World 2 stays hidden until the World 1 story is done, then opens for old saves too', () => {
  const a = fresh(), b = two(), n = (l) => l.filter((x) => x.world === 2).length;
  assert.ok(!worldOpen(a, 2) && worldOpen(b, 2)); for (const l of [recipes, quests, load('materials')]) { assert.equal(n(inReach(a, l)), 0); assert.ok(n(inReach(b, l)) > 0); }
  assert.equal(n(shopRecipes(recipes, 'warrior', a)) + n(shopMaterials(load('materials'), a)), 0); assert.ok(n(shopRecipes(recipes, 'warrior', b)) > 3); assert.match(craftProblem(a, R.warrior_w3), /known/);
  const it = { id: 0, recipe: 'warrior_w2', grade: 1, plus: 3, affixes: [] }; assert.equal(nextEvolution(a, it, R).kind, 'grade'); assert.equal(nextEvolution(b, it, R).recipe.id, 'warrior_w3');
  const deep = { shelf: { seed: 5, lv: 20, bought: [] } }; assert.ok(shelfItems({ ...a, ...deep }, recipes).every((x) => R[x.item.recipe].tier === 2)); assert.ok(shelfItems({ ...b, ...deep }, recipes).every((x) => R[x.item.recipe].tier === 3));
  const old = JSON.parse(serialize(fresh({ quests: { active: {}, done: DONE1 }, scenesSeen: ['m5'] }))); for (const k of ['team', 'depths']) delete old[k]; delete old.settings.allies;
  const s = deserialize(JSON.stringify(old)); assert.equal(mainQuest(s, quests).id, 'a1'); assert.ok(isUnlocked(s, '2-1')); assert.deepEqual(s.team, { out: [], gear: {} });
});
test('towns and worlds: every area knows its home', () => {
  for (const a of AREAS) { assert.equal(worldOf(a.id), +a.id[0]); assert.equal(townOf(a.id), a.id[0] === '1' ? 'millbrook' : 'thornhollow'); } assert.equal(worldOf('S-5'), 2); assert.equal(worldOf('S-1'), 1); assert.equal(townOf('thornhollow'), 'thornhollow');
});
test('each world has its own bush and its own rift depths', () => {
  const cache = {}, zoneOf = (id) => (cache[id] ??= buildArea(areaOf(id))), s = two(); assert.equal(secretSpot(fresh(), zoneOf, 2), null);
  for (let i = 1; i < 60; i++) { assert.equal(secretSpot({ ...s, secretSeed: i * 7919 }, zoneOf, 1).area[0], '1'); assert.equal(secretSpot({ ...s, secretSeed: i * 7919 }, zoneOf, 2).area, '2-1'); }
  const d = clearDepth({ ...s, riftAt: 1 }, '2-R'); assert.equal(depthOf(d, '2-R'), 2); assert.equal(depthOf(d), 1); assert.equal(recommendedDepth(d, '2-R', 21), 1); assert.deepEqual(deserialize(serialize(d)), d);
});
test('200 random World 2 rifts can be finished', async () => { const { reachable } = await import('../rules/areas.js'); const r = areaOf('2-R'); for (let i = 1; i <= 200; i++) { const z = buildArea(r, i * 7919), o = reachable(z, z.playerStart); assert.ok(o.has(z.endGate.y * z.width + z.endGate.x)); assert.equal(z.nodes.length, 4); } });
test('Brask drops the second unique of each difficulty, once', () => {
  for (const d of Object.values(DIFFICULTIES)) { const s = two({ difficulty: d.id }), x = claimUnique(s, ['brask'], R); assert.equal(x.item.recipe, d.unique2); assert.equal(claimUnique(x.state, ['brask'], R).item, null); assert.equal(claimUnique(x.state, ['grask'], R).item.recipe, d.unique); }
});
test('World 2 guardians: every class can win by hand at the right level, alone or with Tess', () => {
  for (const [id, L] of [['2-1', 13], ['2-2', 16], ['2-3', 20], ['2-R', 21]]) for (const c of DATA.classes) for (const t of [[], ['tess']]) {
    const w = winRate(c.id, L, areaOf(id).guardian, 80, kit(c.id, L, 2, 2, L), 'manual', undefined, t).win; assert.ok(w >= 0.6, `${c.id} ${id} ${t.length ? 'team' : 'solo'} ${w}`);
  }
});
