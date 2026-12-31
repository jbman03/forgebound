// Balance simulator / first play-test bot: plays auto-battles for every class.
// Usage: node tools/sim.mjs   (prints a table)   — also imported by tests/balance.test.js
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { deriveStats, emptyAlloc } from '../rules/stats.js';
import { createBattle, currentActor, performAction, chooseAutoAction, chooseEnemyAction, battleResult, startTurn } from '../rules/combat.js';
import { attackMult, blockFraction, attackEdge, blockEdge } from '../rules/timing.js';
import { DIFFICULTIES, scaleEnemy } from '../rules/difficulty.js';
import { asLeader } from '../rules/squads.js';
import { atDepth, toLevel, paced } from '../rules/depths.js';
import { addMomentum, MOMENTUM_MAX, FINISHER_MULT } from '../rules/momentum.js';
import { gearTotals } from '../rules/crafting.js';
import { allyRank, scaleGuardian } from '../rules/team.js';
import { unlockedSkills, rankCap } from '../rules/skills.js';

const load = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
export const DATA = { classes: load('data/classes.json'), monsters: load('data/monsters.json'), skills: load('data/skills.json'), allies: load('data/allies.json'), recipes: load('data/recipes.json') };
const RECIPES = Object.fromEntries(DATA.recipes.map((r) => [r.id, r]));

// Best gear a class can wear at this level, all at one grade and upgrade (no extra bonuses). Skips the boss's own charm.
export function kit(classId, level, grade = 0, plus = 0, lv = 0) {
  const equipped = {}, items = [];
  DATA.recipes.filter((r) => r.level <= level && r.id !== 'tusk_charm' && !r.unique && (!r.classId || r.classId === classId)).sort((a, b) => a.level - b.level)
    .forEach((r, id) => { items.push({ id, recipe: r.id, grade, plus, affixes: [], ...(lv ? { lv } : {}) }); equipped[r.slot] = id; });
  return gearTotals({ items, equipped }, RECIPES);
}
const SK = Object.fromEntries(DATA.skills.map((s) => [s.id, s]));

export function hero(cls, level, gear = {}) {
  const alloc = emptyAlloc();
  for (const m of cls.mainStats) alloc[m] += level - 1;
  const stats = deriveStats(cls, level, alloc, gear);
  const skills = unlockedSkills(cls, level, SK).map((s) => s.id), rank = Math.min(rankCap(level), 1 + Math.floor((level - 1) / skills.length)); // an ordinary player: points spread evenly
  return { id: 'hero', name: cls.name, side: 'player', level, stats, hp: stats.maxHp, mp: stats.maxMp, skills, ranks: Object.fromEntries(skills.map((s) => [s, rank])) };
}

const boxed = (def, i, stats, leads) => ({ id: `e${i}`, name: def.name, side: 'enemy', boss: !!def.boss, role: def.role, leader: leads, level: def.level, stats, hp: stats.maxHp, mp: stats.maxMp, skills: def.skills });
export function enemy(monsterId, i, diff = DIFFICULTIES.normal, leads = false) {
  if (typeof monsterId === 'object') return boxed(monsterId, i, scaleEnemy(deriveStats(monsterId, monsterId.level), diff), !!monsterId.leader); // a ready-made enemy
  const [name, depth = 1] = monsterId.split(/[@#~]/), plain = DATA.monsters.find((m) => m.id === name), def = monsterId.includes('~') ? paced(plain, +depth) : monsterId.includes('#') ? toLevel(plain, +depth) : atDepth(plain, +depth); // 'vorl@5' = depth 5, 'grask#20' = level 20, 'grask~20' = as met by a level 20 hero
  const stats = scaleEnemy(deriveStats(leads ? asLeader(def) : def, def.level), diff);
  return boxed(def, i, stats, leads);
}

const allyKits = {};
export function fight(classId, level, pack, seed, gear, style = 'auto', diff = DIFFICULTIES.normal, allyIds = [], startHp = 1) {
  // 'manual' is an ordinary player: 25% perfect taps, 45% good, 30% off target.
  const tapRng = createRng(seed + 17), tap = () => { if (style === 'auto') return 'auto'; const r = tapRng.next(); return r < 0.25 ? 'perfect' : r < 0.7 ? 'good' : 'miss'; };
  const cls = DATA.classes.find((c) => c.id === classId);
  const rng = createRng(seed);
  const allies = allyIds.map((id) => { const a = DATA.allies.find((x) => x.id === id), h = hero(a, level, allyKits[`${id}${level}`] ??= kit(a.classId, level, 1, 1, level)); return { ...h, id, ranks: Object.fromEntries(h.skills.map((s) => [s, allyRank(level)])) }; });
  const foes = pack.map((id, i) => enemy(id, i, diff, typeof id === 'string' && i === 0 && pack.length > 1 && !DATA.monsters.find((m) => m.id === id.split(/[@#~]/)[0]).boss)).map((e) => { if (!e.boss || !allies.length) return e; const stats = scaleGuardian(e.stats, 1 + allies.length); return { ...e, stats, hp: stats.maxHp }; });
  const b = createBattle({ players: [hero(cls, level, gear), ...allies], enemies: foes, rng, skills: DATA.skills });
  b.combatants[0].hp = Math.max(1, Math.round(b.combatants[0].stats.maxHp * startHp));
  let heroTurns = 0, mo = 0;
  for (let guard = 0; guard < 400 && battleResult(b) === 'ongoing'; guard++) {
    if (!startTurn(b).canAct) continue;
    const a = currentActor(b);
    if (a.side === 'player') {
      heroTurns++;
      if (mo >= MOMENTUM_MAX) { mo = 0; performAction(b, { type: 'finisher', mult: FINISHER_MULT, targetId: b.combatants.find((c) => c.side === 'enemy' && c.hp > 0).id }); continue; }
      const act = chooseAutoAction(b);
      const timed = act.type === 'attack' || SK[act.skillId]?.timed, g = tap(); if (timed) mo = addMomentum(mo, g);
      performAction(b, act, timed ? attackMult(g) : 1, timed ? attackEdge(g) : {});
    } else {
      const act = chooseEnemyAction(b, rng);
      if (act.type === 'windup') { performAction(b, act); continue; }
      let g = tap(); if (g === 'perfect' && tapRng.chance(0.35)) g = 'parry';
      mo = addMomentum(mo, g);
      performAction(b, act, 1 - blockFraction(g), blockEdge(g));
    }
  }
  return { result: battleResult(b), heroTurns, hpLeft: b.combatants[0].hp / b.combatants[0].stats.maxHp };
}

export function winRate(classId, level, pack, n = 200, gear = {}, style = 'auto', diff, allies) {
  let wins = 0, turns = 0;
  for (let s = 1; s <= n; s++) { const r = fight(classId, level, pack, s * 7919, gear, style, diff, allies); if (r.result === 'won') wins++; turns += r.heroTurns; }
  return { win: wins / n, avgTurns: turns / n };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cases = [['L1 vs 2 rats', 1, ['field_rat', 'field_rat']], ['L1 vs 3 rats', 1, ['field_rat', 'field_rat', 'field_rat']],
    ['L2 vs 2 slimes', 2, ['meadow_slime', 'meadow_slime']], ['L3 vs spider', 3, ['thicket_spider']],
    ['L4 vs 2 bandits', 4, ['bandit_scout', 'bandit_scout']], ['L6 vs 2 bandits', 6, ['bandit_scout', 'bandit_scout']]];
  for (const c of DATA.classes) {
    console.log(c.id.padEnd(8), cases.map(([name, lv, pack]) => { const r = winRate(c.id, lv, pack); return `${name}: ${(r.win * 100).toFixed(0)}% ${r.avgTurns.toFixed(1)}t`; }).join(' | '));
  }
}
