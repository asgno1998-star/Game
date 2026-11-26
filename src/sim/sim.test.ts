import { describe, expect, it } from 'vitest';
import { EVENTS, EVENT_BY_ID } from '../data/events';
import { FACTIONS, FACTION_BY_ID } from '../data/factions';
import { PROJECTS } from '../data/projects';
import { REGIONS } from '../data/regions';
import type { Effect } from './effects';
import { ideologicalFit } from './politics';
import { advance, choose, pickEvent, setDoctrine, startProject, stepDay } from './tick';
import { METHODS } from './types';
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
      while (w.day < 200 && !w.outcome) {
        if (w.pendingEvent) choose(w, 0);
        else stepDay(w);
      }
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
