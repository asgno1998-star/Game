import { APPOINT_COST, DISMISS_COST, MINISTERS, POSTS, ministerPatron } from '../data/cabinet';
import { CRISES } from '../data/crises';
import { nextDemand } from '../data/demands';
import { EVENTS } from '../data/events';
import { FACTIONS } from '../data/factions';
import { PROJECT_BY_ID } from '../data/projects';
import { DAYS_PER_MONTH, MANDATE_DAYS } from './calendar';
import { competence, minister, reportBias } from './cabinet';
import { getEvent, spawn } from './catalog';
import { applyEffects, log } from './effects';
import { choiceAvailable } from './events';
import { targetAttitude, threat } from './politics';
import { nextRandom } from './rng';
import { METHODS, METHOD_LABELS, type Method, type Region, type Speed, type WorldState } from './types';
import { approach, clamp } from './util';

/** Сколько реальных миллисекунд длится игровой день на каждой скорости. */
export const MS_PER_DAY: Record<Exclude<Speed, 0>, number> = { 1: 2500, 2: 1100, 3: 450 };

/** Содержание одного батальона в месяц, млн арданов. */
const BATTALION_UPKEEP = 8;
const BASE_EXPENSES = 160;
/** Экспорт и общенациональные налоги в месяц. */
const NATIONAL_INCOME = 150;
/** Минимум дней тишины перед требованием фракции и перед случайным кризисом. */
const DEMAND_GAP = 6;
const CRISIS_GAP = 10;
/** Вероятность кризиса в спокойный день. */
const CRISIS_CHANCE = 1 / 16;

function random(w: WorldState): number {
  const [v, next] = nextRandom(w.rngState);
  w.rngState = next;
  return v;
}

/** Реальное время → игровые дни. Возвращает число прошедших дней. */
export function advance(w: WorldState, ms: number): number {
  if (w.speed === 0 || w.pendingEvent || w.outcome) return 0;
  w.dayFraction += ms / MS_PER_DAY[w.speed];
  let days = 0;
  while (w.dayFraction >= 1 && !w.pendingEvent && !w.outcome) {
    w.dayFraction -= 1;
    stepDay(w);
    days++;
  }
  if (w.pendingEvent || w.outcome) w.dayFraction = 0;
  return days;
}

/** Давление вооружённых фракций в регионе, 0..100+. */
export function insurgentPressure(w: WorldState, regionId: string): number {
  let sum = 0;
  for (const def of FACTIONS) {
    if (!def.regions.includes(regionId)) continue;
    if (METHODS.indexOf(w.factions[def.id]!.method) < METHODS.indexOf('violence')) continue;
    sum += threat(def, w.factions[def.id]!);
  }
  return sum;
}

function stepRegion(w: WorldState, r: Region): void {
  const harsh = r.doctrine === 'harsh';
  const security = r.forces * (harsh ? 14 : 10) * (0.7 + competence(w, 'defense') / 250);
  const pressure = insurgentPressure(w, r.id) + r.grievance * 0.3;
  const targetControl = clamp((100 * security) / (security + pressure + 1));
  r.control = clamp(approach(r.control, targetControl, 0.02));

  // Жёсткая доктрина копит обиду, сдержанная даёт ей остыть.
  r.grievance = clamp(r.grievance + (harsh ? 0.02 * r.forces : -0.01) - 0.004);

  const targetStability = r.control * 0.4 + r.prosperity * 0.3 + (100 - r.grievance) * 0.3 - pressure * 0.2;
  r.stability = clamp(approach(r.stability, targetStability, 0.02));

  const targetSupport =
    r.prosperity * 0.35 + (100 - r.grievance) * 0.35 + w.legitimacy * 0.3 - r.corruption * 0.15;
  r.support = clamp(approach(r.support, targetSupport, 0.01));

  // Разведка стремится к уровню, который обеспечивает глава СГБ.
  const sgb = minister(w, 'security');
  const intelTarget = 25 + competence(w, 'security') * 0.2 + (sgb?.honesty ?? 0) * 0.15;
  r.intel = clamp(approach(r.intel, intelTarget, 0.003));
}

/** Ежедневные последствия метода фракции. */
function applyMethod(w: WorldState, regionIds: string[], method: Method): void {
  const regions = (regionIds.length ? regionIds : ['capital']).map((id) => w.regions[id]).filter(Boolean) as Region[];
  for (const r of regions) {
    switch (method) {
      case 'protest':
        r.stability = clamp(r.stability - 0.05);
        break;
      case 'bribe':
        r.corruption = clamp(r.corruption + 0.02);
        break;
      case 'sabotage':
        r.stability = clamp(r.stability - 0.08);
        w.treasury -= 0.4;
        break;
      case 'violence':
        r.stability = clamp(r.stability - 0.12);
        r.prosperity = clamp(r.prosperity - 0.03);
        break;
      case 'terror':
        r.stability = clamp(r.stability - 0.2);
        w.legitimacy = clamp(w.legitimacy - 0.02);
        break;
      default:
        break;
    }
  }
}

function stepFactions(w: WorldState): void {
  for (const def of FACTIONS) {
    const f = w.factions[def.id]!;
    f.attitude = clamp(approach(f.attitude, targetAttitude(def, f, w), 0.03), -100, 100);

    if (f.attitude < -15) f.patience = clamp(f.patience - (-f.attitude - 15) / 60);
    else if (f.attitude > 15) f.patience = clamp(f.patience + 0.3);

    const idx = METHODS.indexOf(f.method);
    const maxIdx = METHODS.indexOf(def.maxMethod);
    if (f.patience <= 0 && idx < maxIdx) {
      f.method = METHODS[idx + 1]!;
      f.patience = 50;
      log(w, `${def.name}: переходит к методу «${METHOD_LABELS[f.method]}»`, 'bad');
    } else if (f.patience >= 90 && idx > 0) {
      f.method = METHODS[idx - 1]!;
      f.patience = 60;
      log(w, `${def.name}: отступает к методу «${METHOD_LABELS[f.method]}»`, 'good');
    }

    if (f.method === 'coup') {
      const strength = (f.power / 100) * Math.max(def.resources.fighters, def.resources.info);
      if (strength >= 35) {
        applyEffects(w, [
          {
            kind: 'outcome',
            outcome: {
              id: 'coup',
              title: 'Переворот',
              text: `${def.name} берёт власть. Вас выводят из дворца через гараж. Дальнейшее зависит от того, кто из охраны остался вам верен.`,
            },
          },
        ]);
        return;
      }
      f.method = 'terror';
      f.patience = 30;
      log(w, `${def.name}: попытка переворота провалилась`, 'good');
    }
    applyMethod(w, def.regions, f.method);
  }
}

function monthly(w: WorldState): void {
  let income = 0;
  for (const r of Object.values(w.regions)) {
    income += r.baseIncome * (r.stability / 100) * (1 - r.corruption / 200);
  }
  income += NATIONAL_INCOME + Math.max(0, w.foreign.olsburg) * 1.5;
  income *= 0.76 + competence(w, 'finance') / 333;
  const forces = Object.values(w.regions).reduce((s, r) => s + r.forces, 0) + w.reserve;
  const expenses = BASE_EXPENSES + forces * BATTALION_UPKEEP;
  w.treasury += income - expenses;
  w.capital = clamp(w.capital + (w.legitimacy / 12) * (0.5 + competence(w, 'admin') / 170));
  monthlyCabinet(w);

  for (const p of w.promises) {
    if (p.status === 'open' && p.keepIf && (w.factions[p.keepIf.faction]?.attitude ?? -100) >= p.keepIf.minAttitude) {
      applyEffects(w, [{ kind: 'keep_promise', id: p.id }]);
      continue;
    }
    if (p.status === 'open' && w.day > p.dueDay) {
      p.status = 'broken';
      applyEffects(w, [
        { kind: 'faction', faction: p.to, favour: -25, patience: -25 },
        { kind: 'global', stat: 'legitimacy', delta: -3 },
      ]);
      log(w, `Обещание нарушено: ${p.text}`, 'bad');
    }
  }

  if (w.treasury < -300) {
    applyEffects(w, [
      {
        kind: 'outcome',
        outcome: {
          id: 'default',
          title: 'Дефолт',
          text: 'Казна пуста. Армия третий месяц без жалованья, Ольсбург закрыл кредитную линию. Парламент собирается на внеочередное заседание без вас.',
        },
      },
    ]);
  }
}

/**
 * Ведомства работают, министры решают, оставаться ли с вами.
 * Множители откалиброваны так, что стартовый кабинет даёт базовый баланс.
 */
function monthlyCabinet(w: WorldState): void {
  const corruptionShift = (competence(w, 'interior') - 55) / 50;
  for (const r of Object.values(w.regions)) r.corruption = clamp(r.corruption - corruptionShift);

  const fm = minister(w, 'foreign');
  const patron = fm ? ministerPatron(fm) : undefined;
  if (patron) w.foreign[patron] = clamp(w.foreign[patron] + (fm!.competence - 40) / 30, -100, 100);

  for (const post of POSTS) {
    const seat = w.cabinet[post];
    const m = minister(w, post);
    if (!seat || !m) continue;
    const target = 50 + m.devotion + (w.factions[m.faction]?.attitude ?? 0) / 2;
    seat.loyalty = clamp(approach(seat.loyalty, target, 0.25));
    if (seat.loyalty < 15 && !w.pendingEvent && (w.cooldowns[`resign:${post}`] ?? -1) <= w.day) {
      w.cooldowns[`resign:${post}`] = w.day + 120;
      spawn(w, 'resignation', { post, minister: m.id });
    }
  }
}

/** Свободные кандидаты на пост. */
export function candidates(w: WorldState, post: (typeof POSTS)[number]): string[] {
  return MINISTERS.filter((m) => m.post === post && m.id !== w.cabinet[post]?.minister).map((m) => m.id);
}

export function appointCost(w: WorldState, post: string): number {
  return w.cabinet[post]?.minister ? DISMISS_COST : APPOINT_COST;
}

/** Назначить министра. Если пост занят, прежний уходит в отставку. */
export function appoint(w: WorldState, post: (typeof POSTS)[number], ministerId: string): boolean {
  const cost = appointCost(w, post);
  if (w.capital < cost || w.pendingEvent || !candidates(w, post).includes(ministerId)) return false;
  w.capital = clamp(w.capital - cost);
  applyEffects(w, [{ kind: 'cabinet', post, minister: ministerId }]);
  return true;
}

function checkCollapse(w: WorldState): void {
  const lost = Object.values(w.regions).filter((r) => r.control < 20).length;
  const tal = w.regions.tal;
  if (tal && tal.stability < 5 && tal.control < 25) {
    applyEffects(w, [
      {
        kind: 'outcome',
        outcome: {
          id: 'war',
          title: 'Тальский мир сорван',
          text: 'Линия разграничения горит. Миротворцы уходят. Война вернулась туда, где её остановили.',
        },
      },
    ]);
  } else if (lost >= 3) {
    applyEffects(w, [
      {
        kind: 'outcome',
        outcome: {
          id: 'collapse',
          title: 'Распад',
          text: 'Три региона живут без государства. Карта Ардании в учебниках будущего — другая.',
        },
      },
    ]);
  }
}

function legitimacyStep(w: WorldState): void {
  let pop = 0;
  let sum = 0;
  for (const r of Object.values(w.regions)) {
    pop += r.population;
    sum += r.support * r.population;
  }
  w.legitimacy = clamp(approach(w.legitimacy, sum / pop, 0.01));
}

function completeProjects(w: WorldState): void {
  for (const p of w.projects) {
    if (p.doneDay !== w.day) continue;
    const type = PROJECT_BY_ID[p.type];
    const region = w.regions[p.region];
    if (!type || !region) continue;
    applyEffects(w, type.effects(p.region));
    log(w, `Завершено: ${type.name} — ${region.name}`, 'good');
  }
}

function stalledProjects(w: WorldState): void {
  for (const p of w.projects) {
    if (p.doneDay <= w.day) continue;
    const type = PROJECT_BY_ID[p.type];
    const region = w.regions[p.region];
    if (type && region && region.control < type.minControl) p.doneDay += 1; // стройка стоит
  }
}

/** Проверить, не наступило ли событие. Вызывается каждый день и при старте партии. */
export function pickEvent(w: WorldState): void {
  if (w.pendingEvent || w.outcome) return;
  for (const s of w.seeds) {
    if (w.firedEvents[s.eventId] !== undefined) continue;
    if (w.day < s.fromDay || w.day > s.toDay) continue;
    const left = s.toDay - w.day + 1;
    if (left <= 1 || random(w) < 1 / left) {
      w.pendingEvent = s.eventId;
      return;
    }
  }
  for (const e of EVENTS) {
    if (!e.when || w.firedEvents[e.id] !== undefined) continue;
    if (e.when(w)) {
      w.pendingEvent = e.id;
      return;
    }
  }
  const quiet = w.day - w.lastEventDay;
  if (quiet >= DEMAND_GAP) {
    const faction = nextDemand(w);
    if (faction) {
      spawn(w, 'demand', { faction });
      return;
    }
  }
  if (quiet >= CRISIS_GAP && random(w) < CRISIS_CHANCE) drawCrisis(w);
}

/** Вытянуть карту кризиса с учётом весов и перерывов. */
export function drawCrisis(w: WorldState): boolean {
  const cards = CRISES.map((c) => ({ c, weight: (w.cooldowns[`crisis:${c.id}`] ?? -1) > w.day ? 0 : c.weight(w) })).filter(
    (x) => x.weight > 0,
  );
  const total = cards.reduce((s, x) => s + x.weight, 0);
  if (total <= 0) return false;
  let roll = random(w) * total;
  for (const { c, weight } of cards) {
    roll -= weight;
    if (roll > 0) continue;
    const params = c.roll(w, () => random(w));
    if (!params) return false;
    w.cooldowns[`crisis:${c.id}`] = w.day + c.cooldown;
    spawn(w, c.id, params);
    return true;
  }
  return false;
}

export function stepDay(w: WorldState): void {
  w.day += 1;
  for (const r of Object.values(w.regions)) stepRegion(w, r);
  stepFactions(w);
  if (w.outcome) return;
  legitimacyStep(w);
  stalledProjects(w);
  completeProjects(w);
  if (w.day % DAYS_PER_MONTH === 0) monthly(w);
  if (w.outcome) return;
  checkCollapse(w);
  if (w.outcome) return;
  if (w.day >= MANDATE_DAYS) {
    applyEffects(w, [
      { kind: 'outcome', outcome: { id: 'election', title: 'Выборы', text: 'Мандат истёк. Страна голосует.' } },
    ]);
    return;
  }
  pickEvent(w);
}

// ─── Действия игрока ──────────────────────────────────────────────────

export function startEvent(w: WorldState, id: string): void {
  if (getEvent(w, id)) w.pendingEvent = id;
}

/** Применить выбор в текущем событии. Возвращает текст результата. */
export function choose(w: WorldState, index: number): string | null {
  const id = w.pendingEvent;
  const event = id ? getEvent(w, id) : undefined;
  const choice = event?.choices[index];
  if (!event || !choice || !choiceAvailable(w, choice)) return null;
  if (choice.capital) w.capital = clamp(w.capital - choice.capital);
  if (choice.treasury) w.treasury -= choice.treasury;
  w.firedEvents[event.id] = w.day;
  w.lastEventDay = w.day;
  w.pendingEvent = null;
  applyEffects(w, choice.effects);
  log(w, `${event.title}: ${choice.text}`);
  return choice.result;
}

export function deploy(w: WorldState, regionId: string, delta: 1 | -1): boolean {
  const r = w.regions[regionId];
  if (!r) return false;
  if (delta > 0 && w.reserve < 1) return false;
  if (delta < 0 && r.forces < 1) return false;
  r.forces += delta;
  w.reserve -= delta;
  return true;
}

export function setDoctrine(w: WorldState, regionId: string, doctrine: Region['doctrine']): void {
  const r = w.regions[regionId];
  if (!r || r.doctrine === doctrine) return;
  r.doctrine = doctrine;
  const veterans = doctrine === 'harsh' ? 3 : -3;
  applyEffects(w, [
    { kind: 'faction', faction: 'general_staff', favour: veterans },
    { kind: 'faction', faction: 'human_rights', favour: -veterans },
  ]);
}

export function raiseBattalion(w: WorldState): boolean {
  const cost = 60;
  if (w.treasury < cost) return false;
  w.treasury -= cost;
  w.reserve += 1;
  return true;
}

export function canStartProject(w: WorldState, typeId: string, regionId: string): string | null {
  const type = PROJECT_BY_ID[typeId];
  const region = w.regions[regionId];
  if (!type || !region) return 'Нет такого проекта';
  if (type.onlyIn && !type.onlyIn.includes(regionId)) return 'Не для этого региона';
  if (w.projects.some((p) => p.type === typeId && p.region === regionId && p.doneDay > w.day)) return 'Уже строится';
  if (w.treasury < type.cost) return 'Не хватает денег';
  if (region.control < type.minControl) return `Нужен контроль ${type.minControl}%`;
  return null;
}

export function startProject(w: WorldState, typeId: string, regionId: string): boolean {
  if (canStartProject(w, typeId, regionId)) return false;
  const type = PROJECT_BY_ID[typeId]!;
  const region = w.regions[regionId]!;
  w.treasury -= type.cost;
  const leaked = region.corruption / 200;
  const delay = Math.round(type.days * leaked);
  w.projects.push({
    id: `${typeId}-${regionId}-${w.day}`,
    type: typeId,
    region: regionId,
    startDay: w.day,
    doneDay: w.day + type.days + delay,
    leaked,
  });
  log(w, `Начато: ${type.name} — ${region.name} (украдено ~${Math.round(leaked * 100)}%)`);
  return true;
}

/**
 * Что игрок видит вместо истинного значения: шум разведки и, если цифру
 * докладывает министр, его приукрашивание.
 */
export function reported(
  w: WorldState,
  regionId: string,
  value: number,
  stat = '',
): { value: number; spread: number; source?: string } {
  const r = w.regions[regionId];
  const spread = r ? Math.round((100 - r.intel) / 5) : 20;
  // Смещение стабильно в пределах месяца, чтобы цифры не прыгали каждый день.
  const month = Math.floor(w.day / DAYS_PER_MONTH);
  const key = regionId.charCodeAt(0) * 7 + regionId.length + stat.length * 13;
  const h = Math.sin((w.seed + month * 31 + key) * 12.9898) * 43758.5453;
  const noise = (h - Math.floor(h)) * 2 - 1;
  const { bias, source } = reportBias(w, stat);
  return {
    value: clamp(Math.round(value + noise * spread + bias)),
    spread,
    ...(source ? { source: source.name } : {}),
  };
}

