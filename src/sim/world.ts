import { POSTS, STARTING_CABINET } from '../data/cabinet';
import { FACTIONS } from '../data/factions';
import { REGIONS } from '../data/regions';
import { applyEffects, type Effect } from './effects';
import { targetAttitude } from './politics';
import { nextRandom } from './rng';
import type { FactionState, Origin, WorldState } from './types';

export const ORIGINS: Record<Origin, { name: string; description: string; effects: Effect[] }> = {
  general: {
    name: 'Генерал',
    description: 'Командовал на Тальском фронте. Армия слушает вас, горы — нет.',
    effects: [
      { kind: 'faction', faction: 'general_staff', favour: 25 },
      { kind: 'faction', faction: 'veterans', favour: 20 },
      { kind: 'faction', faction: 'kryazh_council', favour: -20 },
      { kind: 'foreign', power: 'olsburg', delta: -10 },
      { kind: 'policy', axis: 'order', delta: 20 },
    ],
  },
  technocrat: {
    name: 'Технократ',
    description: 'Бывший глава Центробанка. Доноры и банки верят вам. Силовики — нет.',
    effects: [
      { kind: 'faction', faction: 'bankers', favour: 25 },
      { kind: 'faction', faction: 'oligarchs', favour: 10 },
      { kind: 'faction', faction: 'general_staff', favour: -10 },
      { kind: 'faction', faction: 'unions', favour: -10 },
      { kind: 'foreign', power: 'olsburg', delta: 15 },
      { kind: 'global', stat: 'treasury', delta: 150 },
      { kind: 'policy', axis: 'market', delta: 20 },
    ],
  },
  mediator: {
    name: 'Посредник',
    description: 'Вы подписывали Тальское соглашение. Повстанцы вам верят. Армия считает предателем.',
    effects: [
      { kind: 'faction', faction: 'kryazh_council', favour: 20 },
      { kind: 'faction', faction: 'peoples_front', favour: 10 },
      { kind: 'faction', faction: 'general_staff', favour: -15 },
      { kind: 'faction', faction: 'sgb', favour: -10 },
      { kind: 'foreign', power: 'olsburg', delta: 10 },
      { kind: 'policy', axis: 'order', delta: -10 },
    ],
  },
};

export function createWorld(seed: number, origin: Origin = 'mediator'): WorldState {
  let rng = seed | 0;
  const pick = (n: number): number => {
    const [v, next] = nextRandom(rng);
    rng = next;
    return Math.floor(v * n);
  };

  const factions: Record<string, FactionState> = {};
  for (const def of FACTIONS) {
    factions[def.id] = {
      id: def.id,
      leader: pick(def.leaders.length),
      attitude: 0,
      power: 50,
      patience: 70,
      method: def.startMethod ?? 'lobby',
      revealed: !def.hidden,
      favour: 0,
      troughs: [],
    };
  }

  const world: WorldState = {
    seed,
    origin,
    rngState: rng,
    day: 0,
    speed: 0,
    dayFraction: 0,
    treasury: 400,
    legitimacy: 45,
    capital: 30,
    conscience: 60,
    policy: { order: 20, center: 40, market: 10, tradition: 20 },
    foreign: { olsburg: 10, khadar: -10, tiania: 0 },
    regions: Object.fromEntries(REGIONS.map((r) => [r.id, { ...r }])),
    cabinet: {},
    reserve: 3,
    projects: [],
    factions,
    promises: [],
    seeds: [],
    flags: {},
    pendingEvent: null,
    instances: {},
    lastEventDay: 0,
    cooldowns: {},
    log: [],
    firedEvents: {},
    outcome: null,
  };

  applyEffects(world, ORIGINS[origin].effects);
  for (const def of FACTIONS) {
    const f = world.factions[def.id]!;
    f.attitude = targetAttitude(def, f, world);
  }
  for (const post of POSTS) applyEffects(world, [{ kind: 'cabinet', post, minister: STARTING_CABINET[post] }]);
  for (const def of FACTIONS) {
    const f = world.factions[def.id]!;
    f.attitude = targetAttitude(def, f, world);
  }
  world.log = [];
  return world;
}

/** Достраивает сохранения старых версий до текущей схемы. */
export function normalizeWorld(w: WorldState): WorldState {
  w.instances ??= {};
  w.lastEventDay ??= 0;
  w.cooldowns ??= {};
  if (!w.cabinet) {
    w.cabinet = {};
    for (const post of POSTS) applyEffects(w, [{ kind: 'cabinet', post, minister: STARTING_CABINET[post] }]);
  }
  return w;
}
