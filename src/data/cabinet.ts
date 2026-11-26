import type { Effect } from '../sim/effects';
import type { EventTemplate, GameEvent } from '../sim/events';
import type { FactionId, WorldState } from '../sim/types';
import { FACTION_BY_ID } from './factions';

/**
 * Кабинет министров. Министр работает на страну, на свою фракцию и на себя —
 * в разных пропорциях. Компетентность определяет, насколько хорошо работает
 * его ведомство; честность — насколько правдивы его доклады; лояльность —
 * останется ли он в правительстве.
 */

export const POSTS = ['defense', 'security', 'finance', 'interior', 'admin', 'foreign'] as const;
export type PostId = (typeof POSTS)[number];

export interface PostDef {
  id: PostId;
  title: string;
  /** Что зависит от компетентности. */
  effect: string;
  /** Какую цифру на карте министр докладывает (и может приукрасить). */
  reports?: 'control' | 'stability' | 'support';
}

export const POST_DEFS: Record<PostId, PostDef> = {
  defense: {
    id: 'defense',
    title: 'Министр обороны',
    effect: 'Сила войск в регионах',
    reports: 'control',
  },
  security: {
    id: 'security',
    title: 'Глава СГБ',
    effect: 'Точность разведки во всех регионах',
  },
  finance: {
    id: 'finance',
    title: 'Министр финансов',
    effect: 'Доходы казны',
  },
  interior: {
    id: 'interior',
    title: 'Министр внутренних дел',
    effect: 'Коррупция в регионах',
    reports: 'stability',
  },
  admin: {
    id: 'admin',
    title: 'Руководитель администрации',
    effect: 'Прирост политического капитала',
    reports: 'support',
  },
  foreign: {
    id: 'foreign',
    title: 'Министр иностранных дел',
    effect: 'Отношения с державой, на которую он ориентирован',
  },
};

export interface Minister {
  id: string;
  post: PostId;
  name: string;
  faction: FactionId;
  competence: number; // 0..100
  honesty: number; // 0..100
  /** Личная преданность игроку поверх интересов фракции. */
  devotion: number; // -30..30
  bio: string;
}

export const MINISTERS: Minister[] = [
  // Оборона
  { id: 'weiss', post: 'defense', name: 'генерал Арвид Вейс', faction: 'general_staff', competence: 75, honesty: 40, devotion: 0, bio: 'Начальник штаба. Лоялен стране, а не вам. Занижает потери и завышает успехи.' },
  { id: 'laska', post: 'defense', name: 'генерал-майор Роман Ласка', faction: 'veterans', competence: 55, honesty: 75, devotion: 10, bio: 'Комбат с Тальского фронта, без связей в Генштабе. Говорит, как есть, — даже когда не надо.' },
  { id: 'korkh', post: 'defense', name: 'Ирэна Корх', faction: 'olsburg_network', competence: 50, honesty: 85, devotion: 5, bio: 'Гражданский эксперт, училась в Ольсбурге. Генштаб не станет её слушать.' },
  // Безопасность
  { id: 'mor', post: 'security', name: 'Кассиан Мор', faction: 'sgb', competence: 85, honesty: 35, devotion: -5, bio: 'Пережил три режима. Знает о вас больше, чем вы о нём.' },
  { id: 'wald', post: 'security', name: 'Ирма Вальд', faction: 'sgb', competence: 70, honesty: 20, devotion: 0, bio: 'Куратор фильтрационных лагерей. Эффективна. Это и пугает.' },
  { id: 'tikhan', post: 'security', name: 'майор Лев Тихан', faction: 'order_corps', competence: 50, honesty: 80, devotion: 15, bio: 'Полицейский-реформатор. СГБ его сожрёт, если вы не прикроете.' },
  // Финансы
  { id: 'arno', post: 'finance', name: 'Лида Арно', faction: 'bankers', competence: 80, honesty: 95, devotion: 0, bio: 'Честна до неудобства. Уйдёт, если вы полезете в схемы.' },
  { id: 'hart', post: 'finance', name: 'Элина Харт', faction: 'oligarchs', competence: 80, honesty: 40, devotion: -5, bio: 'Наследница угольной империи. Деньги найдёт — вопрос, для кого.' },
  { id: 'gruz', post: 'finance', name: 'Матей Груз', faction: 'unions', competence: 50, honesty: 80, devotion: 10, bio: 'Экономист профсоюзов. Знает цену хлеба, но не цену облигаций.' },
  // Внутренние дела
  { id: 'bursa', post: 'interior', name: 'полковник Ян Бурса', faction: 'order_corps', competence: 55, honesty: 25, devotion: 0, bio: 'Доля в каждом рынке столицы. Порядок в его докладах всегда лучше, чем на улице.' },
  { id: 'rats', post: 'interior', name: 'Тимофей Рац', faction: 'bureaucracy', competence: 70, honesty: 60, devotion: 5, bio: 'Карьерный чиновник. Не ворует сам и не мешает другим.' },
  { id: 'brant', post: 'interior', name: 'Олеся Брант', faction: 'nationalists', competence: 50, honesty: 50, devotion: -10, bio: 'Делает «Авангард» респектабельным. Министерство станет её трибуной.' },
  // Администрация
  { id: 'skorinskaya', post: 'admin', name: 'Вера Скоринская', faction: 'bureaucracy', competence: 85, honesty: 55, devotion: 0, bio: 'Пережила всех своих начальников. Переживёт и вас.' },
  { id: 'gleb', post: 'admin', name: 'Глеб, ваш брат', faction: 'regional_clans', competence: 40, honesty: 20, devotion: 30, bio: 'Предан вам, как никто. Ещё больше предан своему бизнесу.' },
  { id: 'saburov', post: 'admin', name: 'Пётр Сабуров', faction: 'regional_clans', competence: 60, honesty: 25, devotion: -5, bio: 'Губернатор Степного пояса. Привезёт с собой всех своих.' },
  // Иностранные дела
  { id: 'olkh', post: 'foreign', name: 'Кира Ольх', faction: 'olsburg_network', competence: 70, honesty: 75, devotion: 0, bio: 'Бывший посол в Ольсбурге. Там её любят больше, чем дома.' },
  { id: 'volsky', post: 'foreign', name: 'князь Арсений Вольский', faction: 'high_houses', competence: 65, honesty: 60, devotion: 5, bio: 'Аристократ-дипломат. Его двоюродные братья сидят в трёх парламентах Ольсбурга.' },
  { id: 'lang', post: 'foreign', name: 'Виктор Ланг', faction: 'tianian_concessions', competence: 70, honesty: 45, devotion: 0, bio: 'Говорит по-тиански. Подписывал первые концессии.' },
];

export const MINISTER_BY_ID: Record<string, Minister> = Object.fromEntries(MINISTERS.map((m) => [m.id, m]));

export const STARTING_CABINET: Record<PostId, string> = {
  defense: 'weiss',
  security: 'mor',
  finance: 'arno',
  interior: 'bursa',
  admin: 'skorinskaya',
  foreign: 'olkh',
};

/** Компетентность на пустом посту: ведомство как-то работает и без начальника. */
export const VACANT_COMPETENCE = 20;

export const APPOINT_COST = 4;
export const DISMISS_COST = 10;

/** Держава, на которую ориентирован министр иностранных дел. */
export function ministerPatron(m: Minister): 'olsburg' | 'khadar' | 'tiania' | undefined {
  return FACTION_BY_ID[m.faction]?.patron;
}

/** Отставка: министр больше не хочет работать с вами. */
export const RESIGNATION_TEMPLATE: EventTemplate = {
  id: 'resignation',
  build(_w: WorldState, params): GameEvent {
    const post = String(params.post) as PostId;
    const m = MINISTER_BY_ID[String(params.minister)]!;
    const faction = FACTION_BY_ID[m.faction]!;
    const others = MINISTERS.filter((x) => x.post === post && x.id !== m.id);
    const replace = others[0]!;
    const dark: Effect[] = [
      { kind: 'cabinet', post, minister: null },
      { kind: 'faction', faction: m.faction, favour: -15, power: -6 },
      { kind: 'global', stat: 'conscience', delta: -10 },
      { kind: 'faction', faction: 'sgb', power: 3 },
    ];
    return {
      id: 'resignation',
      kind: 'meeting',
      title: 'Прошение об отставке',
      speaker: `${m.name}, ${POST_DEFS[post].title.toLowerCase()}`,
      text:
        `${capitalize(m.name)} кладёт на стол лист с одной строкой и подписью. ` +
        `«${faction.name} больше не верит вашему курсу. Я тоже. Я ухожу — и ухожу не один: ` +
        `со мной уйдут мои люди и всё, что я знаю». За дверью ждут журналисты: кто-то уже им позвонил.`,
      choices: [
        {
          text: `Принять отставку. На пост — ${replace.name}.`,
          capital: APPOINT_COST,
          hint: `${faction.name} теряет место в правительстве`,
          effects: [
            { kind: 'cabinet', post, minister: replace.id },
            { kind: 'faction', faction: m.faction, favour: -8 },
          ],
          result: 'Отставка принята. Новый министр получает кабинет, в котором вынесли все папки.',
        },
        {
          text: 'Уговорить остаться.',
          capital: 10,
          hint: 'Лояльность вернётся ненадолго, если не изменится курс',
          effects: [
            { kind: 'loyalty', post, delta: 30 },
            { kind: 'faction', faction: m.faction, favour: 4 },
          ],
          result: '«Хорошо. Но в следующий раз я не приду с бумагой. Я просто не приду».',
        },
        {
          text: 'Принять и оставить пост пустым.',
          hint: 'Ведомство будет работать плохо, пока вы не назначите нового',
          effects: [
            { kind: 'cabinet', post, minister: null },
            { kind: 'faction', faction: m.faction, favour: -8 },
          ],
          result: 'Кабинет пустеет. Заместители ждут, кого назначат, и ничего не подписывают.',
        },
        {
          text: 'Не дать уйти: обвинение в госизмене, арест до пресс-конференции.',
          hint: 'Тяжёлое решение. Его фракция и пресса запомнят',
          requires: () => post !== 'security',
          requiresLabel: 'Глава СГБ сам решает, кого арестовать',
          effects: dark,
          result: 'Журналисты за дверью снимают, как бывшего министра выводят в наручниках. Через неделю он «признаётся».',
        },
      ],
    };
  },
};

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
