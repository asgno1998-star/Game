/**
 * Модель мира «Мандата». Симуляция не знает об интерфейсе: интерфейс
 * читает состояние и отправляет действия, сценарий меняет мир только
 * через эффекты (см. effects.ts).
 */

/** Оси политического пространства. Значение от -100 до 100. */
export const AXES = ['order', 'center', 'market', 'tradition'] as const;
export type Axis = (typeof AXES)[number];
export type AxisVector = Record<Axis, number>;

export const AXIS_LABELS: Record<Axis, [negative: string, positive: string]> = {
  order: ['Свобода', 'Порядок'],
  center: ['Регионы', 'Центр'],
  market: ['Перераспределение', 'Рынок'],
  tradition: ['Обновление', 'Традиция'],
};

/** Внешние державы. */
export const POWERS = ['olsburg', 'khadar', 'tiania'] as const;
export type Power = (typeof POWERS)[number];

export type RegionId = string;
export type FactionId = string;

export interface Region {
  id: RegionId;
  name: string;
  /** Короткое описание для карточки. */
  blurb: string;
  population: number; // тыс. человек
  /** 0..100. Доля территории, которую реально держит государство. */
  control: number;
  stability: number; // 0..100
  support: number; // 0..100, отношение к власти
  /** Скрытая шкала: память о насилии. Остывает очень медленно. */
  grievance: number; // 0..100
  prosperity: number; // 0..100
  corruption: number; // 0..100
  /** Силы государства в регионе, в батальонах условной численности. */
  forces: number;
  /** Доктрина сил: жёсткая даёт контроль быстрее, но копит обиду. */
  doctrine: 'restrained' | 'harsh';
  /** Доход казны с региона в месяц при полной стабильности, млн арданов. */
  baseIncome: number;
  /** Точность сведений игрока о регионе, 0..100. */
  intel: number;
}

export type FactionCategory =
  | 'state' // государство и силовики
  | 'money' // капитал и олигархия
  | 'old_order' // аристократия и старый режим
  | 'faith' // религиозные сообщества
  | 'society' // улица и общество
  | 'radical' // радикалы, в том числе вооружённые
  | 'crime' // преступный мир
  | 'foreign'; // иностранные сети

export const CATEGORY_LABELS: Record<FactionCategory, string> = {
  state: 'Государство и силовики',
  money: 'Капитал',
  old_order: 'Старый порядок',
  faith: 'Вера',
  society: 'Общество',
  radical: 'Радикалы',
  crime: 'Преступный мир',
  foreign: 'Иностранные сети',
};

/** Ступени методов: чем выше, тем грязнее. */
export const METHODS = [
  'lobby', // лоббирование, торг
  'protest', // протест, забастовка, проповедь
  'bribe', // подкуп, откаты
  'sabotage', // саботаж, утечки, блокады
  'violence', // нападения, погромы, рэкет
  'terror', // теракты, убийства
  'coup', // переворот
] as const;
export type Method = (typeof METHODS)[number];

export const METHOD_LABELS: Record<Method, string> = {
  lobby: 'торг и лоббирование',
  protest: 'протест',
  bribe: 'подкуп',
  sabotage: 'саботаж',
  violence: 'насилие',
  terror: 'террор',
  coup: 'переворот',
};

export interface FactionResources {
  money: number; // 0..100
  fighters: number; // 0..100
  votes: number; // 0..100
  info: number; // 0..100: компромат, агенты, СМИ
  faith: number; // 0..100: способность поднять людей
}

export interface FactionLeader {
  name: string;
  /** Короткий характер. Влияет на решения ИИ фракции. */
  trait: 'pragmatic' | 'fanatic' | 'greedy' | 'cautious' | 'cruel';
  bio: string;
}

export interface FactionDef {
  id: FactionId;
  name: string;
  category: FactionCategory;
  /** Скрыта, пока игрок её не раскроет (например, глубинное государство). */
  hidden?: boolean;
  /** Регионы влияния; пустой список — общенациональная. */
  regions: RegionId[];
  summary: string;
  wants: string;
  /** Позиция на осях. */
  position: AxisVector;
  /** Насколько каждая ось важна фракции, 0..1. */
  weights: AxisVector;
  /** Предпочитаемая держава. */
  patron?: Power;
  resources: FactionResources;
  /** Самый грязный метод, на который фракция готова пойти. */
  maxMethod: Method;
  /** Метод на старте мандата (по умолчанию — торг). */
  startMethod?: Method;
  /** Кандидаты в лидеры; в партии выбирается один. */
  leaders: FactionLeader[];
  allies: FactionId[];
  rivals: FactionId[];
  /** Чем игрок может с ней работать, кроме обычных уступок. */
  levers: string[];
}

export interface FactionState {
  id: FactionId;
  leader: number; // индекс в FactionDef.leaders
  /** Отношение к игроку, -100..100. */
  attitude: number;
  /** Сила, 0..100. Растёт и падает в игре. */
  power: number;
  /** Терпение, 0..100. На нуле фракция переходит к следующему методу. */
  patience: number;
  /** Текущий метод давления. */
  method: Method;
  revealed: boolean;
  /** Личные модификаторы отношения (обещания, подачки, обиды). */
  favour: number;
  /** Игрок отдал фракции «кормушку» (см. troughs). */
  troughs: string[];
}

export interface Promise {
  id: string;
  to: FactionId;
  text: string;
  /** День, к которому надо выполнить. */
  dueDay: number;
  status: 'open' | 'kept' | 'broken';
  /** Обещание считается выполненным, когда отношение фракции достигает порога. */
  keepIf?: { faction: FactionId; minAttitude: number };
}

export interface Seed {
  id: string;
  /** Первый и последний день, в который может сработать. */
  fromDay: number;
  toDay: number;
  eventId: string;
  hint: string;
}

export type Speed = 0 | 1 | 2 | 3;

export type Origin = 'general' | 'technocrat' | 'mediator';

export interface Project {
  id: string;
  type: string;
  region: RegionId;
  startDay: number;
  doneDay: number;
  /** Доля бюджета проекта, украденная при запуске. */
  leaked: number;
}

/** Событие, собранное из шаблона: требование фракции, случайный кризис. */
export interface EventInstance {
  id: string;
  template: string;
  params: Record<string, string | number>;
}

export interface CabinetSeat {
  /** Идентификатор министра или null, если пост пуст. */
  minister: string | null;
  /** Лояльность министра вам, 0..100. Ниже 15 — прошение об отставке. */
  loyalty: number;
}

export interface WorldState {
  seed: number;
  origin: Origin;
  rngState: number;
  /** Дни с начала мандата. 0 = 1 марта 1-го года. */
  day: number;
  speed: Speed;
  /** Накопленные доли дня от реального времени. */
  dayFraction: number;
  treasury: number; // млн арданов
  legitimacy: number; // 0..100
  capital: number; // политический капитал, 0..100
  conscience: number; // скрытая шкала, 0..100
  /** Курс игрока: куда его решения сдвинули страну. */
  policy: AxisVector;
  foreign: Record<Power, number>; // поддержка держав, -100..100
  regions: Record<RegionId, Region>;
  /** Кабинет министров: пост → кто его занимает. */
  cabinet: Record<string, CabinetSeat>;
  /** Батальоны в резерве, не приписанные к регионам. */
  reserve: number;
  projects: Project[];
  factions: Record<FactionId, FactionState>;
  promises: Promise[];
  seeds: Seed[];
  flags: Record<string, number | boolean | string>;
  /** Событие, ожидающее решения. Пока оно есть, время стоит. */
  pendingEvent: string | null;
  /** Шаблонные события, которые уже возникли в партии. */
  instances: Record<string, EventInstance>;
  /** День последнего события любого вида. */
  lastEventDay: number;
  /** Ключ → день, раньше которого повторять нельзя (карты кризисов, требования фракций). */
  cooldowns: Record<string, number>;
  /** Последние сообщения для ленты. */
  log: LogEntry[];
  /** Сработавшие события и день срабатывания. */
  firedEvents: Record<string, number>;
  outcome: Outcome | null;
}

export interface LogEntry {
  day: number;
  text: string;
  tone: 'neutral' | 'good' | 'bad';
}

export interface Outcome {
  id: string;
  title: string;
  text: string;
}
