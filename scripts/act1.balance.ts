/**
 * Прогон Акта I «бот-президентами»: каждый всегда выбирает вариант с одним
 * и тем же номером и не трогает карту. Показывает, где и когда партия
 * заканчивается. Запуск: npm run balance
 */
import { test } from 'vitest';
import { EVENT_BY_ID } from '../src/data/events';
import { choiceAvailable } from '../src/sim/events';
import { choose, pickEvent, stepDay } from '../src/sim/tick';
import { createWorld } from '../src/sim/world';

for (const strategy of [0, 1, 2, 3]) {
  test(`стратегия «всегда вариант ${strategy + 1}»`, () => {
    const results: string[] = [];
    for (const seed of [1, 2, 3, 4, 5]) {
      const w = createWorld(seed, 'mediator');
      pickEvent(w);
      while (!w.outcome && w.day < 400) {
        if (w.pendingEvent) {
          const e = EVENT_BY_ID[w.pendingEvent]!;
          let i = Math.min(strategy, e.choices.length - 1);
          while (i > 0 && !choiceAvailable(w, e.choices[i]!)) i--;
          choose(w, i);
          continue;
        }
        stepDay(w);
      }
      const hot = Object.values(w.factions)
        .filter((f) => ['violence', 'terror', 'coup'].includes(f.method))
        .map((f) => f.id);
      results.push(
        `  зерно ${seed}: день ${w.day}, итог ${w.outcome?.id ?? '—'}, казна ${Math.round(w.treasury)}, ` +
          `легитимность ${Math.round(w.legitimacy)}, насилие: ${hot.join(', ') || 'нет'}`,
      );
    }
    console.log(`Вариант ${strategy + 1}:\n${results.join('\n')}`);
  });
}
