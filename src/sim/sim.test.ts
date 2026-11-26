import { describe, expect, it } from 'vitest';
import { DISMISS_COST, POSTS } from '../data/cabinet';
import { CRISES } from '../data/crises';
import { EVENTS, EVENT_BY_ID } from '../data/events';
import { FACTIONS, FACTION_BY_ID } from '../data/factions';
import { PROJECTS } from '../data/projects';
import { REGIONS } from '../data/regions';
import { getEvent, spawn } from './catalog';
import type { Effect } from './effects';
import { ideologicalFit } from './politics';
import { advance, appoint, choose, pickEvent, reported, setDoctrine, startProject, stepDay } from './tick';
import { METHODS } from './types';
import { playUntil } from './bot';
import { createWorld } from './world';

const regionIds = new Set(REGIONS.map((r) => r.id));

function effectsOf(): Effect[] {
  const all: Effect[] = [];
  for (const e of EVENTS) for (const c of e.choices) all.push(...c.effects);
  for (const p of PROJECTS) for (const r of REGIONS) all.push(...p.effects(r.id));
  return all;
}

describe('данные', () => {
  it('ссылки фракций на регионы и друг на друга существуют', () => {
    for (const f of FACTIONS) {
      for (const r of f.regions) expect(regionIds, `${f.id} → ${r}`).toContain(r);
      for (const id of [...f.allies, ...f.rivals]) expect(FACTION_BY_ID[id], `${f.id} → ${id}`).toBeDefined();
      expect(f.leaders.length).toBeGreaterThan(0);
      if (f.startMethod) {
        expect(METHODS.indexOf(f.startMethod)).toBeLessThanOrEqual(METHODS.indexOf(f.maxMethod));
      }
    }
  });

  it('эффекты событий и строек ссылаются на существующие фракции, регионы и события', () => {
    for (const e of effectsOf()) {
      if ('faction' in e && typeof e.faction === 'string') expect(FACTION_BY_ID[e.faction], e.faction).toBeDefined();
      if (e.kind === 'promise') expect(FACTION_BY_ID[e.to]).toBeDefined();
      if (e.kind === 'region' && e.region !== 'all') expect(regionIds).toContain(e.region);
      if (e.kind === 'seed') expect(EVENT_BY_ID[e.eventId], e.eventId).toBeDefined();
    }
  });

  it('у событий-последствий нет собственного условия, у остальных есть', () => {
    for (const e of EVENTS) {
      if (e.kind === 'consequence' || e.id === 'brother_knows') expect(e.when, e.id).toBeUndefined();
      else expect(e.when, e.id).toBeDefined();
    }
  });
});

describe('политика', () => {
  it('совпадение курса с позицией даёт максимум, противоположность — минимум', () => {
    const def = FACTION_BY_ID.general_staff!;
    expect(ideologicalFit(def, def.position)).toBeCloseTo(50);
    const opposite = { order: -100, center: -100, market: 0, tradition: -100 };
    expect(ideologicalFit(def, opposite)).toBeLessThan(-40);
  });
});

describe('симуляция', () => {
  it('одно и то же зерно даёт одну и ту же партию', () => {
    const run = () => {
      const w = createWorld(42);
      pickEvent(w);
      playUntil(w, 200, 0);
      return JSON.stringify(w);
    };
    expect(run()).toEqual(run());
  });

  it('партия начинается с присяги, и время стоит, пока событие не решено', () => {
    const w = createWorld(1);
    pickEvent(w);
    expect(w.pendingEvent).toBe('inauguration');
    w.speed = 3;
    expect(advance(w, 60_000)).toBe(0);
    expect(w.day).toBe(0);
    choose(w, 0);
    expect(w.pendingEvent).toBeNull();
    expect(advance(w, 5_000)).toBeGreaterThan(0);
  });

  it('выбор списывает капитал и деньги и недоступен без них', () => {
    const w = createWorld(1);
    w.pendingEvent = 'customs';
    w.capital = 5;
    expect(choose(w, 3)).toBeNull(); // чистка стоит 15 капитала
    w.capital = 20;
    expect(choose(w, 3)).not.toBeNull();
    expect(w.capital).toBe(5);
  });

  it('нарушенное обещание бьёт по отношению фракции', () => {
    const w = createWorld(1, 'mediator');
    w.pendingEvent = 'hostages';
    choose(w, 2);
    const before = w.factions.kryazh_council!.favour;
    w.day = w.promises[0]!.dueDay + 1;
    while (w.day % 30 !== 29) w.day++;
    stepDay(w);
    expect(w.promises[0]!.status).toBe('broken');
    expect(w.factions.kryazh_council!.favour).toBeLessThan(before);
  });

  it('звонок Ташу доступен только Посреднику', () => {
    const w = createWorld(1, 'general');
    w.pendingEvent = 'hostages';
    expect(choose(w, 2)).toBeNull();
  });

  it('жёсткая доктрина копит обиду быстрее сдержанной', () => {
    const harsh = createWorld(1);
    const soft = createWorld(1);
    setDoctrine(soft, 'kryazh', 'restrained');
    for (let i = 0; i < 60; i++) {
      stepDay(harsh);
      stepDay(soft);
      harsh.pendingEvent = null;
      soft.pendingEvent = null;
    }
    expect(harsh.regions.kryazh!.grievance).toBeGreaterThan(soft.regions.kryazh!.grievance + 3);
  });

  it('стройка выполняет обещание по завершении', () => {
    const w = createWorld(1, 'mediator');
    w.pendingEvent = 'hostages';
    choose(w, 2);
    w.treasury = 1000;
    expect(startProject(w, 'native_school', 'kryazh')).toBe(true);
    for (let i = 0; i < 200 && w.promises[0]!.status === 'open'; i++) {
      w.regions.kryazh!.control = 80;
      stepDay(w);
      w.pendingEvent = null;
    }
    expect(w.promises[0]!.status).toBe('kept');
  });
});

describe('шаблонные события', () => {
  const free = (c: { capital?: number; treasury?: number; requires?: unknown }) => !c.capital && !c.treasury && !c.requires;

  it('в любом событии сценария есть бесплатный вариант', () => {
    for (const e of EVENTS) expect(e.choices.some(free), e.id).toBe(true);
  });

  it('требование любой фракции собирается и имеет бесплатный вариант', () => {
    const w = createWorld(3);
    for (const def of FACTIONS) {
      w.factions[def.id]!.revealed = true;
      const id = spawn(w, 'demand', { faction: def.id });
      const e = getEvent(w, id)!;
      expect(e.title, def.id).toContain(def.name);
      expect(e.choices.some(free), def.id).toBe(true);
      for (const c of e.choices) for (const eff of c.effects) {
        if ('faction' in eff && typeof eff.faction === 'string') expect(FACTION_BY_ID[eff.faction]).toBeDefined();
      }
    }
  });

  it('каждая карта кризиса собирается и имеет бесплатный вариант', () => {
    const w = createWorld(3);
    for (const def of FACTIONS) {
      w.factions[def.id]!.method = 'terror';
      w.factions[def.id]!.attitude = -60;
      w.factions[def.id]!.power = 60;
    }
    w.treasury = 0;
    let n = 0;
    const rand = () => (n = (n * 7 + 3) % 10) / 10;
    for (const card of CRISES) {
      const params = card.roll(w, rand);
      expect(params, card.id).not.toBeNull();
      const e = getEvent(w, spawn(w, card.id, params!))!;
      expect(e.choices.some(free), card.id).toBe(true);
      for (const c of e.choices) for (const eff of c.effects) {
        if ('faction' in eff && typeof eff.faction === 'string') expect(FACTION_BY_ID[eff.faction], card.id).toBeDefined();
        if (eff.kind === 'region' && eff.region !== 'all') expect(regionIds, card.id).toContain(eff.region);
      }
    }
  });

  it('недовольная фракция приходит с требованием, уступка двигает курс к ней', () => {
    const w = createWorld(5);
    w.lastEventDay = -100;
    w.firedEvents = Object.fromEntries(EVENTS.map((e) => [e.id, 0]));
    const f = w.factions.unions!;
    f.attitude = -50;
    f.favour = -50;
    f.patience = 5;
    pickEvent(w);
    expect(w.pendingEvent).toMatch(/^demand#/);
    expect(w.instances[w.pendingEvent!]!.params.faction).toBe('unions');
    const before = w.policy.market;
    w.capital = 50;
    choose(w, 0);
    expect(w.policy.market).toBeLessThan(before);
    w.day += 1;
    pickEvent(w);
    expect(w.pendingEvent === null || w.instances[w.pendingEvent]?.params.faction !== 'unions').toBe(true);
  });

  it('торг даёт обещание, которое выполняется, когда отношение растёт', () => {
    const w = createWorld(5);
    w.factions.unions!.leader = 0; // Горяева — прагматик, она торгуется
    const id = spawn(w, 'demand', { faction: 'unions' });
    const e = getEvent(w, id)!;
    const i = e.choices.findIndex((c) => c.text.startsWith('Торговаться'));
    w.capital = 50;
    choose(w, i);
    const p = w.promises.at(-1)!;
    expect(p.keepIf?.faction).toBe('unions');
    w.factions.unions!.favour = 60;
    for (let d = 0; d < 40 && p.status === 'open'; d++) {
      stepDay(w);
      w.pendingEvent = null;
    }
    expect(p.status).toBe('kept');
  });

  it('четыре года игры ботом проходят без ошибок при любой стратегии', () => {
    for (const strategy of [0, 1, 2, 3]) {
      const w = createWorld(11 + strategy);
      pickEvent(w);
      playUntil(w, 1440, strategy);
      expect(w.outcome, `стратегия ${strategy}`).not.toBeNull();
    }
  });
});

describe('кабинет', () => {
  it('партия начинается с полного кабинета', () => {
    const w = createWorld(1);
    for (const post of POSTS) expect(w.cabinet[post]?.minister, post).toBeTruthy();
  });

  it('нечестный министр завышает доклад, честный — нет', () => {
    const w = createWorld(1);
    w.regions.kryazh!.intel = 100; // без шума разведки
    const truth = w.regions.kryazh!.control;
    expect(reported(w, 'kryazh', truth, 'control').value).toBeGreaterThan(truth); // Вейс, честность 40
    w.cabinet.defense!.minister = 'korkh'; // честность 85
    expect(reported(w, 'kryazh', truth, 'control').value).toBe(Math.round(truth));
  });

  it('назначение стоит капитала и радует фракцию нового министра', () => {
    const w = createWorld(1);
    w.capital = 30;
    const before = w.factions.unions!.favour;
    expect(appoint(w, 'finance', 'gruz')).toBe(true);
    expect(w.capital).toBe(30 - DISMISS_COST);
    expect(w.cabinet.finance!.minister).toBe('gruz');
    expect(w.factions.unions!.favour).toBeGreaterThan(before);
    expect(appoint(w, 'finance', 'gruz')).toBe(false); // уже на посту
  });

  it('министр, чья фракция вас ненавидит, подаёт в отставку', () => {
    const w = createWorld(1);
    w.factions.general_staff!.favour = -60;
    w.factions.general_staff!.attitude = -90;
    w.cabinet.defense!.loyalty = 10;
    w.firedEvents = Object.fromEntries(EVENTS.map((e) => [e.id, 0]));
    for (let i = 0; i < 31 && !w.pendingEvent?.startsWith('resignation'); i++) {
      if (w.pendingEvent) w.pendingEvent = null;
      stepDay(w);
    }
    expect(w.pendingEvent).toMatch(/^resignation#/);
    const e = getEvent(w, w.pendingEvent!)!;
    choose(w, e.choices.findIndex((c) => c.text.startsWith('Принять и оставить')));
    expect(w.cabinet.defense!.minister).toBeNull();
  });

  it('компетентный министр финансов приносит больше денег', () => {
    const run = (finance: string | null) => {
      const w = createWorld(1);
      w.cabinet.finance!.minister = finance;
      const before = w.treasury;
      for (let d = 0; d < 30; d++) {
        stepDay(w);
        w.pendingEvent = null;
      }
      return w.treasury - before;
    };
    expect(run('arno')).toBeGreaterThan(run(null));
  });
});
