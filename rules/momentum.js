// Momentum: well-timed taps fill a meter; when it is full you can unleash your class's finisher. AUTO never builds it.
export const MOMENTUM_MAX = 6, FINISHER_MULT = 2.6;
const GAIN = { parry: 2, perfect: 2, good: 1, average: 0, auto: 0, miss: -1 };
export const addMomentum = (m, grade) => Math.min(MOMENTUM_MAX, Math.max(0, m + (GAIN[grade] ?? 0)));
