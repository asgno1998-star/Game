import type { Effect } from '../sim/effects';
import type { Choice, EventTemplate, GameEvent } from '../sim/events';
import { ideologicalFit } from '../sim/politics';
import {
  AXES,
  AXIS_LABELS,
  METHODS,
  type Axis,
  type FactionDef,
  type FactionLeader,
  type Method,
  type WorldState,
} from '../sim/types';
import { FACTION_BY_ID, FACTIONS } from './factions';

/**
 * Требование фракции. Возникает, когда у фракции кончается терпение и она
 * готова перейти к более грязному методу. Последствия уступки считаются
 * по осям, поэтому шаблон работает для любой из 36 фракций.
 */

export const DEMAND_COOLDOWN = 120;
const CONCESSION_SHIFT = 10;

const THREATS: Record<Method, string> = {
  lobby: '',
  protest: 'Иначе мы выведем людей на улицы.',
  bribe: 'Иначе мы найдём, с кем в вашем правительстве договориться без вас.',
  sabotage: 'Иначе ваши указы останутся на бумаге. Все до одного.',
  violence: 'Иначе мы будем разговаривать по-другому.',
  terror: 'Иначе будет кровь. И не наша.',
  coup: 'Иначе нам придётся решать вопрос о власти без вас.',
};

const OPENINGS: Record<FactionLeader['trait'], string> = {
  pragmatic: 'говорит спокойно, как человек, который пришёл договориться и знает цену.',
  fanatic: 'не садится. Говорит так, будто вы уже предали всё, во что он верит.',
  greedy: 'улыбается, разглядывает кабинет и, кажется, прикидывает, сколько стоит мебель.',
  cautious: 'долго молчит, прежде чем начать, и говорит только то, что потом нельзя будет использовать против него.',
  cruel: 'кладёт на стол фотографию. Без комментариев. Потом начинает говорить.',
};

/** Ось, которая важнее всего фракции. */
export function mainAxis(def: FactionDef): Axis {
  return AXES.reduce((best, a) => (def.weights[a] > def.weights[best] ? a : best), AXES[0]);
}

/** Сдвиг курса, который означает уступку. */
export function concessionShift(w: WorldState, def: FactionDef): { axis: Axis; delta: number } {
  const axis = mainAxis(def);
  const gap = def.position[axis] - w.policy[axis];
  const delta = Math.sign(gap) * Math.min(Math.abs(gap), CONCESSION_SHIFT);
  return { axis, delta: Math.round(delta) };
}

/** Кому уступка навредит сильнее всего. */
export function losersOf(w: WorldState, def: FactionDef, axis: Axis, delta: number): FactionDef[] {
  const after = { ...w.policy, [axis]: w.policy[axis] + delta };
  return FACTIONS.filter((f) => f.id !== def.id && w.factions[f.id]!.revealed)
    .map((f) => ({ f, d: ideologicalFit(f, after) - ideologicalFit(f, w.policy) }))
    .filter((x) => x.d < -1)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map((x) => x.f);
}

function regionsOf(def: FactionDef): string[] {
  return def.regions.length ? def.regions : ['capital'];
}

export const DEMAND_TEMPLATE: EventTemplate = {
  id: 'demand',
  build(w, params): GameEvent {
    const def = FACTION_BY_ID[String(params.faction)]!;
    const f = w.factions[def.id]!;
    const leader = def.leaders[f.leader]!;
    const next = METHODS[Math.min(METHODS.indexOf(f.method) + 1, METHODS.indexOf(def.maxMethod))]!;
    const { axis, delta } = concessionShift(w, def);
    const losers = losersOf(w, def, axis, delta);
    const [neg, pos] = AXIS_LABELS[axis];
    const direction = delta > 0 ? pos : neg;
    const choices: Choice[] = [];

    choices.push({
      text: `Уступить: курс сдвигается в сторону «${direction.toLowerCase()}».`,
      hint: losers.length ? `Недовольны: ${losers.map((l) => l.name).join(', ')}` : 'Курс почти не меняется',
      capital: 5,
      effects: [
        ...(delta ? [{ kind: 'policy', axis, delta } as Effect] : []),
        { kind: 'faction', faction: def.id, favour: 12, patience: 50 },
        { kind: 'cooldown', key: `demand:${def.id}`, days: DEMAND_COOLDOWN },
      ],
      result: `${leader.name} кивает. «Посмотрим, как долго вы продержитесь на этом курсе». Кто-то в коридоре уже звонит своим.`,
    });

    if (leader.trait !== 'fanatic') {
      choices.push({
        text: 'Торговаться: пообещать движение навстречу в ближайшие полгода.',
        hint: 'Обещание выполнится, если отношение фракции поднимется до +10. Иначе — нарушено',
        capital: leader.trait === 'pragmatic' ? 4 : 8,
        effects: [
          { kind: 'faction', faction: def.id, patience: leader.trait === 'cautious' ? 45 : 30, favour: 3 },
          {
            kind: 'promise',
            id: `demand:${def.id}:${w.day}`,
            to: def.id,
            text: `Пойти навстречу: ${def.wants.replace(/\.$/, '').toLowerCase()}`,
            inDays: 180,
            keepIf: { faction: def.id, minAttitude: 10 },
          },
          { kind: 'cooldown', key: `demand:${def.id}`, days: DEMAND_COOLDOWN },
        ],
        result: '«Полгода, господин президент. Мы будем считать дни». Вы тоже будете.',
      });
    }

    if (leader.trait === 'greedy' || def.category === 'money' || def.category === 'crime') {
      const price = Math.round(30 + def.resources.money * 0.6);
      const region = regionsOf(def)[0]!;
      choices.push({
        text: 'Откупиться.',
        treasury: price,
        hint: 'Деньги из казны мимо бюджета. Коррупция растёт',
        effects: [
          { kind: 'faction', faction: def.id, favour: 8, patience: 45 },
          { kind: 'region', region, stat: 'corruption', delta: 4 },
          { kind: 'global', stat: 'conscience', delta: -3 },
          { kind: 'cooldown', key: `demand:${def.id}`, days: DEMAND_COOLDOWN },
        ],
        result: 'Конверт уходит без расписки. Через месяц такой же конверт попросят ещё двое.',
      });
    }

    choices.push({
      text: 'Отказать.',
      hint: leader.trait === 'cruel' || leader.trait === 'fanatic' ? 'Фракция перейдёт к следующему методу почти сразу' : 'Фракция запомнит',
      effects: [
        { kind: 'faction', faction: def.id, favour: -8, patience: leader.trait === 'cruel' || leader.trait === 'fanatic' ? -40 : -10 },
        { kind: 'global', stat: 'legitimacy', delta: 1 },
        { kind: 'cooldown', key: `demand:${def.id}`, days: DEMAND_COOLDOWN },
      ],
      result: `«${THREATS[next] || 'Мы вас услышали.'}» — повторяет ${leader.name} уже у двери.`,
    });

    if (def.category === 'state') {
      choices.push({
        text: 'Отправить руководство в отставку.',
        capital: 15,
        hint: 'Новый лидер, фракция ослаблена и обижена',
        requires: () => def.leaders.length > 1,
        requiresLabel: 'Замены нет',
        effects: [
          { kind: 'leader', faction: def.id },
          { kind: 'faction', faction: def.id, power: -12, favour: -10, patience: 30 },
          { kind: 'cooldown', key: `demand:${def.id}`, days: DEMAND_COOLDOWN },
        ],
        result: 'Указ подписан в полночь. Утром в приёмной новый человек — и старые папки.',
      });
    } else if (def.category === 'foreign') {
      choices.push({
        text: 'Выслать их людей из страны.',
        capital: 10,
        hint: 'Держава-покровитель ответит',
        effects: [
          { kind: 'faction', faction: def.id, power: -20, favour: -20 },
          ...(def.patron ? [{ kind: 'foreign', power: def.patron, delta: -15 } as Effect] : []),
          { kind: 'cooldown', key: `demand:${def.id}`, days: DEMAND_COOLDOWN },
        ],
        result: 'Самолёт улетает с двенадцатью «дипломатами». Через неделю из их столицы приходит нота.',
      });
    } else {
      const soft = def.category === 'society' || def.category === 'faith';
      choices.push({
        text: soft ? 'Аресты. Лидеров — под стражу, организацию — под запрет.' : 'Ответить силой: СГБ и армия против фракции.',
        hint: soft ? 'Тяжёлое решение. Улица и доноры запомнят' : 'Тяжёлое решение. Обида в регионах фракции',
        effects: [
          { kind: 'faction', faction: def.id, power: -20, favour: -20, patience: 20 },
          ...regionsOf(def).map((r) => ({ kind: 'region', region: r, stat: 'grievance', delta: soft ? 5 : 8 }) as Effect),
          { kind: 'faction', faction: 'sgb', power: 4 },
          { kind: 'policy', axis: 'order', delta: 4 },
          { kind: 'global', stat: 'conscience', delta: soft ? -12 : -8 },
          ...(soft ? [{ kind: 'foreign', power: 'olsburg', delta: -6 } as Effect] : []),
          { kind: 'cooldown', key: `demand:${def.id}`, days: DEMAND_COOLDOWN },
        ],
        result: soft
          ? 'Ночью забирают сорок человек. Утром у здания суда стоят их матери.'
          : 'Операция идёт неделю. В сводках — «нейтрализованы». В сёлах — похороны.',
      });
    }

    return {
      id: `demand:${def.id}`,
      kind: 'meeting',
      title: `Требование: ${def.name}`,
      speaker: `${leader.name}, ${def.name}`,
      text:
        `${capitalize(leader.name)} ${OPENINGS[leader.trait]}\n\n` +
        `«Мы хотим немногого. ${def.wants} ${THREATS[next]}»\n\n` +
        `Для них главное — «${(def.position[axis] >= 0 ? AXIS_LABELS[axis][1] : AXIS_LABELS[axis][0]).toLowerCase()}», ` +
        `и ваш курс от этого далеко.`,
      choices,
    };
  },
};

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Фракция, которая готова прийти с требованием прямо сейчас, или null. */
export function nextDemand(w: WorldState): string | null {
  let best: { id: string; patience: number } | null = null;
  for (const def of FACTIONS) {
    const f = w.factions[def.id]!;
    if (!f.revealed || f.attitude > -15 || f.patience > 25) continue;
    if (METHODS.indexOf(f.method) >= METHODS.indexOf(def.maxMethod)) continue;
    if ((w.cooldowns[`demand:${def.id}`] ?? -1) > w.day) continue;
    if (!best || f.patience < best.patience) best = { id: def.id, patience: f.patience };
  }
  return best?.id ?? null;
}
