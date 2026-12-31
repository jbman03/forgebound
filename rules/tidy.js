// One-tap helpers for the gear bag. Pure rules.
import { SLOTS, itemStats, itemLevel, isEquipped, wornByOther, equip, reforgeProblem, reforge, reforgeCost, salvage } from './crafting.js';
import { runeStats } from './runes.js';

const WORTH = { power: 3, def: 2, mdef: 1.2, hp: 0.3, mp: 0.15, speed: 1.5, crit: 90, block: 70, parry: 1, STR: 2.5, DEX: 2, INT: 2, WIS: 1.5, VIT: 3 };
export const score = (item, recipe) => Object.entries(itemStats(item, recipe)).reduce((a, [k, v]) => a + v * (WORTH[k] || 0), 0) + (recipe.unique ? 12 : 0);
// A carved item is worth its runes too.
const runeScore = (state, item) => (item.runes || []).reduce((a, r) => a + 6 + Object.entries(runeStats(state, r)).reduce((b, [k, v]) => b + v * (WORTH[k] || 0), 0), 0);
export function wearBest(state, byId) {
  let s = state, changed = 0;
  for (const slot of SLOTS) {
    const best = s.items.filter((i) => { const r = byId[i.recipe]; return r?.slot === slot && (!r.classId || r.classId === s.classId) && itemLevel(i, r) <= s.level && !wornByOther(s, i.id); })
      .sort((a, b) => score(b, byId[b.recipe]) + runeScore(s, b) - score(a, byId[a.recipe]) - runeScore(s, a))[0];
    if (best && s.equipped[slot] !== best.id) { s = equip(s, best.id, byId); changed++; }
  }
  return { state: s, changed };
}
export const wornBehind = (state, byId) => state.items.filter((i) => isEquipped(state, i.id) && byId[i.recipe] && itemLevel(i, byId[i.recipe]) < state.level);
export const reforgeAllCost = (state, byId) => wornBehind(state, byId).reduce((a, i) => a + reforgeCost(i, byId[i.recipe], state.level).gold, 0);
export function reforgeAll(state, byId) {
  let s = state, done = 0, left = 0;
  for (const i of wornBehind(state, byId)) { if (reforgeProblem(s, i.id, byId)) left++; else { s = reforge(s, i.id, byId); done++; } }
  return { state: s, done, left };
}
export const junk = (state, byId) => state.items.filter((i) => !isEquipped(state, i.id) && byId[i.recipe] && !byId[i.recipe].unique && i.grade <= 1 && i.plus === 0 && !i.runes?.length);
export const salvageJunk = (state, byId) => junk(state, byId).reduce((s, i) => salvage(s, i.id, byId).state, state);
