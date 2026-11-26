import type { Effect } from './effects';
import type { WorldState } from './types';

export interface Choice {
  text: string;
  /** Кто проиграет от решения — показывается игроку до выбора. */
  hint?: string;
  requires?: (w: WorldState) => boolean;
  /** Почему вариант недоступен (или чем он особенный). */
  requiresLabel?: string;
  /** Стоимость в политическом капитале. */
  capital?: number;
  treasury?: number;
  effects: Effect[];
  /** Что игрок видит после выбора. */
  result: string;
}

export interface GameEvent {
  id: string;
  kind: 'council' | 'meeting' | 'crisis' | 'personal' | 'consequence';
  title: string;
  speaker: string;
  text: string;
  /** Когда событие может сработать. Отложенные события (семена) срабатывают только по семени. */
  when?: (w: WorldState) => boolean;
  choices: Choice[];
}

export function choiceAvailable(w: WorldState, c: Choice): boolean {
  if (c.requires && !c.requires(w)) return false;
  if (c.capital && w.capital < c.capital) return false;
  if (c.treasury && w.treasury < c.treasury) return false;
  return true;
}

/** Шаблон: собирает событие из параметров экземпляра. Сборка должна быть чистой. */
export interface EventTemplate {
  id: string;
  build: (w: WorldState, params: Record<string, string | number>) => GameEvent;
}
