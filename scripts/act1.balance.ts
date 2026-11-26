/**
 * Прогон Акта I «бот-президентами»: каждый всегда выбирает вариант с одним
 * и тем же номером и не трогает карту. Показывает, где и когда партия
 * заканчивается. Запуск: npm run balance
 */
import { test } from 'vitest';
import { playUntil } from '../src/sim/bot';
import { pickEvent } from '../src/sim/tick';
import { createWorld } from '../src/sim/world';

for (const strategy of [0, 1, 2, 3]) {
  test(`стратегия «всегда вариант ${strategy + 1}»`, () => {
    const results: string[] = [];
    for (const seed of [1, 2, 3, 4, 5]) {
      const w = createWorld(seed, 'mediator');
      pickEvent(w);
      playUntil(w, 400, strategy);
      const demands = Object.keys(w.instances).filter((id) => id.startsWith('demand')).length;
      const crises = Object.keys(w.instances).length - demands;
      const hot = Object.values(w.factions)
        .filter((f) => ['violence', 'terror', 'coup'].includes(f.method))
        .map((f) => f.id);
      results.push(
        `  зерно ${seed}: день ${w.day}, итог ${w.outcome?.id ?? '—'}, казна ${Math.round(w.treasury)}, ` +
          `легитимность ${Math.round(w.legitimacy)}, требований ${demands}, кризисов ${crises}, насилие: ${hot.join(', ') || 'нет'}`,
      );
    }
    console.log(`Вариант ${strategy + 1}:\n${results.join('\n')}`);
  });
}
