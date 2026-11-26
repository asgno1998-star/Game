import { getEvent } from './catalog';
import { choiceAvailable } from './events';
import { choose, stepDay } from './tick';
import type { WorldState } from './types';

/**
 * Бот-президент для тестов и прогонов баланса: выбирает вариант с номером
 * `preferred`, а если он недоступен — ближайший доступный выше по списку.
 */
export function autoChoose(w: WorldState, preferred: number): number {
  const event = w.pendingEvent ? getEvent(w, w.pendingEvent) : undefined;
  if (!event) throw new Error(`Нет события ${w.pendingEvent}`);
  const order = [...event.choices.keys()].sort(
    (a, b) => Math.abs(a - preferred) - Math.abs(b - preferred) || a - b,
  );
  const index = order.find((i) => choiceAvailable(w, event.choices[i]!));
  if (index === undefined) throw new Error(`В событии ${event.id} нет доступных вариантов`);
  choose(w, index);
  return index;
}

/** Играть до дня `until` или до конца партии. Защищено от зацикливания. */
export function playUntil(w: WorldState, until: number, preferred: number | ((w: WorldState) => number)): void {
  for (let guard = 0; guard < 100_000 && !w.outcome && w.day < until; guard++) {
    if (w.pendingEvent) autoChoose(w, typeof preferred === 'number' ? preferred : preferred(w));
    else stepDay(w);
  }
}
