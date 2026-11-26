import type { Effect } from '../sim/effects';
import type { RegionId, WorldState } from '../sim/types';

export interface ProjectType {
  id: string;
  name: string;
  description: string;
  cost: number; // млн арданов
  days: number;
  /** Минимальный контроль в регионе, чтобы стройка не встала. */
  minControl: number;
  onlyIn?: RegionId[];
  /** Эффекты по завершении. Регион подставляется вместо 'here'. */
  effects: (region: RegionId) => Effect[];
  /** Дополнительное условие доступности. */
  available?: (w: WorldState, region: RegionId) => boolean;
}

export const PROJECTS: ProjectType[] = [
  {
    id: 'road',
    name: 'Дорога',
    description: 'Связывает регион с центром: благосостояние и контроль.',
    cost: 90,
    days: 120,
    minControl: 50,
    effects: (r) => [
      { kind: 'region', region: r, stat: 'prosperity', delta: 8 },
      { kind: 'region', region: r, stat: 'control', delta: 6 },
    ],
  },
  {
    id: 'school',
    name: 'Школа',
    description: 'Поддержка растёт медленно, но надолго.',
    cost: 40,
    days: 90,
    minControl: 45,
    effects: (r) => [
      { kind: 'region', region: r, stat: 'support', delta: 6 },
      { kind: 'region', region: r, stat: 'grievance', delta: -3 },
    ],
  },
  {
    id: 'native_school',
    name: 'Школа на кряжском языке',
    description: 'То, о чём просит Кряж много лет. Генштаб и «Авангард» будут в ярости.',
    cost: 50,
    days: 100,
    minControl: 35,
    onlyIn: ['kryazh'],
    effects: (r) => [
      { kind: 'region', region: r, stat: 'support', delta: 12 },
      { kind: 'region', region: r, stat: 'grievance', delta: -10 },
      { kind: 'faction', faction: 'kryazh_council', favour: 10 },
      { kind: 'faction', faction: 'kryazh_faith', favour: 12 },
      { kind: 'faction', faction: 'nationalists', favour: -10 },
      { kind: 'keep_promise', id: 'kryazh_school' },
    ],
  },
  {
    id: 'hospital',
    name: 'Больница',
    description: 'Стабильность и поддержка. Дорого.',
    cost: 120,
    days: 150,
    minControl: 50,
    effects: (r) => [
      { kind: 'region', region: r, stat: 'stability', delta: 8 },
      { kind: 'region', region: r, stat: 'support', delta: 8 },
    ],
  },
  {
    id: 'police',
    name: 'Местная полиция',
    description: 'Набор из местных жителей. Долгий контроль без обиды — если её не купят бароны.',
    cost: 70,
    days: 120,
    minControl: 40,
    effects: (r) => [
      { kind: 'region', region: r, stat: 'control', delta: 12 },
      { kind: 'region', region: r, stat: 'corruption', delta: 4 },
    ],
  },
  {
    id: 'court',
    name: 'Мировой суд',
    description: 'Коррупция падает, губернаторские кланы недовольны.',
    cost: 60,
    days: 100,
    minControl: 55,
    effects: (r) => [
      { kind: 'region', region: r, stat: 'corruption', delta: -12 },
      { kind: 'region', region: r, stat: 'support', delta: 3 },
      { kind: 'faction', faction: 'regional_clans', favour: -6 },
    ],
  },
  {
    id: 'demining',
    name: 'Разминирование',
    description: 'Беженцы смогут вернуться в сёла.',
    cost: 50,
    days: 90,
    minControl: 40,
    onlyIn: ['tal', 'kryazh', 'steppe'],
    effects: (r) => [
      { kind: 'region', region: r, stat: 'prosperity', delta: 6 },
      { kind: 'region', region: r, stat: 'stability', delta: 5 },
      { kind: 'faction', faction: 'refugees', favour: 8 },
    ],
  },
];

export const PROJECT_BY_ID: Record<string, ProjectType> = Object.fromEntries(PROJECTS.map((p) => [p.id, p]));
