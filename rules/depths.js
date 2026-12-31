// Rift depths: beating a rift's keeper opens the next depth, about three levels harder. This is where heroes
// level from 15 to 100. Monsters elsewhere stay at their zone level. Pure rules.
export const DEPTH_STEP = 3, MAX_DEPTH = 40;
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
  const level = def.level + DEPTH_STEP * (depth - 1), m = toughen(toLevel(def, level), level); // rifts toughen up like everywhere else
  return { ...m, drops: def.drops.map((d) => ({ ...d, bonus: Math.min(0.5, (d.bonus || 0) + 0.02 * depth) })) };
}
// Outside rifts, enemies keep pace with you: ordinary ones at 78% of your level, guardians at 115%.
// An area's own level is the minimum, so walking somewhere too early is still dangerous.
export const MOB_SHARE = 0.78, BOSS_SHARE = 1.15;
// The sections of an area step up: 75%, 78%, then 80% of your level.
export const SECTION_SHARE = [0.75, 0.78, 0.8];
// Heroes gain skills and better gear as well as levels, so enemies outside rifts toughen up on top of theirs.
const ramp = (level, from, to) => Math.min(1, Math.max(0, (level - from) / (to - from)));
export function toughen(def, heroLevel) {
  const hit = def.boss ? 1 : 1 + HIT_RAMP * ramp(heroLevel, 3, 15), hp = def.boss ? 1 + BOSS_HP * ramp(heroLevel, 3, 10) + BOSS_LATE * ramp(heroLevel, 32, 42) + BOSS_END * ramp(heroLevel, 60, 85) : 1 + HP_RAMP * ramp(heroLevel, 3, 15) + HP_LATE * ramp(heroLevel, 25, 42) + HP_END * ramp(heroLevel, 60, 85);
  if (hit === 1 && hp === 1) return def;
  return { ...def, base: { ...def.base, STR: Math.round(def.base.STR * hit), INT: Math.round(def.base.INT * hit), VIT: Math.round(def.base.VIT * hp) } };
}
export const BOSS_HP = 0.45, HIT_RAMP = 0.3, HP_RAMP = 0.2, HP_LATE = 0.7, BOSS_LATE = 1.2, HP_END = 0.5, BOSS_END = 1.0; // LATE and END answer the extra skill ranks and the last skills
export const paced = (def, heroLevel, share = MOB_SHARE) => toughen(toLevel(def, Math.round(heroLevel * (def.boss ? BOSS_SHARE : share))), heroLevel);
// World 1's rift keeps its depth in riftDepth; later rifts each have their own entry in depths.
export const depthOf = (state, rift = '1-R') => (rift === '1-R' ? state.riftDepth : state.depths[rift] || 1);
export function clearDepth(state, rift = '1-R') {
  const now = depthOf(state, rift); if (now !== state.riftAt) return state;
  const next = Math.min(MAX_DEPTH, now + 1);
  return rift === '1-R' ? { ...state, riftDepth: next } : { ...state, depths: { ...state.depths, [rift]: next } };
}
export const recommendedDepth = (state, rift = '1-R', keeper = 10) => Math.min(depthOf(state, rift), Math.max(1, 1 + Math.round((state.level * BOSS_SHARE - keeper) / DEPTH_STEP)));
