// Rift depths: beating a rift's keeper opens the next depth, about three levels harder. This is where heroes
// level from 15 to 50. Monsters elsewhere stay at their zone level. Pure rules.
export const DEPTH_STEP = 3, MAX_DEPTH = 30;
export const depthLevels = (levels, depth) => levels.map((l) => l + DEPTH_STEP * (depth - 1));

// A monster as it appears at a depth. Growth per level follows what heroes gain from levels and leveled gear.
const GROW = { STR: 1.55, DEX: 0.35, INT: 0.6, WIS: 0.9, VIT: 2.3 };
export function toLevel(def, level) {
  const up = level - def.level; if (up <= 0) return def;
  const base = Object.fromEntries(Object.entries(def.base).map(([k, v]) => [k, Math.round(v + GROW[k] * up * (def.boss ? 1.25 : 1))]));
  return { ...def, level, base, xp: Math.round(def.xp * (1 + 0.03 * up)), gold: def.gold.map((g) => Math.round(g * (1 + 0.08 * up))) };
}
export function atDepth(def, depth) {
  if (depth <= 1) return def;
  const m = toLevel(def, def.level + DEPTH_STEP * (depth - 1));
  return { ...m, drops: def.drops.map((d) => ({ ...d, bonus: Math.min(0.5, (d.bonus || 0) + 0.02 * depth) })) };
}
// Outside rifts, enemies keep pace with you: ordinary ones at 78% of your level, guardians at 115%.
// An area's own level is the minimum, so walking somewhere too early is still dangerous.
export const MOB_SHARE = 0.78, BOSS_SHARE = 1.15;
export const paced = (def, heroLevel) => toLevel(def, Math.round(heroLevel * (def.boss ? BOSS_SHARE : MOB_SHARE)));
// World 1's rift keeps its depth in riftDepth; later rifts each have their own entry in depths.
export const depthOf = (state, rift = '1-R') => (rift === '1-R' ? state.riftDepth : state.depths[rift] || 1);
export function clearDepth(state, rift = '1-R') {
  const now = depthOf(state, rift); if (now !== state.riftAt) return state;
  const next = Math.min(MAX_DEPTH, now + 1);
  return rift === '1-R' ? { ...state, riftDepth: next } : { ...state, depths: { ...state.depths, [rift]: next } };
}
export const recommendedDepth = (state, rift = '1-R', keeper = 10) => Math.min(depthOf(state, rift), Math.max(1, 1 + Math.round((state.level * BOSS_SHARE - keeper) / DEPTH_STEP)));
