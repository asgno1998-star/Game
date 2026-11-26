import './style.css';
import { FACTIONS, FACTION_BY_ID } from './data/factions';
import { PROJECTS, PROJECT_BY_ID } from './data/projects';
import { actOf, formatDate } from './sim/calendar';
import { getEvent } from './sim/catalog';
import { MINISTER_BY_ID, POST_DEFS, POSTS, type PostId } from './data/cabinet';
import { competence } from './sim/cabinet';
import { choiceAvailable } from './sim/events';
import {
  advance,
  appoint,
  appointCost,
  candidates,
  canStartProject,
  choose,
  deploy,
  insurgentPressure,
  pickEvent,
  raiseBattalion,
  reported,
  setDoctrine,
  startProject,
} from './sim/tick';
import { CATEGORY_LABELS, METHOD_LABELS, type FactionCategory, type Origin, type Speed, type WorldState } from './sim/types';
import { createWorld, normalizeWorld, ORIGINS } from './sim/world';
import { CAPITAL_CITY, centroid, REGION_SHAPES } from './ui/mapShapes';

type Tab = 'region' | 'cabinet' | 'factions' | 'promises' | 'log';
type Lens = 'control' | 'stability' | 'support' | 'pressure';

const SAVE_KEY = 'mandat.save.v1';

const ui = {
  tab: 'region' as Tab,
  selected: 'capital',
  lens: 'control' as Lens,
  /** Текст результата последнего выбора; пока он есть, сцена открыта. */
  result: null as null | { title: string; text: string },
  resumeSpeed: 1 as Speed,
  openFactions: new Set<string>(),
};

let world: WorldState | null = null;
const app = document.getElementById('app')!;

const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fmt = (n: number): string => Math.round(n).toLocaleString('ru-RU');

// ─── Сохранение ───────────────────────────────────────────────────────

function save(): void {
  if (!world) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(world));
  } catch {
    /* хранилище недоступно — играем без сохранения */
  }
}

function loadSave(): WorldState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? normalizeWorld(JSON.parse(raw) as WorldState) : null;
  } catch {
    return null;
  }
}

function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ничего */
  }
}

// ─── Начальный экран ──────────────────────────────────────────────────

function renderStart(): void {
  const hasSave = loadSave() !== null;
  app.innerHTML = `
    <div class="start">
      <h1>Мандат</h1>
      <p class="tagline">Мир нельзя подписать. Его приходится строить — и платить за каждый кирпич.</p>
      <span class="rating">18+</span>
      <p style="max-width:640px;font-family:var(--serif);line-height:1.5">
        Республика Ардания. Семь лет гражданской войны закончились Тальским соглашением.
        Вы — глава переходного правительства. У вас четыре года до выборов.
        Кем вы были до этого?
      </p>
      <div class="origins">
        ${(Object.keys(ORIGINS) as Origin[])
          .map(
            (o) => `<button class="origin" data-action="new" data-origin="${o}">
              <b>${esc(ORIGINS[o].name)}</b>${esc(ORIGINS[o].description)}</button>`,
          )
          .join('')}
      </div>
      ${hasSave ? '<button class="continue" data-action="continue">Продолжить сохранённую партию</button>' : ''}
      <p class="muted" style="margin-top:28px">Вертикальный срез: Акт I, 6 регионов. Пробел — пауза, 1/2/3 — скорость.</p>
    </div>`;
}

// ─── Карта ───────────────────────────────────────────────────────────

function lensValue(w: WorldState, id: string, lens: Lens): number {
  const r = w.regions[id]!;
  if (lens === 'pressure') return Math.min(100, insurgentPressure(w, id) * 3 + r.grievance * 0.3);
  return reported(w, id, r[lens], lens).value;
}

function lensColor(value: number, lens: Lens): string {
  // Бумажная палитра: от тёмно-красного (плохо) через охру к серо-зелёному (хорошо).
  const v = lens === 'pressure' ? 100 - value : value;
  const stops: [number, [number, number, number]][] = [
    [0, [158, 43, 37]],
    [40, [200, 150, 90]],
    [70, [214, 205, 170]],
    [100, [120, 150, 110]],
  ];
  let i = 0;
  while (i < stops.length - 2 && v > stops[i + 1]![0]) i++;
  const [a, ca] = stops[i]!;
  const [b, cb] = stops[i + 1]!;
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  const c = ca.map((x, k) => Math.round(x + (cb[k]! - x) * t));
  return `rgb(${c.join(',')})`;
}

function renderMap(w: WorldState): string {
  const shapes = Object.entries(REGION_SHAPES)
    .map(([id, pts]) => {
      const fill = lensColor(lensValue(w, id, ui.lens), ui.lens);
      const sel = id === ui.selected ? ' selected' : '';
      return `<polygon class="region${sel}" data-action="select" data-region="${id}" points="${pts
        .map((p) => p.join(','))
        .join(' ')}" fill="${fill}"><title>${esc(w.regions[id]!.name)}</title></polygon>`;
    })
    .join('');
  const labels = Object.entries(REGION_SHAPES)
    .map(([id, pts]) => {
      const [x, y] = centroid(pts);
      const r = w.regions[id]!;
      const building = w.projects.filter((p) => p.region === id && p.doneDay > w.day).length;
      const yy = id === 'capital' ? y - 18 : y;
      return `<text class="region-label" x="${x}" y="${yy}">${esc(r.name)}</text>
        <text class="region-sub" x="${x}" y="${yy + 18}">⚑ ${r.forces}${r.doctrine === 'harsh' ? ' (жёстко)' : ''}${
          building ? ` · ⚒ ${building}` : ''
        }</text>`;
    })
    .join('');
  const [cx, cy] = CAPITAL_CITY;
  const lensNames: Record<Lens, string> = {
    control: 'Контроль',
    stability: 'Стабильность',
    support: 'Поддержка',
    pressure: 'Угроза',
  };
  return `
    <svg viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid meet">
      <defs>
        <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#2b2620" stroke-width="0.6" opacity="0.25" />
        </pattern>
      </defs>
      ${shapes}
      <polygon points="${REGION_SHAPES.kryazh!.map((p) => p.join(',')).join(' ')}" fill="url(#hatch)" pointer-events="none" />
      ${labels}
      <circle cx="${cx}" cy="${cy + 20}" r="6" fill="#2b2620" pointer-events="none" />
      <text class="region-sub" x="${cx}" y="${cy + 40}">Ардан</text>
      <text x="40" y="560" font-family="Georgia,serif" font-style="italic" font-size="18" fill="#5a5045" transform="rotate(-70 40 560)">Сольское море</text>
    </svg>
    <div class="lens">${(Object.keys(lensNames) as Lens[])
      .map(
        (l) => `<button data-action="lens" data-lens="${l}" class="${ui.lens === l ? 'active' : ''}">${lensNames[l]}</button>`,
      )
      .join('')}</div>
    <div class="legend">Оценки по докладам: точность зависит от разведки</div>
    ${w.speed === 0 && !w.pendingEvent && !w.outcome ? '<div class="paused-banner">Пауза</div>' : ''}`;
}

// ─── Верхняя панель ───────────────────────────────────────────────────

function renderTopbar(w: WorldState): string {
  const speeds: [Speed, string][] = [
    [0, '❚❚'],
    [1, '▶'],
    [2, '▶▶'],
    [3, '▶▶▶'],
  ];
  return `
    <div class="topbar">
      <span class="title">Мандат</span>
      <span class="date">${esc(formatDate(w.day))} · Акт ${actOf(w.day)}</span>
      <span class="stat"><small>Казна, млн</small><b class="${w.treasury < 0 ? 'bad' : ''}">${fmt(w.treasury)}</b></span>
      <span class="stat"><small>Легитимность</small><b>${fmt(w.legitimacy)}</b></span>
      <span class="stat"><small>Полит. капитал</small><b>${fmt(w.capital)}</b></span>
      <span class="stat"><small>Резерв</small><b>${w.reserve} бат.</b></span>
      <span class="speed">${speeds
        .map(([s, l]) => `<button data-action="speed" data-speed="${s}" class="${w.speed === s ? 'active' : ''}" title="Скорость ${s}">${l}</button>`)
        .join('')}
        <button data-action="menu" title="В меню">☰</button>
      </span>
    </div>`;
}

// ─── Правая панель ────────────────────────────────────────────────────

function bar(label: string, value: number, spread = 0, color?: string): string {
  const lo = Math.max(0, value - spread);
  const hi = Math.min(100, value + spread);
  return `<div class="bar"><span>${label}</span><span class="track">
      ${spread ? `<span class="spread" style="left:${lo}%;width:${hi - lo}%"></span>` : ''}
      <span class="fill" style="width:${value}%;${color ? `background:${color}` : ''}"></span></span>
    <span class="val">${fmt(value)}${spread ? ` ±${spread}` : ''}</span></div>`;
}

function renderRegion(w: WorldState): string {
  const r = w.regions[ui.selected]!;
  const rep = (v: number, stat: string) => reported(w, r.id, v, stat);
  const c = rep(r.control, 'control');
  const s = rep(r.stability, 'stability');
  const sup = rep(r.support, 'support');
  const pr = rep(r.prosperity, 'prosperity');
  const cor = rep(r.corruption, 'corruption');
  const sources = [c, s, sup]
    .map((x, i) => (x.source ? `${['контроль', 'стабильность', 'поддержка'][i]} — ${x.source}` : ''))
    .filter(Boolean);
  const present = FACTIONS.filter((f) => f.regions.includes(r.id) && w.factions[f.id]!.revealed);
  const active = w.projects.filter((p) => p.region === r.id && p.doneDay > w.day);
  return `
    <h2>${esc(r.name)}</h2>
    <p class="blurb">${esc(r.blurb)}</p>
    <div class="muted">Население ${fmt(r.population)} тыс. · Точность сведений ${fmt(r.intel)}%</div>
    ${bar('Контроль', c.value, c.spread)}
    ${bar('Стабильность', s.value, s.spread)}
    ${bar('Поддержка', sup.value, sup.spread)}
    ${bar('Благосостояние', pr.value, pr.spread)}
    ${bar('Коррупция', cor.value, cor.spread, 'var(--gold)')}
    ${sources.length ? `<div class="muted">Докладывают: ${esc(sources.join('; '))}</div>` : ''}
    <h3>Силовые структуры</h3>
    <div class="row">Батальонов: <b>${r.forces}</b>
      <button data-action="deploy" data-delta="1" ${w.reserve < 1 ? 'disabled' : ''}>+ из резерва</button>
      <button data-action="deploy" data-delta="-1" ${r.forces < 1 ? 'disabled' : ''}>− в резерв</button>
    </div>
    <div class="row">Доктрина:
      <button data-action="doctrine" data-doctrine="restrained" class="${r.doctrine === 'restrained' ? 'active' : ''}">Сдержанная</button>
      <button data-action="doctrine" data-doctrine="harsh" class="${r.doctrine === 'harsh' ? 'active' : ''}">Жёсткая</button>
    </div>
    <div class="muted">Жёсткая доктрина даёт контроль быстрее, но копит обиду: регион помнит годами.</div>
    <div class="row"><button data-action="raise" ${w.treasury < 60 ? 'disabled' : ''}>Сформировать батальон (60 млн)</button>
      <span class="muted">содержание 8 млн/мес.</span></div>
    <h3>Стройки</h3>
    ${active
      .map((p) => {
        const t = PROJECT_BY_ID[p.type]!;
        const stalled = r.control < t.minControl ? ' — <b style="color:var(--red)">стоит: нет контроля</b>' : '';
        return `<div class="muted">⚒ ${esc(t.name)}: готово через ${p.doneDay - w.day} дн.${stalled}</div>`;
      })
      .join('')}
    ${PROJECTS.filter((p) => !p.onlyIn || p.onlyIn.includes(r.id))
      .map((p) => {
        const why = canStartProject(w, p.id, r.id);
        return `<div class="project"><b>${esc(p.name)}</b>
          <button data-action="build" data-project="${p.id}" ${why ? `disabled title="${esc(why)}"` : ''}>${p.cost} млн</button>
          <span class="desc">${esc(p.description)} ${p.days} дн., нужен контроль ${p.minControl}%.${why ? ` <i>${esc(why)}</i>` : ''}</span></div>`;
      })
      .join('')}
    <h3>Кто здесь силён</h3>
    ${present.map((f) => `<div class="muted">${esc(f.name)} — ${esc(METHOD_LABELS[w.factions[f.id]!.method])}</div>`).join('') || '<div class="muted">—</div>'}`;
}

function renderCabinet(w: WorldState): string {
  return `
    <h2>Кабинет министров</h2>
    <p class="blurb">Министр работает на страну, на свою фракцию и на себя. Нечестный министр приукрашивает доклады — вы увидите это не сразу.</p>
    ${POSTS.map((post: PostId) => {
      const seat = w.cabinet[post];
      const m = seat?.minister ? MINISTER_BY_ID[seat.minister] : undefined;
      const def = POST_DEFS[post];
      const cost = appointCost(w, post);
      const faction = m ? FACTION_BY_ID[m.faction] : undefined;
      return `<div class="faction">
        <div class="cat" style="margin-top:4px">${esc(def.title)}</div>
        ${
          m
            ? `<div><b>${esc(m.name)}</b> <span class="muted">· ${esc(faction?.name ?? '')}</span></div>
               <div class="muted">${esc(m.bio)}</div>
               ${bar('Компетентность', m.competence)}
               ${bar('Лояльность', Math.round(seat!.loyalty), 0, seat!.loyalty < 25 ? 'var(--red)' : undefined)}`
            : `<div style="color:var(--red)"><b>Пост свободен.</b> Ведомство работает на ${competence(w, post)}%.</div>`
        }
        <div class="muted">От компетентности зависит: ${esc(def.effect.toLowerCase())}.</div>
        <div class="row">${candidates(w, post)
          .map((id) => {
            const c = MINISTER_BY_ID[id]!;
            return `<button data-action="appoint" data-post="${post}" data-minister="${id}" ${w.capital < cost ? 'disabled' : ''}
              title="${esc(c.bio)}">${esc(c.name)} (${esc(FACTION_BY_ID[c.faction]?.name ?? '')}), −${cost} капитала</button>`;
          })
          .join('')}</div>
      </div>`;
    }).join('')}`;
}

function attitudeBar(v: number): string {
  const left = v < 0 ? 50 + v / 2 : 50;
  const width = Math.abs(v) / 2;
  const color = v < 0 ? 'var(--red)' : 'var(--green)';
  return `<span class="attitude"><span class="fill" style="left:${left}%;width:${width}%;background:${color}"></span><span class="mid"></span></span>`;
}

function renderFactions(w: WorldState): string {
  const cats = Object.keys(CATEGORY_LABELS) as FactionCategory[];
  const hidden = FACTIONS.filter((f) => !w.factions[f.id]!.revealed).length;
  return `
    <h2>Фракции</h2>
    <p class="blurb">Отношение к вам и метод давления. Чем грязнее метод, тем ближе фракция к открытому выступлению.</p>
    ${cats
      .map((cat) => {
        const list = FACTIONS.filter((f) => f.category === cat && w.factions[f.id]!.revealed);
        if (!list.length) return '';
        return `<div class="cat">${esc(CATEGORY_LABELS[cat])}</div>${list
          .map((def) => {
            const f = w.factions[def.id]!;
            const leader = def.leaders[f.leader]!;
            return `<details class="faction" data-faction="${def.id}" ${ui.openFactions.has(def.id) ? 'open' : ''}>
              <summary><span><span class="name">${esc(def.name)}</span><br>
                <span class="method m-${f.method}">${esc(METHOD_LABELS[f.method])}</span>
                ${f.troughs.length ? `<span class="muted"> · кормушки: ${esc(f.troughs.join(', '))}</span>` : ''}</span>
                ${attitudeBar(f.attitude)}</summary>
              <div class="body">
                <p>${esc(def.summary)}</p>
                <p><b>Хочет:</b> ${esc(def.wants)}</p>
                <p><b>Лидер:</b> ${esc(leader.name)}. ${esc(leader.bio)}</p>
                <p><b>Рычаги:</b> ${esc(def.levers.join('; '))}</p>
                <p class="muted">Отношение ${fmt(f.attitude)} · сила ${fmt(f.power)} · терпение ${fmt(f.patience)}</p>
              </div>
            </details>`;
          })
          .join('')}`;
      })
      .join('')}
    ${hidden ? `<p class="muted" style="margin-top:14px">Есть силы, о которых вы пока не знаете.</p>` : ''}`;
}

function renderPromises(w: WorldState): string {
  const labels = { open: 'действует', kept: 'выполнено', broken: 'нарушено' };
  return `
    <h2>Книга обещаний</h2>
    <p class="blurb">Всё, что вы пообещали. Выполненное укрепляет доверие, нарушенное помнят годами.</p>
    ${
      w.promises
        .map(
          (p) => `<div class="promise"><span class="st ${p.status}">${labels[p.status]}</span>
        <div>${esc(p.text)}</div>
        <div class="muted">${esc(FACTION_BY_ID[p.to]?.name ?? p.to)} · срок: ${esc(formatDate(p.dueDay))}</div></div>`,
        )
        .join('') || '<p class="muted">Пока вы ничего не обещали.</p>'
    }
    ${
      w.seeds.some((s) => w.firedEvents[s.eventId] === undefined)
        ? `<h3>Это ещё аукнется</h3>${w.seeds
            .filter((s) => w.firedEvents[s.eventId] === undefined)
            .map((s) => `<div class="muted">· ${esc(s.hint)}</div>`)
            .join('')}`
        : ''
    }`;
}

function renderLog(w: WorldState): string {
  return `<h2>Лента</h2>${
    w.log
      .map(
        (l) => `<div class="log-entry ${l.tone}"><span class="d">${esc(formatDate(l.day))}</span>${esc(l.text)}</div>`,
      )
      .join('') || '<p class="muted">Пока тихо.</p>'
  }`;
}

function renderSide(w: WorldState): string {
  const tabs: [Tab, string][] = [
    ['region', 'Регион'],
    ['cabinet', 'Кабинет'],
    ['factions', 'Фракции'],
    ['promises', `Обещания${w.promises.some((p) => p.status === 'open') ? ' •' : ''}`],
    ['log', 'Лента'],
  ];
  const body =
    ui.tab === 'region'
      ? renderRegion(w)
      : ui.tab === 'cabinet'
        ? renderCabinet(w)
        : ui.tab === 'factions'
        ? renderFactions(w)
        : ui.tab === 'promises'
          ? renderPromises(w)
          : renderLog(w);
  return `<div class="tabs">${tabs
    .map(([t, l]) => `<button data-action="tab" data-tab="${t}" class="${ui.tab === t ? 'active' : ''}">${l}</button>`)
    .join('')}</div><div class="panel">${body}</div>`;
}

// ─── Сцена события ────────────────────────────────────────────────────

const KIND_LABELS = {
  council: 'Совет министров',
  meeting: 'Встреча',
  crisis: 'Кризис',
  personal: 'Личное',
  consequence: 'Последствия',
};

function renderScene(w: WorldState): string {
  if (w.outcome) {
    return `<div class="overlay"><div class="scene">
      <div class="kind">Итог</div><h1>${esc(w.outcome.title)}</h1>
      <div class="text">${esc(w.outcome.text)}</div>
      <div class="choices"><button class="choice" data-action="menu">В главное меню</button></div>
    </div></div>`;
  }
  if (ui.result) {
    return `<div class="overlay"><div class="scene">
      <div class="kind">Решение принято</div><h1>${esc(ui.result.title)}</h1>
      <div class="result">${esc(ui.result.text)}</div>
      <div class="choices"><button class="choice" data-action="close-result">Продолжить</button></div>
    </div></div>`;
  }
  const event = w.pendingEvent ? getEvent(w, w.pendingEvent) : undefined;
  if (!event) return '';
  return `<div class="overlay"><div class="scene">
    <div class="kind">${KIND_LABELS[event.kind]}</div>
    <h1>${esc(event.title)}</h1>
    <div class="speaker">${esc(event.speaker)}</div>
    <div class="text">${esc(event.text)}</div>
    <div class="choices">${event.choices
      .map((c, i) => {
        const ok = choiceAvailable(w, c);
        const costs = [c.capital ? `капитал −${c.capital}` : '', c.treasury ? `казна −${c.treasury} млн` : '']
          .filter(Boolean)
          .join(', ');
        const dark = c.hint?.includes('Тяжёлое') ? ' dark' : '';
        const why = c.requires && !c.requires(w) ? c.requiresLabel ?? 'Недоступно' : !ok ? 'Не хватает ресурсов' : '';
        return `<button class="choice${dark}" data-action="choose" data-index="${i}" ${ok ? '' : 'disabled'}>
          ${esc(c.text)}${costs ? `<span class="cost">${costs}</span>` : ''}
          ${c.hint ? `<span class="hint">${esc(c.hint)}</span>` : ''}
          ${why ? `<span class="hint">${esc(why)}</span>` : ''}</button>`;
      })
      .join('')}</div>
  </div></div>`;
}

// ─── Отрисовка ────────────────────────────────────────────────────────

function render(): void {
  if (!world) {
    renderStart();
    return;
  }
  const panel = app.querySelector('.panel');
  const scroll = panel ? panel.scrollTop : 0;
  app.innerHTML = `<div class="game">
    ${renderTopbar(world)}
    <div class="map-wrap">${renderMap(world)}</div>
    <div class="side">${renderSide(world)}</div>
  </div>${renderScene(world)}`;
  const next = app.querySelector('.panel');
  if (next) next.scrollTop = scroll;
}

// ─── Управление ───────────────────────────────────────────────────────

function setSpeed(s: Speed): void {
  if (!world || world.pendingEvent || world.outcome || ui.result) return;
  world.speed = s;
  if (s > 0) ui.resumeSpeed = s;
}

app.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  if (a === 'new') {
    world = createWorld(Date.now() % 2147483647, el.dataset.origin as Origin);
    ui.selected = 'capital';
    ui.tab = 'region';
    world.speed = 0;
    pickEvent(world);
    save();
  } else if (a === 'continue') {
    world = loadSave();
  } else if (a === 'menu') {
    if (world?.outcome) clearSave();
    else save();
    world = null;
  } else if (!world) {
    return;
  } else if (a === 'select') {
    ui.selected = el.dataset.region!;
    ui.tab = 'region';
  } else if (a === 'tab') {
    ui.tab = el.dataset.tab as Tab;
  } else if (a === 'lens') {
    ui.lens = el.dataset.lens as Lens;
  } else if (a === 'speed') {
    setSpeed(Number(el.dataset.speed) as Speed);
  } else if (a === 'deploy') {
    deploy(world, ui.selected, Number(el.dataset.delta) as 1 | -1);
  } else if (a === 'doctrine') {
    setDoctrine(world, ui.selected, el.dataset.doctrine as 'restrained' | 'harsh');
  } else if (a === 'raise') {
    raiseBattalion(world);
  } else if (a === 'appoint') {
    appoint(world, el.dataset.post as PostId, el.dataset.minister!);
  } else if (a === 'build') {
    startProject(world, el.dataset.project!, ui.selected);
  } else if (a === 'choose') {
    const title = world.pendingEvent ? getEvent(world, world.pendingEvent)?.title ?? '' : '';
    const text = choose(world, Number(el.dataset.index));
    if (text) ui.result = { title, text };
    save();
  } else if (a === 'close-result') {
    ui.result = null;
    if (!world.pendingEvent && !world.outcome) world.speed = ui.resumeSpeed;
  }
  render();
});

app.addEventListener(
  'toggle',
  (ev) => {
    const el = ev.target as HTMLElement;
    if (!(el instanceof HTMLDetailsElement) || !el.dataset.faction) return;
    if (el.open) ui.openFactions.add(el.dataset.faction);
    else ui.openFactions.delete(el.dataset.faction);
  },
  true,
);

window.addEventListener('keydown', (ev) => {
  if (!world) return;
  if (ev.code === 'Space') {
    ev.preventDefault();
    setSpeed(world.speed === 0 ? ui.resumeSpeed : 0);
    render();
  } else if (ev.key === '1' || ev.key === '2' || ev.key === '3') {
    setSpeed(Number(ev.key) as Speed);
    render();
  }
});

let last = performance.now();
let lastMonth = -1;
function frame(now: number): void {
  const dt = Math.min(250, now - last);
  last = now;
  if (world) {
    const hadEvent = world.pendingEvent;
    const days = advance(world, dt);
    if (days > 0 || (!hadEvent && world.pendingEvent)) {
      if (world.pendingEvent || world.outcome) world.speed = 0;
      const month = Math.floor(world.day / 30);
      if (month !== lastMonth) {
        lastMonth = month;
        save();
      }
      render();
    }
  }
  requestAnimationFrame(frame);
}

render();
requestAnimationFrame(frame);
