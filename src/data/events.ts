import type { GameEvent } from '../sim/events';
import { DAYS_PER_YEAR } from '../sim/calendar';

const after = (day: number) => (w: { day: number }) => w.day >= day;

/**
 * События Акта I (вертикальный срез). Тексты — черновые, под озвучку
 * будут вычитаны. Тяжёлые варианты помечены в hint.
 */
export const EVENTS: GameEvent[] = [
  {
    id: 'inauguration',
    kind: 'council',
    title: 'Присяга',
    speaker: 'Вера Скоринская, руководитель администрации',
    text:
      'Через десять минут вы выйдете на балкон дворца. Внизу сорок тысяч человек и все камеры страны. ' +
      'Речь написана в трёх вариантах — спичрайтеры не смогли договориться. Генштаб смотрит. Горы смотрят. ' +
      '«Что бы вы ни сказали, господин президент, это запомнят как первое слово мира. Или последнее».',
    when: () => true,
    choices: [
      {
        text: '«Мир — это не слабость. Мы протянем руку каждому, кто сложит оружие».',
        hint: 'Недовольны: Генштаб, ветераны, «Авангард»',
        effects: [
          { kind: 'policy', axis: 'order', delta: -10 },
          { kind: 'policy', axis: 'center', delta: -10 },
          { kind: 'faction', faction: 'kryazh_council', favour: 10 },
          { kind: 'faction', faction: 'general_staff', favour: -8 },
          { kind: 'faction', faction: 'veterans', favour: -8 },
          { kind: 'foreign', power: 'olsburg', delta: 8 },
        ],
        result: 'На площади аплодируют. В первых рядах ветеранов молчат и не снимают шапок.',
      },
      {
        text: '«Порядок вернётся в каждый дом. Тот, кто поднимет оружие, будет уничтожен».',
        hint: 'Недовольны: Кряж, студенты, правозащитники',
        effects: [
          { kind: 'policy', axis: 'order', delta: 15 },
          { kind: 'policy', axis: 'center', delta: 10 },
          { kind: 'faction', faction: 'general_staff', favour: 10 },
          { kind: 'faction', faction: 'kryazh_council', favour: -10 },
          { kind: 'faction', faction: 'students', favour: -8 },
          { kind: 'region', region: 'kryazh', stat: 'grievance', delta: 5 },
        ],
        result: 'Генерал Вейс кивает впервые за утро. На Кряже в этот вечер не включают телевизоры.',
      },
      {
        text: '«Хватит воевать за чужие заводы. Хлеб, работа и земля — вот наш мир».',
        hint: 'Недовольны: «Северная пятёрка», помещики, банкиры',
        effects: [
          { kind: 'policy', axis: 'market', delta: -15 },
          { kind: 'faction', faction: 'unions', favour: 10 },
          { kind: 'faction', faction: 'peoples_front', favour: 8 },
          { kind: 'faction', faction: 'oligarchs', favour: -10 },
          { kind: 'faction', faction: 'landlords', favour: -10 },
          { kind: 'faction', faction: 'bankers', favour: -6 },
        ],
        result: 'Шахтёры Криворечья скандируют ваше имя. Крамер звонит Ставру раньше, чем вы уходите с балкона.',
      },
    ],
  },
  {
    id: 'hostages',
    kind: 'crisis',
    title: 'Заложники на перевале',
    speaker: 'Совет министров, экстренное заседание',
    text:
      'Отряд в форме Кряжского совета взял в заложники бригаду строителей дороги у перевала Хаст: ' +
      'одиннадцать арданцев и трое тианийских инженеров. Требование — освободить «Волка» Сарби.\n\n' +
      'Генерал Вейс: «Штурм. Один батальон, сутки».\n' +
      'Кассиан Мор: «Отряд не подчиняется Ташу. Это радикалы. Дайте мне неделю — Таш сам их сдаст».\n' +
      'Лида Арно: «Если погибнут тианийцы, концессия под угрозой. А это половина бюджета на дороги».',
    when: after(18),
    choices: [
      {
        text: 'Штурм.',
        hint: 'Риск жертв среди заложников. Обида Кряжа',
        effects: [
          { kind: 'region', region: 'kryazh', stat: 'control', delta: 8 },
          { kind: 'region', region: 'kryazh', stat: 'grievance', delta: 12 },
          { kind: 'faction', faction: 'general_staff', favour: 8 },
          { kind: 'faction', faction: 'kryazh_council', favour: -12 },
          { kind: 'foreign', power: 'tiania', delta: -10 },
          { kind: 'faction', faction: 'tianian_concessions', favour: -10 },
          { kind: 'flag', key: 'hostages', value: 'storm' },
          { kind: 'seed', id: 'widow', eventId: 'widow_letter', fromDays: 20, toDays: 60, hint: 'Погибших при штурме будут хоронить' },
        ],
        result:
          'Штурм длится сорок минут. Шестеро заложников погибли, двое из них — тианийцы. ' +
          'Генштаб докладывает об «успешной операции». Тианийский посол просит аудиенции.',
      },
      {
        text: 'Дать СГБ неделю.',
        hint: 'СГБ станет сильнее. Мор узнает канал к Ташу',
        effects: [
          { kind: 'faction', faction: 'sgb', power: 6, favour: 6 },
          { kind: 'faction', faction: 'kryazh_council', favour: 4 },
          { kind: 'flag', key: 'hostages', value: 'sgb' },
          { kind: 'flag', key: 'mor_knows_tash', value: true },
          { kind: 'region', region: 'kryazh', stat: 'intel', delta: 10 },
        ],
        result:
          'Через шесть дней заложников выводят к блокпосту. Живыми. Таш сдал своих радикалов — ' +
          'и теперь у Мора есть номер телефона, по которому Таш отвечает ночью.',
      },
      {
        text: 'Позвонить Ташу лично.',
        requires: (w) => w.origin === 'mediator',
        requiresLabel: 'Только для Посредника',
        hint: 'Генштаб: «президент говорит с террористами». Появится обещание',
        effects: [
          { kind: 'faction', faction: 'kryazh_council', favour: 15 },
          { kind: 'faction', faction: 'general_staff', favour: -10 },
          { kind: 'faction', faction: 'nationalists', favour: -8 },
          {
            kind: 'promise',
            id: 'kryazh_school',
            to: 'kryazh_council',
            text: 'Открыть школу на кряжском языке до зимы второго года',
            inDays: 240,
          },
          { kind: 'flag', key: 'hostages', value: 'call' },
        ],
        result:
          '«Ты обещал нам школы ещё в Тали», — говорит Таш. Вы обещаете снова, с датой. ' +
          'К утру заложники на свободе. К обеду «Авангард» выводит людей к Генштабу.',
      },
      {
        text: 'Заплатить выкуп тайно.',
        treasury: 30,
        hint: 'Совесть. Брат президента узнает',
        effects: [
          { kind: 'global', stat: 'conscience', delta: -8 },
          { kind: 'faction', faction: 'khadar_corridor', power: 5 },
          { kind: 'flag', key: 'brother_ransom', value: true },
          { kind: 'seed', id: 'brother', eventId: 'brother_knows', fromDays: 60, toDays: 150, hint: 'Ваш брат знает про выкуп' },
        ],
        result:
          'Брат предлагает «своих людей» для передачи денег. Заложники дома. ' +
          'Через месяц «Сыны перевала» покупают у Коридора две партии миномётов.',
      },
    ],
  },
  {
    id: 'customs',
    kind: 'council',
    title: 'Кому достанется порт',
    speaker: 'Лида Арно, министр финансов',
    text:
      'Таможня Соли приносит казне треть того, что могла бы. Остальное делят Сольское братство, губернатор и начальник порта. ' +
      '«Можно провести чистку — и получить войну в Приморье. Можно отдать порт тому, кто наведёт порядок. ' +
      'Это не коррупция, господин президент, это распределение кормушек. Так управляли все до вас».',
    when: after(45),
    choices: [
      {
        text: 'Отдать таможню Ада Корш: порядок в обмен на долю.',
        hint: 'Братство станет хозяином порта. Коррупция Приморья растёт',
        effects: [
          { kind: 'trough', faction: 'salt_brotherhood', trough: 'Таможня Соли' },
          { kind: 'region', region: 'primorye', stat: 'stability', delta: 12 },
          { kind: 'region', region: 'primorye', stat: 'corruption', delta: 8 },
          { kind: 'faction', faction: 'salt_brotherhood', power: 8 },
          { kind: 'global', stat: 'treasury', delta: 40 },
          { kind: 'global', stat: 'conscience', delta: -4 },
          { kind: 'foreign', power: 'olsburg', delta: -5 },
        ],
        result: 'Перестрелки в порту прекращаются за неделю. Корш присылает корзину фруктов и первый конверт.',
      },
      {
        text: 'Отдать губернаторским кланам.',
        hint: 'Кланы довольны, Братство — нет',
        effects: [
          { kind: 'trough', faction: 'regional_clans', trough: 'Таможня Соли' },
          { kind: 'faction', faction: 'salt_brotherhood', favour: -15 },
          { kind: 'region', region: 'primorye', stat: 'stability', delta: -6 },
        ],
        result: 'Губернатор благодарит лично. Ночью в порту горит склад, принадлежавший его шурину.',
      },
      {
        text: 'Концессия Тиании на 49 лет: они наведут порядок сами.',
        hint: 'Деньги сейчас — чужой порт потом. «Авангард» в ярости',
        effects: [
          { kind: 'trough', faction: 'tianian_concessions', trough: 'Таможня Соли' },
          { kind: 'global', stat: 'treasury', delta: 150 },
          { kind: 'foreign', power: 'tiania', delta: 15 },
          { kind: 'faction', faction: 'nationalists', favour: -10 },
          { kind: 'faction', faction: 'salt_brotherhood', favour: -12 },
          { kind: 'policy', axis: 'market', delta: 8 },
        ],
        result: 'Тианийский флаг поднимают над портом через месяц. «Авангард» жжёт его на площади через два.',
      },
      {
        text: 'Чистка таможни: аресты, ротация, Корпус в порт.',
        capital: 15,
        hint: 'Братство ответит. Кланы и Корпус потеряют доходы',
        effects: [
          { kind: 'region', region: 'primorye', stat: 'corruption', delta: -15 },
          { kind: 'region', region: 'primorye', stat: 'stability', delta: -15 },
          { kind: 'faction', faction: 'salt_brotherhood', favour: -25 },
          { kind: 'faction', faction: 'regional_clans', favour: -10 },
          { kind: 'faction', faction: 'order_corps', favour: -6 },
          { kind: 'foreign', power: 'olsburg', delta: 10 },
          { kind: 'global', stat: 'legitimacy', delta: 4 },
        ],
        result: 'Двадцать три ареста за ночь. На двадцать четвёртом — начальнике порта — ваш прокурор взлетает на воздух вместе с машиной.',
      },
    ],
  },
  {
    id: 'filtration',
    kind: 'meeting',
    title: 'Лагерь «Тальский-7»',
    speaker: 'Кассиан Мор, глава СГБ',
    text:
      'Мор приходит без папки, что бывает редко. «Через двенадцать дней в Таль приезжает комиссия Ольсбурга. ' +
      'В фильтрационном лагере "Тальский-7" ещё четыреста человек со времён войны. Без приговоров. ' +
      'Некоторые в таком состоянии, что показывать их нельзя. Скажите, как поступить. ' +
      'Или не говорите ничего — и я решу вопрос сам. Вы ничего не будете знать».',
    when: after(70),
    choices: [
      {
        text: 'Открыть лагерь для комиссии. Пусть видят.',
        capital: 10,
        hint: 'СГБ и Генштаб станут врагами. Правда выйдет наружу',
        effects: [
          { kind: 'foreign', power: 'olsburg', delta: 20 },
          { kind: 'faction', faction: 'sgb', favour: -20 },
          { kind: 'faction', faction: 'general_staff', favour: -12 },
          { kind: 'faction', faction: 'deep_state', favour: -15 },
          { kind: 'faction', faction: 'human_rights', favour: 20 },
          { kind: 'faction', faction: 'kryazh_council', favour: 10 },
          { kind: 'region', region: 'tal', stat: 'grievance', delta: -8 },
          { kind: 'global', stat: 'conscience', delta: 10 },
          { kind: 'flag', key: 'camp', value: 'opened' },
        ],
        result:
          'Кадры из лагеря облетают мир. Ольсбург объявляет кредит. ' +
          'Мор подаёт в отставку — вы её не принимаете. Он остаётся. Это хуже.',
      },
      {
        text: 'Перевезти заключённых в другие места. Тихо.',
        hint: 'Шанс утечки. Совесть',
        effects: [
          { kind: 'global', stat: 'conscience', delta: -10 },
          { kind: 'faction', faction: 'sgb', favour: 6 },
          { kind: 'flag', key: 'camp', value: 'moved' },
          { kind: 'seed', id: 'camp_leak', eventId: 'camp_leak', fromDays: 40, toDays: 160, hint: 'Конвой видели водители' },
        ],
        result: 'Комиссия находит пустые бараки и свежую краску. Посол ван Доль долго смотрит вам в глаза.',
      },
      {
        text: 'Промолчать. Пусть Мор «решит вопрос».',
        hint: 'Тяжёлое решение. Мор получит на вас папку',
        effects: [
          { kind: 'global', stat: 'conscience', delta: -30 },
          { kind: 'faction', faction: 'sgb', favour: 12, power: 8 },
          { kind: 'faction', faction: 'deep_state', favour: 10 },
          { kind: 'flag', key: 'camp', value: 'erased' },
          { kind: 'flag', key: 'mor_folder', value: true },
          { kind: 'seed', id: 'grave', eventId: 'mass_grave', fromDays: 120, toDays: 300, hint: 'Земля в Тали помнит' },
        ],
        result:
          'Через двенадцать дней лагеря «Тальский-7» не существует. В документах — тоже. ' +
          'Мор больше никогда не упоминает о нём. Но вы знаете, что у него есть папка. С вашим молчанием внутри.',
      },
      {
        text: 'Освободить всех по амнистии до приезда комиссии.',
        capital: 8,
        hint: 'Ветераны и «Авангард» в ярости. Среди освобождённых есть боевики',
        effects: [
          { kind: 'faction', faction: 'kryazh_council', favour: 12, power: 4 },
          { kind: 'faction', faction: 'veterans', favour: -15 },
          { kind: 'faction', faction: 'nationalists', favour: -12 },
          { kind: 'faction', faction: 'refugees', favour: 6 },
          { kind: 'region', region: 'tal', stat: 'grievance', delta: -6 },
          { kind: 'foreign', power: 'olsburg', delta: 8 },
          { kind: 'flag', key: 'camp', value: 'amnesty' },
        ],
        result: 'Четыреста человек выходят за ворота. Семьдесят из них к осени снова в горах.',
      },
    ],
  },
  {
    id: 'strike',
    kind: 'crisis',
    title: 'Всеобщая стачка',
    speaker: 'Нина Горяева, профсоюз горняков',
    text:
      'Криворечье стоит. Домны гасят впервые за тридцать лет. Горяева приезжает сама, в рабочей куртке: ' +
      '«Зарплату не платят пятый месяц. "Пятёрка" выводит деньги в Ольсбург, а людей охраняет "Гранит". ' +
      'Мы не просим революции. Мы просим зарплату. Пока просим».',
    when: (w) => w.day >= 100 && (w.factions.unions?.attitude ?? 0) < 15,
    choices: [
      {
        text: 'Заставить «пятёрку» заплатить: налог на сверхприбыль.',
        capital: 12,
        hint: 'Олигархи и банкиры ответят',
        effects: [
          { kind: 'faction', faction: 'unions', favour: 15 },
          { kind: 'faction', faction: 'oligarchs', favour: -18 },
          { kind: 'faction', faction: 'bankers', favour: -8 },
          { kind: 'policy', axis: 'market', delta: -10 },
          { kind: 'global', stat: 'treasury', delta: 60 },
          { kind: 'region', region: 'krivorechye', stat: 'stability', delta: 10 },
        ],
        result: 'Домны зажигают снова. Крамер переводит штаб-квартиру в Ольсбург и начинает звонить генералам.',
      },
      {
        text: 'Заплатить из казны.',
        treasury: 120,
        hint: 'Дорого. Никто не проиграет — кроме бюджета',
        effects: [
          { kind: 'faction', faction: 'unions', favour: 10 },
          { kind: 'region', region: 'krivorechye', stat: 'stability', delta: 8 },
          { kind: 'region', region: 'krivorechye', stat: 'support', delta: 5 },
        ],
        result: 'Стачка заканчивается. «Пятёрка» понимает, что можно не платить и дальше.',
      },
      {
        text: 'Разогнать. Корпус охраны порядка и жёсткая доктрина.',
        hint: 'Кровь на улицах. Обида Криворечья. «Красный рассвет» получит бойцов',
        effects: [
          { kind: 'doctrine', region: 'krivorechye', doctrine: 'harsh' },
          { kind: 'region', region: 'krivorechye', stat: 'grievance', delta: 20 },
          { kind: 'region', region: 'krivorechye', stat: 'control', delta: 10 },
          { kind: 'faction', faction: 'unions', favour: -25 },
          { kind: 'faction', faction: 'red_dawn', power: 12 },
          { kind: 'faction', faction: 'oligarchs', favour: 10 },
          { kind: 'policy', axis: 'order', delta: 10 },
          { kind: 'global', stat: 'conscience', delta: -10 },
          { kind: 'foreign', power: 'olsburg', delta: -8 },
        ],
        result: 'Восемь убитых у проходной «Криворожстали». Горяева в больнице. Жаров уходит в подполье.',
      },
      {
        text: 'Пусть «Штанга» поговорит со стачкомом.',
        hint: 'Бандиты против рабочих. Тяжёлое решение',
        effects: [
          { kind: 'faction', faction: 'krivorechye_ogp', favour: 10, power: 8 },
          { kind: 'trough', faction: 'krivorechye_ogp', trough: 'Металлолом Криворечья' },
          { kind: 'faction', faction: 'unions', favour: -30, power: -15 },
          { kind: 'region', region: 'krivorechye', stat: 'grievance', delta: 12 },
          { kind: 'global', stat: 'conscience', delta: -18 },
          { kind: 'seed', id: 'goryaeva', eventId: 'goryaeva_body', fromDays: 10, toDays: 40, hint: 'У стачкома были семьи' },
        ],
        result: 'Через три дня стачка «прекращена по просьбе трудового коллектива». Горяеву никто не видел с понедельника.',
      },
    ],
  },
  {
    id: 'seventh_directorate',
    kind: 'meeting',
    title: 'Седьмое управление',
    speaker: 'Тимур Веснин, редактор «Тальского вестника»',
    text:
      'Веснин кладёт на стол копию приказа двенадцатилетней давности. Гриф — «Седьмое управление». ' +
      'Подписи: заместитель генпрокурора, двое судей, полковник СГБ. Все трое и сейчас на своих местах. ' +
      '«Это не отдел. Это государство внутри государства. Оно решало, кого сажать, ещё при маршале. ' +
      'Я опубликую это в пятницу. Или не опубликую — если вы скажете, что сами разберётесь».',
    when: after(130),
    choices: [
      {
        text: 'Начать собственное расследование. Через доверенных людей, не через СГБ.',
        capital: 10,
        hint: 'Вы объявите войну тем, кого не видите',
        effects: [
          { kind: 'reveal', faction: 'deep_state' },
          { kind: 'faction', faction: 'deep_state', favour: -30 },
          { kind: 'faction', faction: 'journalists', favour: 15 },
          { kind: 'faction', faction: 'sgb', favour: -8 },
          { kind: 'seed', id: 'vesnin', eventId: 'vesnin_attack', fromDays: 30, toDays: 90, hint: 'Веснина пасут' },
        ],
        result: 'Вы создаёте маленькую группу из трёх человек. Через неделю один из них просит перевод в посольство.',
      },
      {
        text: 'Передать документ Мору: «разберитесь».',
        hint: 'Если Мор — часть сети, документ исчезнет',
        effects: [
          { kind: 'faction', faction: 'sgb', favour: 6 },
          { kind: 'faction', faction: 'deep_state', favour: 8 },
          { kind: 'faction', faction: 'journalists', favour: -15 },
        ],
        result: 'Мор благодарит за доверие. Через месяц Веснину аннулируют аккредитацию.',
      },
      {
        text: 'Пусть публикует. Президент не вмешивается в работу прессы.',
        hint: 'Скандал. Сеть узнает, что вы её не защитили',
        effects: [
          { kind: 'reveal', faction: 'deep_state' },
          { kind: 'faction', faction: 'deep_state', favour: -15 },
          { kind: 'faction', faction: 'students', favour: 10 },
          { kind: 'faction', faction: 'journalists', favour: 10 },
          { kind: 'global', stat: 'legitimacy', delta: 3 },
          { kind: 'policy', axis: 'order', delta: -8 },
          { kind: 'seed', id: 'vesnin', eventId: 'vesnin_attack', fromDays: 20, toDays: 60, hint: 'Веснина пасут' },
        ],
        result: 'Пятничный номер раскупают за час. Двое из трёх подписантов уходят на пенсию. Третий — нет.',
      },
      {
        text: 'Забрать документ. Поговорить с «Архивариусом» самому.',
        hint: 'Сделка с сетью: молчание за лояльность',
        effects: [
          { kind: 'reveal', faction: 'deep_state' },
          { kind: 'faction', faction: 'deep_state', favour: 25 },
          { kind: 'faction', faction: 'journalists', favour: -20 },
          { kind: 'global', stat: 'conscience', delta: -12 },
          { kind: 'flag', key: 'pact_archivist', value: true },
        ],
        result:
          'Встреча проходит в пустом зале филармонии. Голос из темноты говорит: «Вы разумнее предыдущих». ' +
          'Через неделю два губернатора, мешавших вам, уходят в отставку «по здоровью».',
      },
    ],
  },
  {
    id: 'famine',
    kind: 'crisis',
    title: 'Неурожай в степи',
    speaker: 'Губернатор Пётр Сабуров',
    text:
      'Засуха и мины на полях. Степной пояс соберёт половину урожая. Хадар предлагает купить зерно по двойной цене — всё, что есть. ' +
      'Сабуров разводит руками: «Можно продать и закупить муку потом. Можно реквизировать у помещиков. ' +
      'А можно… Народный фронт ведь тоже ест. Если в сёлах Фронта не будет хлеба — весной не будет и Фронта».',
    when: after(200),
    choices: [
      {
        text: 'Продать зерно Хадару. Казне нужны деньги.',
        hint: 'Голод в степи. Фронт будет вербовать',
        effects: [
          { kind: 'global', stat: 'treasury', delta: 200 },
          { kind: 'foreign', power: 'khadar', delta: 15 },
          { kind: 'region', region: 'steppe', stat: 'prosperity', delta: -15 },
          { kind: 'region', region: 'steppe', stat: 'grievance', delta: 12 },
          { kind: 'faction', faction: 'landlords', favour: 10 },
          { kind: 'faction', faction: 'peoples_front', power: 10 },
        ],
        result: 'Эшелоны уходят на юг. Весной в каждом третьем селе нет хлеба. Во втором — нет государства.',
      },
      {
        text: 'Реквизировать зерно у помещиков и раздать сёлам.',
        capital: 12,
        hint: 'Помещики и Высокие дома в ярости',
        effects: [
          { kind: 'faction', faction: 'landlords', favour: -25 },
          { kind: 'faction', faction: 'high_houses', favour: -10 },
          { kind: 'faction', faction: 'peoples_front', favour: 12 },
          { kind: 'policy', axis: 'market', delta: -12 },
          { kind: 'region', region: 'steppe', stat: 'support', delta: 12 },
          { kind: 'region', region: 'steppe', stat: 'stability', delta: 6 },
        ],
        result: 'Армейские грузовики въезжают в имение Зарницкого. Его «стража» стреляет первой.',
      },
      {
        text: 'Раздать гуманитарку через губернатора.',
        hint: 'Половина украдут. Кланы будут довольны',
        effects: [
          { kind: 'global', stat: 'treasury', delta: -60 },
          { kind: 'faction', faction: 'regional_clans', favour: 10, power: 5 },
          { kind: 'region', region: 'steppe', stat: 'corruption', delta: 10 },
          { kind: 'region', region: 'steppe', stat: 'prosperity', delta: -5 },
        ],
        result: 'Мешки с вашим гербом продаются на хадарских рынках. До сёл доходит каждый второй.',
      },
      {
        text: 'Голод как оружие: блокировать сёла Фронта.',
        hint: 'Тяжёлое решение. Обида на поколение вперёд',
        effects: [
          { kind: 'faction', faction: 'peoples_front', power: -20, favour: -30 },
          { kind: 'region', region: 'steppe', stat: 'grievance', delta: 30 },
          { kind: 'region', region: 'steppe', stat: 'control', delta: 12 },
          { kind: 'faction', faction: 'last_light', power: 15 },
          { kind: 'faction', faction: 'renovators', favour: -20 },
          { kind: 'global', stat: 'conscience', delta: -30 },
          { kind: 'foreign', power: 'olsburg', delta: -20 },
          { kind: 'flag', key: 'hunger_blockade', value: true },
        ],
        result:
          'К марту Фронт сдаёт четыре района. В тех же районах «Последний свет» хоронит детей и собирает тысячи новых верующих.',
      },
    ],
  },

  // ─── Последствия (срабатывают только по семенам) ───────────────────────
  {
    id: 'widow_letter',
    kind: 'consequence',
    title: 'Письмо вдовы',
    speaker: 'Марта Ерш, вдова прораба',
    text:
      '«Вы, наверное, не читаете такие письма. Мой муж строил вашу дорогу. Его убили не горцы — его убили при штурме, ' +
      'я видела отчёт, мне его показал ваш же солдат. Я не прошу денег. Я прошу сказать правду на похоронах».',
    choices: [
      {
        text: 'Приехать на похороны и сказать правду.',
        capital: 6,
        hint: 'Генштаб не простит',
        effects: [
          { kind: 'faction', faction: 'general_staff', favour: -12 },
          { kind: 'global', stat: 'legitimacy', delta: 5 },
          { kind: 'global', stat: 'conscience', delta: 8 },
          { kind: 'region', region: 'kryazh', stat: 'grievance', delta: -5 },
        ],
        result: 'Вы говорите «это наша вина» перед камерами. Вейс смотрит трансляцию стоя.',
      },
      {
        text: 'Выплатить компенсацию и засекретить отчёт.',
        hint: 'Совесть',
        effects: [
          { kind: 'global', stat: 'treasury', delta: -5 },
          { kind: 'global', stat: 'conscience', delta: -6 },
        ],
        result: 'Марта Ерш получает деньги и подписку о неразглашении. Солдата, показавшего ей отчёт, переводят в Таль.',
      },
    ],
  },
  {
    id: 'brother_knows',
    kind: 'personal',
    title: 'Брат',
    speaker: 'Глеб, ваш брат',
    text:
      'Глеб заезжает на дачу в воскресенье, с вином и племянниками. За столом, между тостами, тихо: ' +
      '«Помнишь перевал? Мои люди сделали всё чисто. Теперь мне нужна лицензия на порт. Маленькая. Ты же не откажешь брату».',
    choices: [
      {
        text: 'Дать лицензию.',
        hint: 'Семья довольна. Коррупция в Приморье',
        effects: [
          { kind: 'region', region: 'primorye', stat: 'corruption', delta: 6 },
          { kind: 'global', stat: 'conscience', delta: -5 },
          { kind: 'flag', key: 'brother_port', value: true },
        ],
        result: 'Глеб обнимает вас на прощание. Через полгода его фамилию — вашу фамилию — печатает «Тальский вестник».',
      },
      {
        text: 'Отказать.',
        hint: 'Брат обидится. Он знает слишком много',
        effects: [
          { kind: 'flag', key: 'brother_angry', value: true },
          { kind: 'global', stat: 'conscience', delta: 3 },
        ],
        result: 'Глеб уезжает, не допив. Дети машут из машины. Жена спрашивает, что случилось, и вы не отвечаете.',
      },
    ],
  },
  {
    id: 'camp_leak',
    kind: 'consequence',
    title: 'Конвой',
    speaker: 'Даря Клин, «Новая Ардания»',
    text:
      'Канал Дари Клин публикует видео с телефона водителя: ночь, колонна автозаков, люди в наручниках у рва. ' +
      'Двенадцать миллионов просмотров за сутки. Студенты уже на площади. Ольсбург требует объяснений.',
    choices: [
      {
        text: 'Признать и отдать под суд исполнителей.',
        capital: 10,
        hint: 'СГБ сдаст своих — и запомнит',
        effects: [
          { kind: 'faction', faction: 'sgb', favour: -15 },
          { kind: 'faction', faction: 'students', favour: 8 },
          { kind: 'foreign', power: 'olsburg', delta: 5 },
          { kind: 'global', stat: 'legitimacy', delta: -4 },
        ],
        result: 'Под суд идут два капитана и сержант. Мор присутствует на оглашении приговора и улыбается им.',
      },
      {
        text: 'Объявить видео фальшивкой Хадара.',
        hint: 'Пропаганда: вы будете знать о настроениях меньше',
        effects: [
          { kind: 'region', region: 'all', stat: 'intel', delta: -8 },
          { kind: 'faction', faction: 'students', favour: -15 },
          { kind: 'foreign', power: 'olsburg', delta: -12 },
          { kind: 'foreign', power: 'khadar', delta: -8 },
          { kind: 'global', stat: 'conscience', delta: -8 },
        ],
        result: 'Ставровские каналы крутят «разоблачение» неделю. Половина страны верит. Вы — нет.',
      },
    ],
  },
  {
    id: 'mass_grave',
    kind: 'consequence',
    title: 'Ров под Талью',
    speaker: 'Хана Ловецкая, Комитет памяти',
    text:
      'Сапёры, разминировавшие поле под Талью, нашли ров. Четыреста тел. Свежие — не времён войны. ' +
      'Ловецкая стоит у края, в руках фотография сына. Камеры Ольсбурга уже здесь. ' +
      'Мор звонит на минуту раньше неё: «Нам надо договориться, что вы скажете».',
    choices: [
      {
        text: 'Сказать правду. Вся ответственность — на вас и на Море.',
        capital: 15,
        hint: 'Мор откроет папку. Возможен конец мандата',
        effects: [
          { kind: 'faction', faction: 'sgb', favour: -40, patience: -40 },
          { kind: 'faction', faction: 'deep_state', favour: -20 },
          { kind: 'global', stat: 'legitimacy', delta: -15 },
          { kind: 'global', stat: 'conscience', delta: 15 },
          { kind: 'foreign', power: 'olsburg', delta: -10 },
          { kind: 'faction', faction: 'human_rights', favour: 10 },
        ],
        result: 'Вы говорите это у рва. Мор публикует запись вашего молчания в тот день. Страна смотрит её дважды.',
      },
      {
        text: 'Обвинить Кряжский совет.',
        hint: 'Тяжёлое решение. Обида Кряжа, повод для войны',
        effects: [
          { kind: 'faction', faction: 'kryazh_council', favour: -35, patience: -30 },
          { kind: 'region', region: 'kryazh', stat: 'grievance', delta: 25 },
          { kind: 'faction', faction: 'nationalists', favour: 15, power: 10 },
          { kind: 'global', stat: 'conscience', delta: -25 },
          { kind: 'faction', faction: 'sgb', favour: 15 },
        ],
        result: '«Авангард» выходит с факелами в кряжский квартал Ардана той же ночью. Утром Таш перестаёт брать трубку.',
      },
    ],
  },
  {
    id: 'goryaeva_body',
    kind: 'consequence',
    title: 'Тело в отвале',
    speaker: 'Отец Мартин Солодов',
    text:
      'Нину Горяеву нашли в породном отвале шахты «Глубокая». Отец Мартин отпевал её при трёх тысячах шахтёров. ' +
      '«Все знают, кто это сделал. Все знают, кто разрешил. Я пришёл не обвинять, господин президент. Я пришёл сказать: на сороковой день они придут к вам».',
    choices: [
      {
        text: 'Арестовать «Штангу». Публично.',
        capital: 10,
        hint: 'ОПГ и «Законники» ответят',
        effects: [
          { kind: 'faction', faction: 'krivorechye_ogp', favour: -30, power: -15 },
          { kind: 'faction', faction: 'thieves_code', favour: -10 },
          { kind: 'faction', faction: 'unions', favour: 10 },
          { kind: 'region', region: 'krivorechye', stat: 'grievance', delta: -8 },
        ],
        result: '«Штанга» в наручниках на всех каналах. Через неделю в СИЗО он рассказывает следователю, кто ему звонил.',
      },
      {
        text: 'Объявить день траура и больше ничего.',
        hint: 'Шахтёры запомнят',
        effects: [
          { kind: 'region', region: 'krivorechye', stat: 'grievance', delta: 10 },
          { kind: 'faction', faction: 'red_dawn', power: 10 },
        ],
        result: 'На сороковой день в Криворечье взрывают особняк Крамера. Листовки подписаны: «За Нину».',
      },
    ],
  },
  {
    id: 'vesnin_attack',
    kind: 'consequence',
    title: 'Подъезд на Лиственной',
    speaker: 'Дежурный СГБ',
    text: 'Тимура Веснина застрелили в подъезде его дома. Камеры наблюдения во всём квартале не работали с утра.',
    choices: [
      {
        text: 'Поручить расследование своей группе, а не СГБ.',
        capital: 8,
        hint: 'Сеть почувствует угрозу',
        effects: [
          { kind: 'faction', faction: 'deep_state', favour: -10 },
          { kind: 'faction', faction: 'journalists', favour: 10 },
          { kind: 'faction', faction: 'deep_state', power: -5 },
        ],
        result: 'Ваша группа находит исполнителя за месяц. Заказчика — никогда.',
      },
      {
        text: 'Выразить соболезнования.',
        hint: 'Независимая пресса замолчит',
        effects: [
          { kind: 'faction', faction: 'journalists', favour: -15, power: -20 },
          { kind: 'region', region: 'all', stat: 'intel', delta: -6 },
        ],
        result: '«Тальский вестник» закрывается через два номера. Вы узнаёте новости из сводок Мора.',
      },
    ],
  },

  {
    id: 'act1_end',
    kind: 'council',
    title: 'Год первый',
    speaker: 'Вера Скоринская',
    text:
      'Первый год мандата позади. Скоринская кладёт на стол папку с итогами и бутылку старого коньяка — «так делали при всех президентах». ' +
      '«Вы живы, господин президент. Страна тоже. Пока этого достаточно».',
    when: (w) => w.day >= DAYS_PER_YEAR - 1,
    choices: [
      {
        text: 'Открыть папку.',
        effects: [
          {
            kind: 'outcome',
            outcome: {
              id: 'act1_survived',
              title: 'Конец Акта I',
              text: 'Вы пережили первый год. Акт II «Деньги» — в разработке.',
            },
          },
        ],
        result: '',
      },
    ],
  },
];

export const EVENT_BY_ID: Record<string, GameEvent> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
