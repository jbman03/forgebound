// Rift depths: beating a rift's keeper opens the next depth, about three levels harder. This is where heroes
// level from 15 to 50. Monsters elsewhere stay at their zone level. Pure rules.
export const DEPTH_STEP = 3, MAX_DEPTH = 30;
export const depthLevels = (levels, depth) => levels.map((l) => l + DEPTH_STEP * (depth - 1));

// A monster as it appears at a depth. Growth per level follows what heroes gain from levels and leveled gear.
const GROW = { STR: 1.55, DEX: 0.35, INT: 0.6, WIS: 0.9, VIT: 2.3 };
export function atDepth(def, depth) {
  const up = DEPTH_STEP * (depth - 1); if (!up) return def;
  const base = Object.fromEntries(Object.entries(def.base).map(([k, v]) => [k, Math.round(v + GROW[k] * up * (def.boss ? 1.25 : 1))]));
  return { ...def, level: def.level + up, base, xp: Math.round(def.xp * (1 + 0.03 * up)), gold: def.gold.map((g) => Math.round(g * (1 + 0.08 * up))),
    drops: def.drops.map((d) => ({ ...d, bonus: Math.min(0.5, (d.bonus || 0) + 0.02 * depth) })) };
}
export const clearDepth = (state) => (state.riftDepth === state.riftAt ? { ...state, riftDepth: Math.min(MAX_DEPTH, state.riftDepth + 1) } : state);
export const recommendedDepth = (state) => Math.min(state.riftDepth, Math.max(1, 1 + Math.floor((state.level - 10) / DEPTH_STEP)));
