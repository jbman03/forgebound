// Which bonus stats help which class, for the forge guide and the gear screens. Pure rules.
const BEST = { warrior: ['STR', 'VIT'], ranger: ['DEX', 'VIT', 'crit'], mage: ['INT', 'WIS'], cleric: ['WIS', 'VIT'], rogue: ['STR', 'DEX', 'crit'], warden: ['WIS', 'VIT'], smith: ['STR', 'VIT'] };
export const bestStats = (classId) => BEST[classId] || [];
export const suits = (classId, stat) => stat === 'hp' || bestStats(classId).includes(stat); // HP is good for everyone
