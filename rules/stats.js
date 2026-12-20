// Stat derivation. `def` is a ClassDef or MonsterDef (anything with `base`).
export const STAT_KEYS = ['STR', 'DEX', 'INT', 'WIS', 'VIT'];

export const emptyAlloc = () => ({ STR: 0, DEX: 0, INT: 0, WIS: 0, VIT: 0 });

export function deriveStats(def, level, alloc = emptyAlloc()) {
  const t = {};
  for (const k of STAT_KEYS) t[k] = (def.base[k] || 0) + (alloc[k] || 0);
  return {
    maxHp: 40 + t.VIT * 8 + level * 6,
    maxMp: 20 + t.INT * 5 + t.WIS * 3,
    atk: t[def.attackStat || 'STR'] * 2 + level,
    matk: t[def.magicStat || 'INT'] * 2 + level,
    def: Math.round(t.VIT * 1.5),
    mdef: Math.round(t.WIS * 1.5),
    speed: t.DEX,
    crit: Math.min(0.5, Math.round((0.05 + t.DEX * 0.004) * 1000) / 1000),
  };
}

export function levelUpStats(cls, alloc, freeStat) {
  const next = { ...alloc };
  for (const m of cls.mainStats) next[m] += 1;
  next[freeStat] += 1;
  return next;
}
