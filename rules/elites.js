// Elites: a roaming enemy is sometimes a rare, tougher version that is worth finding.
export const ELITE_CHANCE = 0.07, ELITE_MIN_LEVEL = 3;
export const ELITES = {
  swift: { name: 'Swift', color: 0x7ab8ff, base: { DEX: 1.8, VIT: 1.25 }, xp: 2, gold: 2 },
  brutal: { name: 'Brutal', color: 0xff6a5c, base: { STR: 1.25, VIT: 1.35 }, xp: 2.5, gold: 2 },
  gilded: { name: 'Gilded', color: 0xf2c94c, base: { VIT: 1.6 }, xp: 1.5, gold: 6 },
};
export const rollElite = (def, heroLevel, rng) => (def.boss || heroLevel < ELITE_MIN_LEVEL || !rng.chance(ELITE_CHANCE) ? null : rng.pick(Object.keys(ELITES)));
export function asElite(def, kind) {
  const e = ELITES[kind]; if (!e) return def;
  return { ...def, elite: kind, eliteColor: e.color, name: `${e.name} ${def.name}`, xp: Math.round(def.xp * e.xp), gold: def.gold.map((g) => Math.round(g * e.gold)),
    base: Object.fromEntries(Object.entries(def.base).map(([k, v]) => [k, Math.ceil(v * (e.base[k] || 1))])),
    drops: def.drops.map((d) => ({ ...d, chance: 1, qty: [d.qty[0] + 1, d.qty[1] + 1], bonus: Math.min(0.6, (d.bonus || 0) + 0.3) })) };
}
