// Primary-class leveling. Each level: +1 to both main stats (automatic), 1 free point, full heal.
import { STAT_KEYS } from './stats.js';

export const LEVEL_CAP = 15; // cap for this build (final game: 100)

export const xpToNext = (level) => Math.round(40 * level ** 1.5);

export function applyXp(state, cls, gained) {
  const s = { ...state, alloc: { ...state.alloc }, unspent: state.unspent || 0 };
  let levelsGained = 0;
  s.xp += gained;
  while (s.level < LEVEL_CAP && s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level);
    s.level += 1; levelsGained += 1;
    for (const m of cls.mainStats) s.alloc[m] += 1;
    s.unspent += 1;
    s.hp = null; s.mp = null;
  }
  if (s.level >= LEVEL_CAP) s.xp = 0;
  return { state: s, levelsGained };
}

export function spendPoint(state, stat) {
  if (!STAT_KEYS.includes(stat)) throw new Error(`unknown stat ${stat}`);
  if (!(state.unspent > 0)) throw new Error('no points to spend');
  return { ...state, unspent: state.unspent - 1, alloc: { ...state.alloc, [stat]: state.alloc[stat] + 1 } };
}
