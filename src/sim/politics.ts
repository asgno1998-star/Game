import { clamp } from './util';
import { AXES, type AxisVector, type FactionCategory, type FactionDef, type FactionState, type WorldState } from './types';

/** Недоверие после войны: с чего фракция начинает, пока игрок ничего не сделал. */
export const BASE_DISTRUST: Record<FactionCategory, number> = {
  state: -5,
  money: -5,
  old_order: -10,
  faith: -5,
  society: -10,
  radical: -30,
  crime: -15,
  foreign: 0,
};

/**
 * Насколько курс игрока близок фракции: -75..50.
 * По каждой оси: совпадение даёт +1, расхождение на 70 пунктов — 0,
 * дальше — до −1.5. Оси взвешены важностью для фракции.
 */
export function ideologicalFit(def: FactionDef, policy: AxisVector): number {
  let sum = 0;
  let weights = 0;
  for (const axis of AXES) {
    const w = def.weights[axis];
    const distance = Math.abs(policy[axis] - def.position[axis]);
    sum += w * Math.max(-1.5, 1 - distance / 70);
    weights += w;
  }
  return weights === 0 ? 0 : (sum / weights) * 50;
}

/** К какому отношению фракция стремится при текущем положении дел. */
export function targetAttitude(def: FactionDef, faction: FactionState, world: WorldState): number {
  const patron = def.patron ? world.foreign[def.patron] * 0.15 : 0;
  const troughs = faction.troughs.length * 8;
  return clamp(
    BASE_DISTRUST[def.category] + ideologicalFit(def, world.policy) + faction.favour + troughs + patron,
    -100,
    100,
  );
}

/** Насколько фракция опасна прямо сейчас: сила × готовность к насилию. */
export function threat(def: FactionDef, faction: FactionState): number {
  const hostility = Math.max(0, -faction.attitude) / 100;
  return (faction.power / 100) * (def.resources.fighters / 100) * hostility * 100;
}
