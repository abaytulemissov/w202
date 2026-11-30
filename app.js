import { loadRecords } from './data.js';
import { NODES, NODE_BY_ID, partMatches } from './nodes.js';
import { CONFIG } from './config.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = new Intl.NumberFormat('ru-RU');
const money = n => n == null ? '—' : `${nf.format(n)} ₸`;
const km = r => r.km ? `${nf.format(r.km)} км` : r.kmEst ? `≈ ${nf.format(r.kmEst)} км` : '—';
const dstr = r => r.date ? (r.dateApprox ? '≈ ' : '') + r.date.toLocaleDateString('ru-RU') : '—';
const sum = arr => arr.reduce((s, r) => s + (r.price || 0), 0);

const PAINTS = [
  ['#3a7b94', 'Родной цвет', '#2a5c6f'], ['#2b5226', 'Зелёный'],
  ['#b9bcc0', 'Серебристый'], ['#14161a', 'Чёрный'], ['#1d2a44', 'Тёмно-синий'], ['#d9d8d2', 'Белый'],
];
// Третье значение — оттенок для 3D: свет и лак осветляют краску, поэтому на модель идёт чуть более тёмный тон,
// чтобы на экране машина выглядела как настоящий цвет.
const tint = c => (PAINTS.find(p => p[0] === c) || [])[2] || c;

const HINT = matchMedia('(hover: none)').matches
  ? 'Нажмите на часть машины · проведите пальцем, чтобы повернуть'
  : 'Наведите на часть машины · потяните, чтобы повернуть';
const PAINT_KEY = 'w202paint3'; // новый ключ: прежний выбор цвета сбрасывается на родной #3a7b94
let RECS = [];
let car = null;
let openId = null, partFilter = null;

// ---------- шапка: цифры ----------
function renderStats() {
  const maxKm = Math.max(0, ...RECS.map(r => r.km || 0));
  const year = new Date().getFullYear();
  const oil = RECS.filter(r => r.node === 'engine' && /масл/i.test(r.item) && r.km).sort((a, b) => b.km - a.km)[0];
  const cells = [
    ['Последний записанный пробег', maxKm ? `${nf.format(maxKm)} км` : '—', ''],
    ['Потрачено всего', money(sum(RECS)), `${RECS.length} записей`],
    [`За ${year} год`, money(sum(RECS.filter(r => r.date && r.date.getFullYear() === year))), ''],
    ['Следующая замена масла', oil ? `${nf.format(oil.km + CONFIG.oilIntervalKm)} км` : '—', oil ? `прошлая ${oil.date.toLocaleDateString('ru-RU')} на ${nf.format(oil.km)} км` : ''],
  ];
  $('#stats').innerHTML = cells.map(([l, v, s]) => `<div class="stat"><div class="sl">${l}</div><div class="sv">${v}</div>${s ? `<div class="ss">${esc(s)}</div>` : ''}</div>`).join('');
}

// ---------- кнопки узлов под машиной ----------
function renderChips() {
  $('#chips').innerHTML = NODES.map(n => {
    const rs = RECS.filter(r => r.node === n.id);
    return `<button class="chip" data-id="${n.id}" style="--c:${n.color}">
      <span class="dot"></span><span class="cn">${n.name}</span><span class="cc">${rs.length} · ${money(sum(rs))}</span></button>`;
  }).join('');
  $('#chips').querySelectorAll('.chip').forEach(b => {
    b.onmouseenter = () => { car && car.hover(b.dataset.id); showTag(b.dataset.id); };
    b.onmouseleave = () => { car && car.hover(null); showTag(null); };
    b.onclick = () => openNode(b.dataset.id);
  });
}

function showTag(id) {
  const t = $('#tag');
  if (!id) { t.classList.remove('on'); return; }
  const n = NODE_BY_ID[id], rs = RECS.filter(r => r.node === id);
  t.style.setProperty('--c', n.color);
  t.innerHTML = `<div class="tn">${n.name}</div><div class="ts">${n.short}</div><div class="tv">${rs.length} записей · ${money(sum(rs))}</div><div class="th">нажмите, чтобы открыть</div>`;
  t.classList.add('on');
}

// ---------- панель узла ----------
function recRow(r, showNode = false) {
  const n = NODE_BY_ID[r.node];
  return `<div class="rec">
    <div class="rd">${dstr(r)}</div>
    <div class="rk">${km(r)}</div>
    <div class="ri">${showNode ? `<span class="nd" style="--c:${n.color}">${n.name}</span>` : ''}${esc(r.item)}${r.who ? `<span class="rw">${esc(r.who)}</span>` : ''}</div>
    <div class="rp">${money(r.price)}</div></div>`;
}

function openNode(id) {
  openId = id; partFilter = null;
  car && car.select(id);
  renderPanel();
  document.body.classList.add('panel-open');
  $('#panel').setAttribute('aria-hidden', 'false');
}
function closeNode() {
  openId = null; car && car.hover(null); car && car.select(null); showTag(null);
  document.body.classList.remove('panel-open');
  $('#panel').setAttribute('aria-hidden', 'true');
}

function renderPanel() {
  const n = NODE_BY_ID[openId], rs = RECS.filter(r => r.node === openId);
  $('#panel').style.setProperty('--c', n.color);
  $('#ptitle').textContent = n.name;
  $('#psub').textContent = `${rs.length} записей · ${money(sum(rs))}`;
  const marks = n.parts.map((p, i) => {
    const cnt = rs.filter(r => partMatches(p, r)).length;
    return `<g class="mk${cnt ? '' : ' empty'}${partFilter === p.id ? ' on' : ''}" data-p="${p.id}" transform="translate(${p.at[0]} ${p.at[1]})"><circle r="10"/><text dy="4">${i + 1}</text></g>`;
  }).join('');
  const parts = n.parts.map((p, i) => {
    const pr = rs.filter(r => partMatches(p, r));
    const last = pr[0];
    return `<button class="part${partFilter === p.id ? ' on' : ''}${pr.length ? '' : ' empty'}" data-p="${p.id}">
      <span class="pn">${i + 1}</span><span class="pt">${p.name}</span>
      <span class="pm">${pr.length ? `${pr.length}× · последний раз ${dstr(last)}${last.km || last.kmEst ? ', ' + km(last) : ''}` : 'записей нет'}</span>
      <span class="ps">${pr.length ? money(sum(pr)) : ''}</span></button>`;
  }).join('');
  const shown = partFilter ? rs.filter(r => partMatches(n.parts.find(p => p.id === partFilter), r)) : rs;
  $('#pbody').innerHTML = `
    ${n.drawing ? `<div class="schem"><svg viewBox="0 0 420 240" aria-hidden="true"><g class="lines">${n.drawing}</g>${marks}</svg><div class="schem-cap">схема узла · W202 C180</div></div>` : ''}
    ${parts ? `<div class="parts">${parts}</div>` : ''}
    <div class="sect"><span>${partFilter ? esc(n.parts.find(p => p.id === partFilter).name) : 'Вся история узла'}</span>${partFilter ? '<button class="link" id="pall">показать всё</button>' : ''}</div>
    <div class="recs">${shown.map(r => recRow(r)).join('') || '<div class="empty-note">Записей пока нет.</div>'}</div>`;
  const setPart = id => { partFilter = partFilter === id ? null : id; renderPanel(); };
  $('#pbody').querySelectorAll('[data-p]').forEach(el => {
    el.addEventListener('click', () => setPart(el.dataset.p));
    el.addEventListener('mouseenter', () => $('#pbody').querySelectorAll(`[data-p="${el.dataset.p}"]`).forEach(x => x.classList.add('hl')));
    el.addEventListener('mouseleave', () => $('#pbody').querySelectorAll('.hl').forEach(x => x.classList.remove('hl')));
  });
  const all = $('#pall'); if (all) all.onclick = () => setPart(partFilter);
}

// ---------- журнал ----------
function renderJournal() {
  const q = $('#q').value.trim().toLowerCase(), f = $('#jf').value;
  const rs = RECS.filter(r => (!f || r.node === f) && (!q || `${r.item} ${r.who}`.toLowerCase().includes(q)));
  const byYear = new Map();
  for (const r of rs) { const y = r.date ? r.date.getFullYear() : 'Без даты'; if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(r); }
  $('#jlist').innerHTML = [...byYear].map(([y, list]) =>
    `<div class="year"><div class="yh"><span>${y}</span><span>${list.length} · ${money(sum(list))}</span></div>${list.map(r => recRow(r, true)).join('')}</div>`
  ).join('') || '<div class="empty-note">Ничего не найдено.</div>';
}

// ---------- цвет кузова ----------
function renderPaints() {
  const cur = localStorage.getItem(PAINT_KEY) || PAINTS[0][0];
  $('#paints').innerHTML = PAINTS.map(([c, n]) => `<button class="sw${c === cur ? ' on' : ''}" data-c="${c}" title="${n}" aria-label="Цвет: ${n}" style="--sw:${c}"></button>`).join('');
  $('#paints').querySelectorAll('.sw').forEach(b => b.onclick = () => {
    localStorage.setItem(PAINT_KEY, b.dataset.c); car && car.setPaint(tint(b.dataset.c)); renderPaints();
  });
}

// ---------- код доступа (окно на странице: системное prompt() работает не во всех браузерах) ----------
function askKey(err) {
  return new Promise(done => {
    const box = document.createElement('div');
    box.className = 'keybox';
    box.innerHTML = `<form><div class="kt">Код доступа к записям</div>
      <div class="ks">Вводится один раз на этом устройстве.</div>${err ? `<div class="ke">${err}</div>` : ''}
      <input name="k" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Код доступа">
      <div class="kb"><button type="button" class="skip">Позже</button><button type="submit">Открыть</button></div></form>`;
    document.body.append(box);
    const f = box.querySelector('form'), inp = f.k;
    setTimeout(() => inp.focus(), 50);
    const end = v => { box.remove(); done(v); };
    f.onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (v) end(v); };
    box.querySelector('.skip').onclick = () => end(null);
  });
}

// ---------- запуск ----------
async function main() {
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === `view-${b.dataset.view}`));
    if (b.dataset.view !== 'garage') closeNode();
  });
  $('#pclose').onclick = closeNode;
  $('#scrim').onclick = closeNode;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNode(); });
  $('#jf').innerHTML = `<option value="">Все узлы</option>` + NODES.map(n => `<option value="${n.id}">${n.name}</option>`).join('');
  $('#q').oninput = renderJournal; $('#jf').onchange = renderJournal;

  let { recs, source } = await loadRecords();
  // На новом устройстве сайт один раз спрашивает код доступа к таблице и запоминает его.
  while (source === 'need-key') {
    const k = await askKey(localStorage.getItem('w202key') ? 'Код не подошёл. Попробуйте ещё раз.' : '');
    if (!k) break;
    localStorage.setItem('w202key', k);
    ({ recs, source } = await loadRecords());
  }
  RECS = recs;
  $('#src').textContent = { sheet: 'данные из Google-таблицы', cache: 'сохранённая копия (нет сети)', seed: 'локальная копия таблицы', 'need-key': 'нужен код доступа', none: 'данных нет' }[source];
  $('#hint').textContent = HINT;
  renderStats(); renderChips(); renderJournal(); renderPaints();

  try {
    const { createCar } = await import('./car3d.js');
    car = createCar($('#c'), {
      paint: tint(localStorage.getItem(PAINT_KEY) || PAINTS[0][0]),
      onHover: showTag,
      onPick: openNode,
      onStatus: t => { $('#hint').textContent = t || HINT; },
    });
    document.body.classList.add('car-ready');
  } catch (e) {
    console.error(e);
    $('#hint').textContent = 'Не удалось загрузить 3D-модель. Пользуйтесь кнопками ниже.';
  }
}
main();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
