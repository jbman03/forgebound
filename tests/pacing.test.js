// Holds the leveling pace and squad rules in place, so content changes can't quietly make leveling trivial again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../rules/rng.js';
import { AREAS, SECRETS } from '../rules/areas.js';
import { squadIds, parseSquad, asLeader, morale, guardOf, ROLES, RALLY, SHAKEN, COVER } from '../rules/squads.js';
import { paced } from '../rules/depths.js';
import { xpFromKill, teamShare } from '../rules/rewards.js';
import { xpToNext, applyXp } from '../rules/leveling.js';
import { createBattle, performAction, chooseEnemyAction, startTurn } from '../rules/combat.js';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import { fight, kit, winRate, DATA } from '../tools/sim.mjs';

const M = Object.fromEntries(DATA.monsters.map((m) => [m.id, m])), area = (id) => AREAS.find((a) => a.id === id);
const HERE = [[2, '1-1'], [4, '1-2'], [7, '1-3'], [12, '2-1'], [15, '2-2'], [20, '2-3'], [24, '2-3'], [30, '2-3'], [40, '2-3'], [49, '2-3']];
const pays = (L, id, allies) => { const q = area(id).squads.flat(); return q.reduce((a, s) => a + teamShare(allies) * squadIds(s, allies).reduce((b, m) => { const p = paced(M[m], L); return b + xpFromKill(p.xp, p.level, L); }, 0), 0) / q.length; };

test('a level takes about 4 to 12 ordinary fights everywhere, and bringing an ally is not a shortcut', () => {
  for (const [L, id] of HERE) { const solo = xpToNext(L) / pays(L, id, 0), duo = xpToNext(L) / pays(L, id, 1); assert.ok(solo >= 4 && solo <= 12, `L${L} ${solo}`); if (L >= 12) assert.ok(duo >= 5 && duo <= 13 && Math.abs(duo - solo) < 2, `L${L} team ${duo} solo ${solo}`); }
});
test('ordinary fights cost real HP but are winnable', () => {
  for (const [L, id] of HERE.filter(([l]) => l >= 12)) for (const t of [[], ['tess']]) {
    let n = 0, win = 0, hp = 0; for (const c of DATA.classes) for (let i = 1; i <= 18; i++) { const f = fight(c.id, L, squadIds(area(id).squads.flat()[i % 6], t.length).map((m) => `${m}~${L}`), i * 31, kit(c.id, L, 1, 2, L), 'manual', undefined, t); n++; win += f.result === 'won'; hp += Math.max(0, f.hpLeft); }
    assert.ok(win / n >= 0.85, `L${L} win ${win / n}`); assert.ok(hp / n >= 0.45 && hp / n <= 0.85, `L${L} ${t.length ? 'team' : 'solo'} HP left ${hp / n}`);
  }
});
test('guardians last long enough to use their moves, and every class can win', () => {
  for (const [id, L] of [['grask', 8], ['cinderjaw', 14], ['smolder_queen', 17], ['brask', 20], ['brask', 24]]) for (const t of L > 12 ? [[], ['tess']] : [[]]) {
    const r = DATA.classes.map((c) => winRate(c.id, L, [`${id}~${L}`], 60, kit(c.id, L, 2, 2, L), 'manual', undefined, t)); r.forEach((x, i) => assert.ok(x.win >= 0.5, `${DATA.classes[i].id} ${id} L${L} ${t.length ? 'team' : 'solo'} ${x.win}`)); assert.ok(r.reduce((a, x) => a + x.avgTurns, 0) / 6 >= (t.length ? 5 : 4.5), `${id} too short`);
  }
});
test('nobody loses a level or XP to the new curve', () => {
  const s = { ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), level: 24, xp: 950 }, t = deserialize(serialize(s)); assert.equal(t.level, 24); assert.equal(t.xp, 950);
  assert.equal(applyXp(t, DATA.classes[0], 5749).levelsGained, 0); assert.equal(applyXp(t, DATA.classes[0], 5750).levelsGained, 1);
});

test('squads: real monsters, at most three, and allies bring one more', () => {
  for (const a of [...AREAS, ...SECRETS]) for (const s of a.squads.flat()) { const { core, extra } = parseSquad(s); for (const m of [...core, ...extra]) assert.ok(M[m] && !M[m].boss, m); assert.ok(core.length >= 1 && core.length <= 3); for (const n of [0, 1, 2]) { const ids = squadIds(s, n); assert.equal(ids.length, Math.min(3, core.length + n)); assert.equal(ids[0], core[0], 'the leader stays'); } }
  for (const m of DATA.monsters) if (m.role) assert.ok(ROLES[m.role]); assert.ok(asLeader(M.field_rat).base.VIT > M.field_rat.base.VIT);
});
const st = { maxHp: 1000, maxMp: 50, atk: 100, matk: 60, def: 0, mdef: 20, speed: 5, crit: 0 }, who = (id, side, o = {}) => ({ id, name: id, side, level: 1, hp: 1000, mp: 50, skills: [], ...o, stats: { ...st, ...o.stats } });
const calm = (o = {}) => ({ ...createRng(1), chance: () => false, next: () => 0.5, pick: (a) => a[0], ...o });
const make = (players, enemies, rng = calm()) => createBattle({ players, enemies, rng, skills: DATA.skills });
const hurt = (b, id, action, mult = 1) => { b.order = [id]; b.turnIndex = 0; b.turnStarted = null; return performAction(b, action, mult, { sure: true, noCrit: true }).events; };
test('a standing leader rallies the squad; a fallen one leaves it shaken', () => {
  const b = make([who('hero', 'player')], [who('e0', 'enemy', { leader: true }), who('e1', 'enemy')]), hit = () => hurt(b, 'e1', { type: 'attack', targetId: 'hero' }).find((e) => e.kind === 'damage').amount;
  assert.equal(morale(b, b.combatants[2]), RALLY); assert.equal(morale(b, b.combatants[1]), 1, 'not the leader itself'); assert.equal(morale(b, b.combatants[0]), 1); const up = hit();
  b.combatants[1].hp = 1; assert.ok(hurt(b, 'hero', { type: 'attack', targetId: 'e0' }).some((e) => e.kind === 'shaken')); assert.equal(morale(b, b.combatants[2]), SHAKEN); assert.ok(hit() < up * 0.8);
});
test('a guard softens single blows at the others, but not attacks that hit everyone', () => {
  const b = make([who('hero', 'player', { skills: ['cleave'] })], [who('e0', 'enemy', { role: 'guard' }), who('e1', 'enemy')]), dmg = (ev, id) => ev.find((e) => e.kind === 'damage' && e.targetId === id).amount;
  const one = dmg(hurt(b, 'hero', { type: 'attack', targetId: 'e1' }), 'e1'), direct = dmg(hurt(b, 'hero', { type: 'attack', targetId: 'e0' }), 'e0'); assert.equal(one, Math.round(direct * COVER));
  const all = hurt(b, 'hero', { type: 'skill', skillId: 'cleave' }); assert.equal(dmg(all, 'e0'), dmg(all, 'e1')); b.combatants[1].hp = 0; assert.equal(guardOf(b, b.combatants[2]), null);
});
test('hunters look for the weakest hero; healers mend a hurt friend and otherwise fight', () => {
  const b = make([who('hero', 'player'), who('tess', 'player', { hp: 100 })], [who('e0', 'enemy', { role: 'hunter' }), who('e1', 'enemy', { role: 'healer', skills: ['warm_dust'] })], calm({ chance: (p) => p > 0.5 }));
  b.order = ['e0']; b.turnIndex = 0; assert.equal(chooseEnemyAction(b, b.rng).targetId, 'tess'); b.order = ['e1']; assert.equal(chooseEnemyAction(b, b.rng).type, 'attack');
  b.combatants[2].hp = 200; const act = chooseEnemyAction(b, b.rng); assert.equal(act.skillId, 'warm_dust'); startTurn(b); const h = performAction(b, act).events.find((e) => e.kind === 'heal'); assert.equal(h.targetId, 'e0'); assert.ok(h.amount > 0);
});
test('level 100: guardians stay a real fight and never a wall, alone or with Tess', async () => {
  const { winRate, kit, DATA } = await import('../tools/sim.mjs');
  for (const L of [50, 65, 80, 100]) for (const c of DATA.classes) for (const team of [[], ['tess']]) {
    const r = winRate(c.id, L, [`brask~${L}`], 40, kit(c.id, L, 2, 3, L), 'manual', undefined, team);
    assert.ok(r.win >= 0.65, `${c.id} ${L} ${team}: ${r.win}`); assert.ok(r.avgTurns >= (team.length ? 4 : 1.7), `${c.id} ${L} ${team}: over in ${r.avgTurns}`);
  }
});
test('ranks past 5 add less each, and never lengthen effects', async () => {
  const { rankMult } = await import('../rules/combat.js');
  assert.deepEqual([1, 5, 6, 10].map((r) => +rankMult(r).toFixed(2)), [1, 1.6, 1.68, 2]);
});
