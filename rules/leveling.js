// Primary-class leveling, FF8-style: every level costs the same XP.
// Each level adds +1 to the class's two main stats and fully heals. Most power comes from gear and classes.
export const LEVEL_CAP = 15; // cap for this build (final game: 100)
export const XP_PER_LEVEL = 1000;

export const xpToNext = () => XP_PER_LEVEL;

export function applyXp(state, cls, gained) {
  const s = { ...state, alloc: { ...state.alloc }, unspent: 0, skillPoints: state.skillPoints || 0 };
  let levelsGained = 0;
  s.xp += gained;
  while (s.level < LEVEL_CAP && s.xp >= XP_PER_LEVEL) {
    s.xp -= XP_PER_LEVEL;
    s.level += 1; levelsGained += 1; s.skillPoints += 1;
    for (const m of cls.mainStats) s.alloc[m] += 1;
    s.hp = null; s.mp = null;
  }
  if (s.level >= LEVEL_CAP) s.xp = 0;
  return { state: s, levelsGained };
}
