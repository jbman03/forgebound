// Stat derivation. `def` is a ClassDef or MonsterDef (anything with `base`). `gear` is the sum of worn items.
export const STAT_KEYS = ['STR', 'DEX', 'INT', 'WIS', 'VIT'];

export const emptyAlloc = () => ({ STR: 0, DEX: 0, INT: 0, WIS: 0, VIT: 0 });

export function deriveStats(def, level, alloc = emptyAlloc(), gear = {}) {
  const t = {};
  for (const k of STAT_KEYS) t[k] = (def.base[k] || 0) + (alloc[k] || 0) + (gear[k] || 0);
  // Classes that never raise VIT still toughen up a little each level, so they can stand near a guardian.
  const grit = def.mainStats && !def.mainStats.includes('VIT') ? level - 1 : 0;
  return {
    maxHp: 40 + t.VIT * 8 + level * 6 + grit * 4 + (gear.hp || 0),
    maxMp: 20 + t.INT * 5 + t.WIS * 3 + (level - 1) + (gear.mp || 0),
    atk: t[def.attackStat || 'STR'] * 2 + level + (gear.power || 0),
    matk: t[def.magicStat || 'INT'] * 2 + level + (gear.power || 0),
    def: Math.round(t.VIT * 1.5 + grit * 0.6) + (gear.def || 0),
    mdef: Math.round(t.WIS * 1.5) + (gear.mdef || 0),
    speed: t.DEX + (gear.speed || 0),
    crit: Math.min(0.5, Math.round((0.05 + t.DEX * 0.004 + (gear.crit || 0)) * 1000) / 1000),
  };
}

export function levelUpStats(cls, alloc, freeStat) {
  const next = { ...alloc };
  for (const m of cls.mainStats) next[m] += 1;
  next[freeStat] += 1;
  return next;
}
