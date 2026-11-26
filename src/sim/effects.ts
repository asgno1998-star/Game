import { MINISTER_BY_ID } from '../data/cabinet';
import { FACTION_BY_ID } from '../data/factions';
import type { Axis, LogEntry, Outcome, Power, Region, RegionId, WorldState } from './types';
import { clamp } from './util';

type RegionStat = 'control' | 'stability' | 'support' | 'grievance' | 'prosperity' | 'corruption' | 'forces' | 'intel';

/**
 * Эффект — единственный способ, которым сценарий меняет мир.
 * Позже их будут вызывать теги Ink; формат от этого не изменится.
 */
export type Effect =
  | { kind: 'region'; region: RegionId | 'all'; stat: RegionStat; delta: number }
  | { kind: 'doctrine'; region: RegionId; doctrine: Region['doctrine'] }
  | { kind: 'faction'; faction: string; attitude?: number; power?: number; patience?: number; favour?: number }
  | { kind: 'trough'; faction: string; trough: string }
  | { kind: 'global'; stat: 'treasury' | 'legitimacy' | 'capital' | 'conscience'; delta: number }
  | { kind: 'policy'; axis: Axis; delta: number }
  | { kind: 'foreign'; power: Power; delta: number }
  | { kind: 'flag'; key: string; value: number | boolean | string }
  | {
      kind: 'promise';
      id: string;
      to: string;
      text: string;
      inDays: number;
      keepIf?: { faction: string; minAttitude: number };
    }
  | { kind: 'keep_promise'; id: string }
  | { kind: 'seed'; id: string; eventId: string; fromDays: number; toDays: number; hint: string }
  | { kind: 'reveal'; faction: string }
  /** Сменить лидера фракции на следующего кандидата. */
  | { kind: 'leader'; faction: string }
  | { kind: 'cooldown'; key: string; days: number }
  /** Назначить министра (null — освободить пост). */
  | { kind: 'cabinet'; post: string; minister: string | null }
  | { kind: 'loyalty'; post: string; delta: number }
  | { kind: 'log'; text: string; tone?: LogEntry['tone'] }
  | { kind: 'outcome'; outcome: Outcome };

export function log(world: WorldState, text: string, tone: LogEntry['tone'] = 'neutral'): void {
  world.log.unshift({ day: world.day, text, tone });
  if (world.log.length > 60) world.log.length = 60;
}

export function applyEffect(world: WorldState, e: Effect): void {
  switch (e.kind) {
    case 'region': {
      const targets = e.region === 'all' ? Object.values(world.regions) : [world.regions[e.region]];
      for (const r of targets) {
        if (!r) continue;
        r[e.stat] = e.stat === 'forces' ? Math.max(0, r.forces + e.delta) : clamp(r[e.stat] + e.delta);
      }
      return;
    }
    case 'doctrine': {
      const r = world.regions[e.region];
      if (r) r.doctrine = e.doctrine;
      return;
    }
    case 'faction': {
      const f = world.factions[e.faction];
      if (!f) return;
      if (e.attitude) f.attitude = clamp(f.attitude + e.attitude, -100, 100);
      if (e.power) f.power = clamp(f.power + e.power);
      if (e.patience) f.patience = clamp(f.patience + e.patience);
      if (e.favour) f.favour = clamp(f.favour + e.favour, -60, 60);
      return;
    }
    case 'trough': {
      for (const f of Object.values(world.factions)) f.troughs = f.troughs.filter((t) => t !== e.trough);
      world.factions[e.faction]?.troughs.push(e.trough);
      return;
    }
    case 'global':
      if (e.stat === 'treasury') world.treasury += e.delta;
      else world[e.stat] = clamp(world[e.stat] + e.delta);
      return;
    case 'policy':
      world.policy[e.axis] = clamp(world.policy[e.axis] + e.delta, -100, 100);
      return;
    case 'foreign':
      world.foreign[e.power] = clamp(world.foreign[e.power] + e.delta, -100, 100);
      return;
    case 'flag':
      world.flags[e.key] = e.value;
      return;
    case 'promise':
      world.promises.push({
        id: e.id,
        to: e.to,
        text: e.text,
        dueDay: world.day + e.inDays,
        status: 'open',
        ...(e.keepIf ? { keepIf: e.keepIf } : {}),
      });
      log(world, `Обещание (${FACTION_BY_ID[e.to]?.name ?? e.to}): ${e.text}`);
      return;
    case 'keep_promise': {
      const p = world.promises.find((x) => x.id === e.id && x.status === 'open');
      if (!p) return;
      p.status = 'kept';
      applyEffect(world, { kind: 'faction', faction: p.to, favour: 15 });
      world.legitimacy = clamp(world.legitimacy + 2);
      log(world, `Обещание выполнено: ${p.text}`, 'good');
      return;
    }
    case 'seed':
      world.seeds.push({
        id: e.id,
        eventId: e.eventId,
        fromDay: world.day + e.fromDays,
        toDay: world.day + e.toDays,
        hint: e.hint,
      });
      return;
    case 'reveal': {
      const f = world.factions[e.faction];
      if (f && !f.revealed) {
        f.revealed = true;
        log(world, `Раскрыта фракция: ${FACTION_BY_ID[e.faction]?.name}`, 'bad');
      }
      return;
    }
    case 'leader': {
      const f = world.factions[e.faction];
      const def = FACTION_BY_ID[e.faction];
      if (!f || !def || def.leaders.length < 2) return;
      f.leader = (f.leader + 1) % def.leaders.length;
      log(world, `${def.name}: новый лидер — ${def.leaders[f.leader]!.name}`);
      return;
    }
    case 'cabinet': {
      const seat = (world.cabinet[e.post] ??= { minister: null, loyalty: 50 });
      const old = seat.minister ? MINISTER_BY_ID[seat.minister] : undefined;
      const next = e.minister ? MINISTER_BY_ID[e.minister] : undefined;
      if (old) applyEffect(world, { kind: 'faction', faction: old.faction, favour: -6 });
      seat.minister = next?.id ?? null;
      if (next) {
        applyEffect(world, { kind: 'faction', faction: next.faction, favour: 8 });
        seat.loyalty = clamp(50 + next.devotion + (world.factions[next.faction]?.attitude ?? 0) / 2);
        log(world, `Назначен: ${next.name}`);
      } else if (old) {
        log(world, `Пост свободен: ушёл ${old.name}`, 'bad');
      }
      return;
    }
    case 'loyalty': {
      const seat = world.cabinet[e.post];
      if (seat) seat.loyalty = clamp(seat.loyalty + e.delta);
      return;
    }
    case 'cooldown':
      world.cooldowns[e.key] = world.day + e.days;
      return;
    case 'log':
      log(world, e.text, e.tone);
      return;
    case 'outcome':
      world.outcome = e.outcome;
      world.speed = 0;
      return;
  }
}

export function applyEffects(world: WorldState, effects: readonly Effect[]): void {
  for (const e of effects) applyEffect(world, e);
}
