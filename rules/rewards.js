// Battle rewards and penalties.
export function xpFromKill(baseXp, monsterLevel, playerLevel) {
  const gap = playerLevel - monsterLevel;
  const mult = gap < 8 ? 1 : Math.max(0.1, 1 - 0.15 * (gap - 7));
  return Math.max(1, Math.round(baseXp * mult));
}

export const defeatPenalty = (gold) => Math.floor(gold * 0.1);
