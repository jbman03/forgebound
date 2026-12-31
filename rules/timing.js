// Timed-tap judgment for skills (bonus damage) and enemy attacks (block).
export function judgeTap({ tapMs, windowStartMs, windowEndMs, perfectMs = 80, parryMs = 0, setting = 'on', interrupted = false }) {
  if (setting === 'off' || interrupted) return 'average';
  if (tapMs == null || tapMs < windowStartMs || tapMs > windowEndMs) return 'miss';
  const center = (windowStartMs + windowEndMs) / 2;
  if (parryMs > 0 && Math.abs(tapMs - center) <= parryMs) return 'parry';
  return Math.abs(tapMs - center) <= perfectMs ? 'perfect' : 'good';
}

// 'average' = timed taps switched off in the menu. 'auto' = AUTO battle: no tap bonuses, so good manual play always beats it.
const ATTACK = { perfect: 1.4, good: 1.25, average: 1.1, miss: 1, auto: 1 };
const BLOCK = { parry: 1, perfect: 0.4, good: 0.3, average: 0.1, miss: 0, auto: 0 };
// A perfect strike can't miss and crits more often; a perfect block can't be a critical hit.
export const attackEdge = (grade) => ({ perfect: { sure: true, critBonus: 0.15 }, good: { critBonus: 0.05 } }[grade] || {});
export const PARRY_MS = 35; // the white line on the block bar
// A parry takes no damage and strikes back.
export const blockEdge = (grade) => (grade === 'parry' ? { parry: true } : grade === 'perfect' ? { noCrit: true } : {});
export const attackMult = (grade) => ATTACK[grade] ?? 1;
export const blockFraction = (grade) => BLOCK[grade] ?? 0;
