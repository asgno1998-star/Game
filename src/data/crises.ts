import type { Effect } from '../sim/effects';
import type { EventTemplate, GameEvent } from '../sim/events';
import { METHODS, type WorldState } from '../sim/types';
import { FACTION_BY_ID, FACTIONS } from './factions';

/**
 * Колода случайных кризисов. Вес карты зависит от состояния мира: теракты
 * случаются там, где есть террор, погромы — когда «Авангард» на улицах.
 * Карта после розыгрыша уходит в перерыв (cooldown).
 */
export interface CrisisCard extends EventTemplate {
  weight: (w: WorldState) => number;
  /** Выбрать параметры. null — карта сейчас неуместна. */
  roll: (w: WorldState, rand: () => number) => Record<string, string | number> | null;
  cooldown: number;
}

const atLeast = (w: WorldState, id: string, method: (typeof METHODS)[number]): boolean =>
  METHODS.indexOf(w.factions[id]!.method) >= METHODS.indexOf(method);

function pick<T>(items: T[], rand: () => number): T | undefined {
  return items[Math.floor(rand() * items.length)];
}

function regionName(w: WorldState, id: string | number): string {
  return w.regions[String(id)]?.name ?? String(id);
}

const terrorists = (w: WorldState) =>
  FACTIONS.filter((f) => w.factions[f.id]!.method === 'terror' && w.factions[f.id]!.power > 10);

export const CRISES: CrisisCard[] = [
  {
    id: 'terror_attack',
    cooldown: 60,
    weight: (w) => terrorists(w).length * 2.5,
    roll: (w, rand) => {
      const def = pick(terrorists(w), rand);
      if (!def) return null;
      const region = pick(def.regions.length ? def.regions : ['capital'], rand)!;
      return { faction: def.id, region };
    },
    build(w, p): GameEvent {
      const def = FACTION_BY_ID[String(p.faction)]!;
      const region = String(p.region);
      const known = w.factions[def.id]!.revealed;
      const culprit = known ? def.name : 'неизвестная группа';
      const radicals = FACTIONS.filter((f) => f.category === 'radical' && f.id !== def.id && w.factions[f.id]!.revealed);
      const scapegoat = radicals.find((f) => def.rivals.includes(f.id)) ?? radicals[0];
      return {
        id: 'terror_attack',
        kind: 'crisis',
        title: 'Взрыв',
        speaker: 'Дежурный СГБ, 04:12',
        text:
          `Взрыв у здания администрации в регионе «${regionName(w, region)}». Девятнадцать погибших, из них трое детей — ` +
          `автобус стоял на остановке. Ответственность взяла на себя ${culprit}. ` +
          'Телеканалы уже в прямом эфире. Генштаб ждёт приказа, Корпус — разрешения.',
        choices: [
          {
            text: 'Чрезвычайное положение в регионе.',
            hint: 'Контроль растёт, обида тоже. Студенты и доноры недовольны',
            capital: 8,
            effects: [
              { kind: 'region', region, stat: 'control', delta: 12 },
              { kind: 'region', region, stat: 'grievance', delta: 8 },
              { kind: 'policy', axis: 'order', delta: 6 },
              { kind: 'faction', faction: 'students', favour: -5 },
              { kind: 'global', stat: 'legitimacy', delta: 2 },
            ],
            result: 'Блокпосты на каждом перекрёстке. Люди благодарят солдат и ненавидят проверки.',
          },
          {
            text: `Ответный удар по ${known ? 'фракции' : 'исполнителям'}: СГБ, без суда.`,
            hint: 'Тяжёлое решение. Фракция ослабнет, СГБ усилится',
            effects: [
              { kind: 'faction', faction: def.id, power: -18, favour: -15 },
              { kind: 'faction', faction: 'sgb', power: 5, favour: 5 },
              { kind: 'region', region, stat: 'grievance', delta: 6 },
              { kind: 'global', stat: 'conscience', delta: -8 },
              { kind: 'reveal', faction: def.id },
            ],
            result: 'Через неделю в сводке четырнадцать фамилий. Мор говорит, что «половина из них точно были причастны».',
          },
          {
            text: 'Траур, расследование и никаких силовых мер.',
            hint: 'Генштаб и «Авангард» назовут это слабостью',
            effects: [
              { kind: 'faction', faction: 'general_staff', favour: -6 },
              { kind: 'faction', faction: 'nationalists', favour: -6, patience: -15 },
              { kind: 'region', region, stat: 'stability', delta: -6 },
              { kind: 'global', stat: 'conscience', delta: 3 },
            ],
            result: 'Вы стоите у остановки без охраны. Кадр становится символом года — для одних мужества, для других бессилия.',
          },
          ...(scapegoat
            ? [
                {
                  text: `Обвинить ${scapegoat.name}.`,
                  hint: 'Тяжёлое решение. Удобный враг вместо настоящего',
                  effects: [
                    { kind: 'faction', faction: scapegoat.id, favour: -20, patience: -25 },
                    { kind: 'faction', faction: 'nationalists', favour: 6 },
                    { kind: 'global', stat: 'conscience', delta: -12 },
                  ] as Effect[],
                  result: `Эфиры показывают «связи ${scapegoat.name}». Настоящие исполнители смотрят те же эфиры.`,
                },
              ]
            : []),
        ],
      };
    },
  },
  {
    id: 'metal_prices',
    cooldown: 150,
    weight: () => 0.8,
    roll: (_w, rand) => ({ up: rand() < 0.5 ? 1 : 0 }),
    build(_w, p): GameEvent {
      const up = p.up === 1;
      return {
        id: 'metal_prices',
        kind: 'council',
        title: up ? 'Металл дорожает' : 'Металл дешевеет',
        speaker: 'Лида Арно, министр финансов',
        text: up
          ? 'Цены на металл на мировых биржах выросли на треть. «Пятёрка» получит сверхприбыль. Вопрос в том, кто ещё.'
          : 'Цены на металл упали на треть. Заводы Криворечья в убытке, «пятёрка» уже готовит сокращения. Казна потеряет экспортные пошлины.',
        choices: up
          ? [
              {
                text: 'Повысить экспортную пошлину. Деньги — в казну.',
                hint: 'Олигархи недовольны',
                effects: [
                  { kind: 'global', stat: 'treasury', delta: 180 },
                  { kind: 'faction', faction: 'oligarchs', favour: -10 },
                ],
                result: 'Казна пополняется. Крамер называет это «грабежом» в эфире Ставра.',
              },
              {
                text: 'Фонд Криворечья: зарплаты и ремонт шахт.',
                hint: 'Профсоюзы довольны, олигархи — нет',
                effects: [
                  { kind: 'global', stat: 'treasury', delta: 60 },
                  { kind: 'region', region: 'krivorechye', stat: 'prosperity', delta: 8 },
                  { kind: 'faction', faction: 'unions', favour: 10 },
                  { kind: 'faction', faction: 'oligarchs', favour: -6 },
                ],
                result: 'Впервые за десять лет в шахтёрских городках ремонтируют школы.',
              },
              {
                text: 'Не трогать. Пусть бизнес заработает.',
                hint: 'Профсоюзы запомнят',
                effects: [
                  { kind: 'faction', faction: 'oligarchs', favour: 10 },
                  { kind: 'faction', faction: 'unions', favour: -6 },
                  { kind: 'policy', axis: 'market', delta: 5 },
                ],
                result: 'Яхты «пятёрки» заходят в Соль одна за другой.',
              },
            ]
          : [
              {
                text: 'Субсидировать заводы.',
                treasury: 150,
                hint: 'Дорого',
                effects: [
                  { kind: 'region', region: 'krivorechye', stat: 'stability', delta: 5 },
                  { kind: 'faction', faction: 'unions', favour: 6 },
                  { kind: 'faction', faction: 'oligarchs', favour: 6 },
                ],
                result: 'Домны работают. Деньги, как выясняется позже, ушли в основном на дивиденды.',
              },
              {
                text: 'Разрешить сокращения.',
                hint: 'Безработица в Криворечье. «Красный рассвет» получит людей',
                effects: [
                  { kind: 'global', stat: 'treasury', delta: -60 },
                  { kind: 'region', region: 'krivorechye', stat: 'prosperity', delta: -10 },
                  { kind: 'region', region: 'krivorechye', stat: 'grievance', delta: 6 },
                  { kind: 'faction', faction: 'unions', favour: -12, patience: -15 },
                  { kind: 'faction', faction: 'red_dawn', power: 6 },
                ],
                result: 'Сорок тысяч человек получают уведомления. Листовки «Красного рассвета» появляются в каждом подъезде.',
              },
              {
                text: 'Национализировать два убыточных завода.',
                capital: 15,
                hint: '«Пятёрка» и банкиры в ярости',
                effects: [
                  { kind: 'policy', axis: 'market', delta: -12 },
                  { kind: 'global', stat: 'treasury', delta: -80 },
                  { kind: 'faction', faction: 'oligarchs', favour: -18 },
                  { kind: 'faction', faction: 'bankers', favour: -8 },
                  { kind: 'faction', faction: 'unions', favour: 14 },
                  { kind: 'faction', faction: 'red_dawn', favour: 8 },
                ],
                result: 'Над проходной «Северстали» снова государственный флаг. Харт улетает в Ольсбург с юристами.',
              },
            ],
      };
    },
  },
  {
    id: 'flood',
    cooldown: 200,
    weight: () => 0.5,
    roll: (_w, rand) => ({ region: pick(['steppe', 'primorye', 'krivorechye'], rand)! }),
    build(w, p): GameEvent {
      const region = String(p.region);
      return {
        id: 'flood',
        kind: 'crisis',
        title: 'Наводнение',
        speaker: 'Министерство чрезвычайных ситуаций',
        text: `Дамбу прорвало после трёх суток ливней. Регион «${regionName(w, region)}»: двенадцать сёл под водой, тысячи без крова. Губернатор просит денег. Армия — приказа.`,
        choices: [
          {
            text: 'Армия и инженерные части. Немедленно.',
            treasury: 60,
            hint: 'Дорого, но люди увидят государство',
            effects: [
              { kind: 'region', region, stat: 'support', delta: 10 },
              { kind: 'region', region, stat: 'stability', delta: 5 },
              { kind: 'faction', faction: 'general_staff', favour: 4 },
            ],
            result: 'Солдаты на лодках вывозят стариков с крыш. Эти кадры работают лучше любой агитации.',
          },
          {
            text: 'Выделить деньги губернатору.',
            treasury: 40,
            hint: 'Половину разворуют',
            effects: [
              { kind: 'region', region, stat: 'corruption', delta: 6 },
              { kind: 'region', region, stat: 'support', delta: 2 },
              { kind: 'faction', faction: 'regional_clans', favour: 8 },
            ],
            result: 'Новые дома для пострадавших строит фирма жены губернатора. Строит медленно.',
          },
          {
            text: 'Пусть справляются сами: денег нет.',
            hint: 'Обида и бедность',
            effects: [
              { kind: 'region', region, stat: 'prosperity', delta: -10 },
              { kind: 'region', region, stat: 'grievance', delta: 8 },
              { kind: 'faction', faction: 'last_light', power: 4 },
            ],
            result: 'Вместо государства в сёла приходят проповедники «Последнего света» — с хлебом.',
          },
        ],
      };
    },
  },
  {
    id: 'camp_epidemic',
    cooldown: 240,
    weight: (w) => (w.regions.tal!.prosperity < 30 ? 1 : 0.2),
    roll: () => ({}),
    build(): GameEvent {
      return {
        id: 'camp_epidemic',
        kind: 'crisis',
        title: 'Эпидемия в лагерях',
        speaker: 'Злата Мирош, комендант лагеря «Тальский-3»',
        text:
          'Дизентерия в лагерях беженцев Тальской долины. За неделю — сорок умерших, половина дети. ' +
          '«Нам не нужны речи. Нам нужны врачи, хлорка и вода. Или хотя бы честно скажите, что нас списали».',
        choices: [
          {
            text: 'Полевые госпитали и водопровод.',
            treasury: 80,
            hint: 'Дорого',
            effects: [
              { kind: 'faction', faction: 'refugees', favour: 15 },
              { kind: 'region', region: 'tal', stat: 'support', delta: 8 },
              { kind: 'region', region: 'tal', stat: 'grievance', delta: -4 },
            ],
            result: 'Через три недели эпидемия идёт на спад. Мирош впервые жмёт вам руку.',
          },
          {
            text: 'Карантин силами Корпуса: никто не выходит из лагерей.',
            hint: 'Тяжёлое решение. Болезнь не уйдёт из страны, люди останутся внутри',
            effects: [
              { kind: 'region', region: 'tal', stat: 'control', delta: 6 },
              { kind: 'region', region: 'tal', stat: 'grievance', delta: 12 },
              { kind: 'faction', faction: 'refugees', favour: -20 },
              { kind: 'global', stat: 'conscience', delta: -10 },
            ],
            result: 'Колючая проволока вокруг лагеря. Умирать там продолжают — просто этого больше не видно.',
          },
          {
            text: 'Пустить обновленцев и благотворителей Ольсбурга.',
            hint: 'Синод и СГБ недовольны',
            effects: [
              { kind: 'faction', faction: 'renovators', favour: 10, power: 6 },
              { kind: 'faction', faction: 'synod', favour: -6 },
              { kind: 'faction', faction: 'olsburg_network', power: 5 },
              { kind: 'foreign', power: 'olsburg', delta: 6 },
              { kind: 'region', region: 'tal', stat: 'support', delta: 4 },
            ],
            result: 'Отец Мартин и врачи Ольсбурга работают в одной палатке. Мор заводит на обоих папки.',
          },
        ],
      };
    },
  },
  {
    id: 'assassination',
    cooldown: 180,
    weight: (w) =>
      FACTIONS.filter((f) => atLeast(w, f.id, 'terror') && w.factions[f.id]!.attitude < -40).length * 1.2,
    roll: (w, rand) => {
      const def = pick(
        FACTIONS.filter((f) => atLeast(w, f.id, 'terror') && w.factions[f.id]!.attitude < -40),
        rand,
      );
      return def ? { faction: def.id } : null;
    },
    build(w, p): GameEvent {
      const def = FACTION_BY_ID[String(p.faction)]!;
      const known = w.factions[def.id]!.revealed;
      return {
        id: 'assassination',
        kind: 'personal',
        title: 'Покушение',
        speaker: 'Начальник вашей охраны',
        text:
          'Снайпер стрелял по кортежу на мосту. Вы живы: пуля прошла через стекло в двадцати сантиметрах. ' +
          `Водитель погиб. ${known ? `Следы ведут к фракции «${def.name}».` : 'Кто стоит за покушением — неизвестно.'} ` +
          'Дома вас ждут жена и дочь. Они видели новости раньше, чем вы успели позвонить.',
        choices: [
          {
            text: 'Чрезвычайное положение по всей стране.',
            capital: 10,
            hint: 'Тяжёлое решение. Курс резко к порядку. Студенты и пресса против',
            effects: [
              { kind: 'policy', axis: 'order', delta: 15 },
              { kind: 'region', region: 'all', stat: 'control', delta: 6 },
              { kind: 'region', region: 'all', stat: 'grievance', delta: 4 },
              { kind: 'faction', faction: 'students', favour: -12 },
              { kind: 'faction', faction: 'journalists', favour: -12 },
              { kind: 'faction', faction: def.id, power: -10 },
              { kind: 'global', stat: 'conscience', delta: -6 },
            ],
            result: 'Комендантский час, военные патрули, закрытые сайты. Страна стала тише. Вы не уверены, что безопаснее.',
          },
          {
            text: 'Чистка охраны: стреляли слишком точно для чужих.',
            capital: 6,
            hint: 'СГБ обидится',
            effects: [
              { kind: 'faction', faction: 'sgb', favour: -8 },
              { kind: 'reveal', faction: def.id },
              { kind: 'region', region: 'capital', stat: 'intel', delta: 10 },
            ],
            result: `Двое из охраны исчезают до допроса. Третий успевает назвать: «${def.name}».`,
          },
          {
            text: 'Выйти к людям на следующий день. Без бронежилета.',
            hint: 'Легитимность. Риск',
            effects: [
              { kind: 'global', stat: 'legitimacy', delta: 6 },
              { kind: 'global', stat: 'conscience', delta: 4 },
              { kind: 'faction', faction: def.id, patience: -10 },
            ],
            result: 'Толпа на площади скандирует ваше имя. Жена не разговаривает с вами неделю.',
          },
        ],
      };
    },
  },
  {
    id: 'olsburg_loan',
    cooldown: 240,
    weight: (w) => (w.treasury < 150 ? 2.5 : 0.2),
    roll: () => ({}),
    build(): GameEvent {
      return {
        id: 'olsburg_loan',
        kind: 'meeting',
        title: 'Кредит с условиями',
        speaker: 'Посол Хенрик ван Доль',
        text:
          'Ван Доль кладёт на стол два документа. «Триста миллионов. Условия стандартные: приватизация, независимый суд, ' +
          'парламентский контроль над СГБ. Второй документ — от тианийцев, я знаю, что они тоже приходили. Выбирайте, с кем будет ваша страна».',
        choices: [
          {
            text: 'Принять условия Ольсбурга.',
            hint: 'Курс к рынку и свободе. СГБ, Генштаб и профсоюзы недовольны',
            effects: [
              { kind: 'global', stat: 'treasury', delta: 300 },
              { kind: 'policy', axis: 'market', delta: 10 },
              { kind: 'policy', axis: 'order', delta: -10 },
              { kind: 'foreign', power: 'olsburg', delta: 15 },
              { kind: 'faction', faction: 'sgb', favour: -10 },
              { kind: 'faction', faction: 'unions', favour: -6 },
            ],
            result: 'Деньги приходят через месяц. Советники Ольсбурга — через неделю.',
          },
          {
            text: 'Взять у Тиании: деньги без условий, но с концессией на ГЭС Кряжа.',
            hint: 'Кряж и «Авангард» против. Чужая ГЭС на 49 лет',
            effects: [
              { kind: 'global', stat: 'treasury', delta: 220 },
              { kind: 'trough', faction: 'tianian_concessions', trough: 'ГЭС Кряжа' },
              { kind: 'foreign', power: 'tiania', delta: 15 },
              { kind: 'foreign', power: 'olsburg', delta: -10 },
              { kind: 'faction', faction: 'kryazh_council', favour: -10 },
              { kind: 'faction', faction: 'nationalists', favour: -8 },
            ],
            result: 'Тианийские инженеры приезжают на перевал с охраной «Гранита». Горцы смотрят на них со склонов.',
          },
          {
            text: 'Отказаться от обоих.',
            hint: 'Денег не будет',
            effects: [
              { kind: 'global', stat: 'legitimacy', delta: 2 },
              { kind: 'faction', faction: 'nationalists', favour: 5 },
            ],
            result: '«Суверенитет — дорогая вещь», — говорит ван Доль и уходит без обиды. Обижаться будет Арно.',
          },
        ],
      };
    },
  },
  {
    id: 'pogrom',
    cooldown: 150,
    weight: (w) => (atLeast(w, 'nationalists', 'violence') ? 3 : atLeast(w, 'nationalists', 'protest') ? 0.3 : 0),
    roll: () => ({}),
    build(w): GameEvent {
      const leader = FACTION_BY_ID.nationalists!.leaders[w.factions.nationalists!.leader]!;
      return {
        id: 'pogrom',
        kind: 'crisis',
        title: 'Погром',
        speaker: 'Полковник Ян Бурса, Корпус охраны порядка',
        text:
          'Факельное шествие «Авангарда» свернуло в кряжский квартал Ардана. Горят лавки и машины, ' +
          'избиты десятки людей, один убит. Корпус стоит в оцеплении и ждёт приказа. ' +
          `«Если разгоним — "Авангард" и ультрас пойдут на нас. Если нет — к утру будут трупы», — говорит Бурса. ${leader.name} выступает в прямом эфире.`,
        choices: [
          {
            text: 'Разогнать. Жёстко.',
            hint: '«Авангард», ультрас и часть Генштаба станут врагами',
            effects: [
              { kind: 'faction', faction: 'nationalists', favour: -15, power: -8 },
              { kind: 'faction', faction: 'ultras', favour: -10 },
              { kind: 'faction', faction: 'general_staff', favour: -4 },
              { kind: 'faction', faction: 'kryazh_council', favour: 8 },
              { kind: 'faction', faction: 'kryazh_faith', favour: 8 },
              { kind: 'region', region: 'kryazh', stat: 'grievance', delta: -3 },
            ],
            result: 'Водомёты, дубинки, сто двадцать задержанных. В горах впервые говорят, что столица «не вся против нас».',
          },
          {
            text: 'Не вмешиваться.',
            hint: 'Тяжёлое решение. Кряж этого не забудет',
            effects: [
              { kind: 'region', region: 'kryazh', stat: 'grievance', delta: 15 },
              { kind: 'faction', faction: 'kryazh_council', favour: -12, patience: -25 },
              { kind: 'faction', faction: 'nationalists', favour: 8, power: 6 },
              { kind: 'global', stat: 'conscience', delta: -15 },
            ],
            result: 'Утром в квартале семь трупов. Вечером в горах уходят из сёл молодые мужчины.',
          },
          {
            text: `Арестовать ${leader.name} как организатора.`,
            capital: 12,
            hint: 'Мученик для своих. Генштаб недоволен',
            effects: [
              { kind: 'faction', faction: 'nationalists', power: -15, favour: -20 },
              { kind: 'leader', faction: 'nationalists' },
              { kind: 'faction', faction: 'general_staff', favour: -6 },
              { kind: 'faction', faction: 'kryazh_council', favour: 10 },
            ],
            result: 'Арест показывают в прямом эфире. «Авангард» выбирает нового вождя за одну ночь.',
          },
        ],
      };
    },
  },
  {
    id: 'border_incident',
    cooldown: 200,
    weight: (w) => (w.foreign.khadar < 0 ? 0.9 : 0.3),
    roll: () => ({}),
    build(): GameEvent {
      return {
        id: 'border_incident',
        kind: 'crisis',
        title: 'Перестрелка на границе',
        speaker: 'Генерал Арвид Вейс',
        text:
          'Хадарский патруль перешёл границу у перевала Хаст и обстрелял заставу. Двое пограничников убиты. ' +
          'В Хадаре говорят о «преследовании контрабандистов». Вейс уверен: они проверяют, ответите ли вы.',
        choices: [
          {
            text: 'Ответный удар по их позиции.',
            treasury: 30,
            hint: 'Генштаб доволен. Хадар — враг. Риск эскалации',
            effects: [
              { kind: 'faction', faction: 'general_staff', favour: 10 },
              { kind: 'faction', faction: 'nationalists', favour: 6 },
              { kind: 'foreign', power: 'khadar', delta: -20 },
              { kind: 'faction', faction: 'khadar_intel', patience: -20 },
            ],
            result: 'Две хадарские машины горят на склоне. В Хадаре объявляют траур и закрывают торговлю.',
          },
          {
            text: 'Дипломатическая нота и переговоры.',
            hint: 'Генштаб назовёт это трусостью',
            effects: [
              { kind: 'faction', faction: 'general_staff', favour: -6 },
              { kind: 'foreign', power: 'khadar', delta: 5 },
            ],
            result: 'Хадар выражает «сожаление». Через месяц патруль переходит границу снова.',
          },
          {
            text: 'Тайный канал: что вам нужно на самом деле?',
            capital: 6,
            hint: 'Вы узнаете больше, чем хотели',
            effects: [
              { kind: 'reveal', faction: 'khadar_intel' },
              { kind: 'foreign', power: 'khadar', delta: 8 },
              { kind: 'region', region: 'kryazh', stat: 'intel', delta: 12 },
            ],
            result: 'Резидент «Сокол» приходит на встречу сам. Хадару нужен Кряж — не захватить, а держать на поводке.',
          },
        ],
      };
    },
  },
  {
    id: 'convoy_lost',
    cooldown: 150,
    weight: (w) => Object.values(w.regions).filter((r) => r.corruption > 60 && r.control < 70).length * 0.5,
    roll: (w, rand) => {
      const region = pick(
        Object.values(w.regions).filter((r) => r.corruption > 60 && r.control < 70),
        rand,
      );
      return region ? { region: region.id } : null;
    },
    build(w, p): GameEvent {
      const region = String(p.region);
      return {
        id: 'convoy_lost',
        kind: 'council',
        title: 'Пропавший конвой',
        speaker: 'Лида Арно, министр финансов',
        text: `Сорок грузовиков с гуманитарной помощью Ольсбурга исчезли по дороге в регион «${regionName(w, region)}». Водители нашлись. Грузовики — нет. Мука уже продаётся на рынках.`,
        choices: [
          {
            text: 'Найти и наказать. Невзирая на лица.',
            capital: 8,
            hint: 'Губернаторские кланы ответят',
            effects: [
              { kind: 'region', region, stat: 'corruption', delta: -8 },
              { kind: 'faction', faction: 'regional_clans', favour: -10 },
              { kind: 'foreign', power: 'olsburg', delta: 6 },
            ],
            result: 'Арестован заместитель губернатора. Губернатор лично выражает вам благодарность за «наведение порядка».',
          },
          {
            text: 'Охрану конвоев — ЧВК «Гранит».',
            treasury: 40,
            hint: 'Наёмники с правом стрелять',
            effects: [
              { kind: 'faction', faction: 'granit_pmc', favour: 10, power: 5 },
              { kind: 'region', region, stat: 'control', delta: 4 },
              { kind: 'region', region, stat: 'grievance', delta: 4 },
            ],
            result: 'Конвои больше не пропадают. Зато пропадают люди, которые подходят к ним слишком близко.',
          },
          {
            text: 'Списать как потери. Ольсбургу не сообщать.',
            hint: 'Если узнают — скандал',
            effects: [
              { kind: 'region', region, stat: 'corruption', delta: 5 },
              { kind: 'faction', faction: 'regional_clans', favour: 5 },
              { kind: 'global', stat: 'conscience', delta: -4 },
            ],
            result: 'В отчёте — «естественная убыль». В Ольсбурге отчёты читают внимательно.',
          },
        ],
      };
    },
  },
  {
    id: 'kompromat',
    cooldown: 200,
    weight: (w) =>
      (w.factions.sgb!.attitude < -20 ? 1 : 0) + (w.factions.deep_state!.attitude < -20 ? 1.5 : 0) +
      (w.factions.media_house!.attitude < -20 ? 0.8 : 0),
    roll: (w) => {
      const source = ['deep_state', 'sgb', 'media_house'].sort(
        (a, b) => w.factions[a]!.attitude - w.factions[b]!.attitude,
      )[0]!;
      return { source };
    },
    build(w, p): GameEvent {
      const source = String(p.source);
      const sourceKnown = w.factions[source]!.revealed;
      const sourceName = sourceKnown ? FACTION_BY_ID[source]!.name : 'неизвестный источник';
      const dirty = w.flags.mor_folder || w.flags.brother_port || w.flags.brother_ransom;
      return {
        id: 'kompromat',
        kind: 'crisis',
        title: 'Папка',
        speaker: 'Вера Скоринская',
        text:
          'Утром на всех каналах Ставра — документы. ' +
          (dirty
            ? 'Настоящие: то, о чём вы надеялись, что никто не узнает. '
            : 'Фальшивые, но сделанные хорошо: счета в Хадаре, переписка с Ташем. ') +
          `По словам Скоринской, утечку организовал ${sourceName}. «Решайте быстро, господин президент. Через час это будет правдой для половины страны».`,
        choices: [
          {
            text: dirty ? 'Признать и извиниться.' : 'Опровергнуть и показать доказательства.',
            capital: 8,
            hint: dirty ? 'Легитимность упадёт, но история закончится' : 'Займёт время',
            effects: dirty
              ? [
                  { kind: 'global', stat: 'legitimacy', delta: -8 },
                  { kind: 'global', stat: 'conscience', delta: 8 },
                ]
              : [
                  { kind: 'global', stat: 'legitimacy', delta: -2 },
                  { kind: 'faction', faction: 'journalists', favour: 5 },
                ],
            result: dirty
              ? 'Вы говорите это в прямом эфире. Рейтинг падает. Страна, как ни странно, слушает.'
              : 'Независимые журналисты разбирают подделку по буквам. Половина страны всё равно верит первой версии.',
          },
          {
            text: 'Объявить провокацией Хадара и закрыть каналы Ставра.',
            capital: 10,
            hint: 'Тяжёлое решение. Свобода прессы. Пропаганда ослепит и вас',
            effects: [
              { kind: 'faction', faction: 'media_house', favour: -20, power: -10 },
              { kind: 'region', region: 'all', stat: 'intel', delta: -8 },
              { kind: 'policy', axis: 'order', delta: 8 },
              { kind: 'foreign', power: 'olsburg', delta: -8 },
              { kind: 'global', stat: 'conscience', delta: -8 },
            ],
            result: 'Экраны гаснут на два канала. Вместо них — государственные новости, которые вы теперь смотрите сами.',
          },
          {
            text: `Договориться с источником: молчание за уступку.`,
            hint: 'Они получат на вас ещё одну папку',
            effects: [
              { kind: 'faction', faction: source, favour: 15, power: 5 },
              { kind: 'flag', key: `folder_${source}`, value: true },
              { kind: 'global', stat: 'conscience', delta: -6 },
            ],
            result: 'К вечеру каналы переключаются на погоду. Вы знаете, что это не последний вечер такого рода.',
          },
        ],
      };
    },
  },
];

export const CRISIS_BY_ID: Record<string, CrisisCard> = Object.fromEntries(CRISES.map((c) => [c.id, c]));
