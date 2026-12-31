// Primary-class leveling. The first levels cost 1000 XP each, then every level asks for 300 more than the last,
// so a level takes about five fights early on and about ten later (tests/pacing.test.js holds it there).
// Each level adds +1 to the class's two main stats and fully heals. Most power comes from gear and classes.
export const LEVEL_CAP = 100;
export const XP_BASE = 1000, XP_STEP = 300, FLAT_UNTIL = 5, LATE = 50, LATE_STEP = 200; // the climb flattens after 50, so it never turns into a slog
export const xpToNext = (level) => XP_BASE + XP_STEP * Math.max(0, Math.min(level, LATE) - FLAT_UNTIL) + LATE_STEP * Math.max(0, level - LATE);

export function applyXp(state, cls, gained) {
  const s = { ...state, alloc: { ...state.alloc }, unspent: 0, skillPoints: state.skillPoints || 0 };
  let levelsGained = 0;
  s.xp += gained;
  while (s.level < LEVEL_CAP && s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level);
    s.level += 1; levelsGained += 1; s.skillPoints += 1;
    for (const m of cls.mainStats) s.alloc[m] += 1;
    s.hp = null; s.mp = null;
  }
  if (s.level >= LEVEL_CAP) s.xp = 0;
  return { state: s, levelsGained };
}
