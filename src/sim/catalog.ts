import { RESIGNATION_TEMPLATE } from '../data/cabinet';
import { CRISIS_BY_ID } from '../data/crises';
import { DEMAND_TEMPLATE } from '../data/demands';
import { EVENT_BY_ID } from '../data/events';
import type { EventTemplate, GameEvent } from './events';
import type { WorldState } from './types';

const TEMPLATES: Record<string, EventTemplate> = {
  [DEMAND_TEMPLATE.id]: DEMAND_TEMPLATE,
  [RESIGNATION_TEMPLATE.id]: RESIGNATION_TEMPLATE,
  ...CRISIS_BY_ID,
};

/** Событие по идентификатору: из сценария или собранное из шаблона. */
export function getEvent(w: WorldState, id: string): GameEvent | undefined {
  const fixed = EVENT_BY_ID[id];
  if (fixed) return fixed;
  const inst = w.instances[id];
  const template = inst ? TEMPLATES[inst.template] : undefined;
  return template && inst ? { ...template.build(w, inst.params), id } : undefined;
}

/** Создать экземпляр шаблонного события и поставить его на очередь. */
export function spawn(w: WorldState, template: string, params: Record<string, string | number>): string {
  let id = `${template}#${w.day}`;
  for (let n = 2; w.instances[id]; n++) id = `${template}#${w.day}#${n}`;
  w.instances[id] = { id, template, params };
  w.pendingEvent = id;
  return id;
}
