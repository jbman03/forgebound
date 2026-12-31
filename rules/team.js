// The team: allies who fight beside the hero, each with their own class, skills and worn gear. An ally is always
// the hero's level and starts every battle rested. All gear shares one bag. Pure rules: no Phaser, no DOM.
import { deriveStats, emptyAlloc } from './stats.js';
import { runeEffects } from './runes.js';
import { rankCap } from './skills.js';
import { emptyEquip, gearTotals, gearEffects, SLOTS } from './crafting.js';

export const MAX_TEAM = 3; // the hero and two allies
export const emptyTeam = () => ({ out: [], gear: {} });
export const joined = (state, ally) => state.scenesSeen.includes(ally.joins);
export const activeAllies = (state, allies) => allies.filter((a) => joined(state, a) && !state.team.out.includes(a.id)).slice(0, MAX_TEAM - 1);
export const teamSize = (state, allies) => 1 + activeAllies(state, allies).length;
export const bench = (state, id) => ({ ...state, team: { ...state.team, out: state.team.out.includes(id) ? state.team.out.filter((x) => x !== id) : [...state.team.out, id] } });

// The same state seen as an ally, so every gear rule works on what they wear. withView puts it back.
export function viewAs(state, ally) {
  if (!ally) return state;
  const { [ally.id]: equipped = emptyEquip(), ...gear } = state.team.gear;
  return { ...state, classId: ally.classId, equipped, team: { ...state.team, gear: { ...gear, hero: state.equipped } } };
}
export function withView(state, ally, view) {
  if (!ally) return view;
  const { hero, ...gear } = view.team.gear;
  return { ...view, classId: state.classId, equipped: hero, team: { ...view.team, gear: { ...gear, [ally.id]: view.equipped } } };
}

export function allyStats(state, ally, recipesById) {
  const alloc = emptyAlloc(); for (const m of ally.mainStats) alloc[m] += state.level - 1;
  return deriveStats(ally, state.level, alloc, gearTotals(viewAs(state, ally), recipesById));
}
export const allySkills = (ally, level, skillsById) => ally.skills.map((id) => skillsById[id]).filter((s) => s && s.unlock <= level);
export const allyRank = (level) => (level < 60 ? Math.min(5, 1 + Math.floor(level / 10)) : rankCap(level));
export function allyFighter(state, ally, recipesById, skillsById) {
  const stats = allyStats(state, ally, recipesById), skills = allySkills(ally, state.level, skillsById).map((s) => s.id), rank = allyRank(state.level);
  return { id: ally.id, name: ally.name, side: 'player', level: state.level, stats, hp: stats.maxHp, mp: stats.maxMp, skills,
    ranks: Object.fromEntries(skills.map((s) => [s, rank])), effects: gearEffects(viewAs(state, ally), recipesById), runes: runeEffects(viewAs(state, ally)), finisher: ally.finisher };
}

// New allies arrive wearing something decent. Safe to call at any time.
export function outfit(state, allies, recipesById) {
  let s = state;
  for (const a of allies) {
    if (!joined(s, a) || s.team.gear[a.id]) continue;
    const equipped = emptyEquip(), items = [...s.items]; let id = s.nextItemId;
    for (const recipe of a.kit) {
      const r = recipesById[recipe]; if (!r || r.level > s.level) continue;
      items.push({ id, recipe, grade: 1, plus: 0, affixes: [], ...(s.level > r.level ? { lv: s.level } : {}) }); equipped[r.slot] = id++;
    }
    s = { ...s, items, nextItemId: id, team: { ...s.team, gear: { ...s.team.gear, [a.id]: equipped } } };
  }
  return s;
}

export function teamProblem(o) {
  const t = o.team, obj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  if (!obj(t) || !Array.isArray(t.out) || !t.out.every((x) => typeof x === 'string') || !obj(t.gear)) return 'team';
  const ids = new Set(o.items.map((i) => i.id)), used = new Set(Object.values(o.equipped).filter((x) => x !== null));
  for (const g of Object.values(t.gear)) {
    if (!obj(g) || !SLOTS.every((s) => g[s] === null || ids.has(g[s]))) return 'team gear';
    for (const x of Object.values(g)) if (x !== null) { if (used.has(x)) return 'worn twice'; used.add(x); }
  }
  return null;
}
// A guardian facing a team is tougher, because it is outnumbered.
export const GUARDIAN_HP_PER_ALLY = 1, GUARDIAN_HIT_PER_ALLY = 0.22;
export const scaleGuardian = (stats, size) => (size <= 1 ? stats : { ...stats, maxHp: Math.round(stats.maxHp * (1 + GUARDIAN_HP_PER_ALLY * (size - 1))),
  atk: Math.round(stats.atk * (1 + GUARDIAN_HIT_PER_ALLY * (size - 1))), matk: Math.round(stats.matk * (1 + GUARDIAN_HIT_PER_ALLY * (size - 1))) });
