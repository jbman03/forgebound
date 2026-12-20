// Timed-tap judgment for skills (bonus damage) and enemy attacks (block).
export function judgeTap({ tapMs, windowStartMs, windowEndMs, perfectMs = 80, setting = 'on', interrupted = false }) {
  if (setting === 'off' || interrupted) return 'average';
  if (tapMs == null || tapMs < windowStartMs || tapMs > windowEndMs) return 'miss';
  const center = (windowStartMs + windowEndMs) / 2;
  return Math.abs(tapMs - center) <= perfectMs ? 'perfect' : 'good';
}

const ATTACK = { perfect: 1.4, good: 1.25, average: 1.15, miss: 1 };
const BLOCK = { perfect: 0.3, good: 0.3, average: 0.15, miss: 0 };
export const attackMult = (grade) => ATTACK[grade] ?? 1;
export const blockFraction = (grade) => BLOCK[grade] ?? 0;
