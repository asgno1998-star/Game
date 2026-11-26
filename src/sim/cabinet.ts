import { MINISTER_BY_ID, POST_DEFS, VACANT_COMPETENCE, type Minister, type PostId } from '../data/cabinet';
import type { WorldState } from './types';

export function minister(w: WorldState, post: PostId): Minister | undefined {
  const id = w.cabinet[post]?.minister;
  return id ? MINISTER_BY_ID[id] : undefined;
}

export function competence(w: WorldState, post: PostId): number {
  return minister(w, post)?.competence ?? VACANT_COMPETENCE;
}

/**
 * На сколько министр приукрашивает показатель, который он докладывает.
 * Честный министр (50+) не врёт; самый нечестный завышает на 12 пунктов.
 */
export function reportBias(w: WorldState, stat: string): { bias: number; source?: Minister } {
  const post = (Object.keys(POST_DEFS) as PostId[]).find((p) => POST_DEFS[p].reports === stat);
  const m = post ? minister(w, post) : undefined;
  if (!m) return { bias: 0 };
  return { bias: (Math.max(0, 50 - m.honesty) / 50) * 12, source: m };
}
