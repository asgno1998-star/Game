export const clamp = (v: number, lo = 0, hi = 100): number => Math.min(hi, Math.max(lo, v));

/** Плавное движение к цели: rate — доля разницы за шаг. */
export const approach = (v: number, target: number, rate: number): number => v + (target - v) * rate;
