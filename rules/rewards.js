// Battle rewards and penalties.
export function xpFromKill(baseXp, monsterLevel, playerLevel) {
  const gap = playerLevel - monsterLevel;
  const fair = Math.max(7, Math.ceil(playerLevel * 0.25)); // enemies that keep pace with you always pay in full
  const mult = gap <= fair ? 1 : Math.max(0.1, 1 - 0.15 * (gap - fair));
  return Math.max(1, Math.round(baseXp * mult));
}

// Allies draw extra enemies, so ordinary fights share their XP: bringing someone is safer, not faster.
export const teamShare = (allies, boss = false) => (boss ? 1 : 2 / (2 + allies));

export const defeatPenalty = (gold) => Math.floor(gold * 0.1);
