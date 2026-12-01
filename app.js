import { loadRecords, addRecord, ODO_ITEM, ODO_NODE } from './data.js';
import { computePlan, currentKm } from './maintenance.js';
import { NODES, NODE_BY_ID, partMatches, classify } from './nodes.js';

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
let RECS = [], ODO = [], PLAN_ITEMS = [];
let car = null;
let openId = null, partFilter = null;

// ---------- шапка: цифры ----------
const DAY = 864e5;
const ageDays = d => Math.round((Date.now() - d) / DAY);
const period = d => d < 60 ? `${d} дн.` : d < 730 ? `${Math.round(d / 30.4)} мес.` : `${(d / 365).toFixed(1).replace('.', ',')} г.`;

function renderStats() {
  const cur = currentKm(RECS, ODO);
  const year = new Date().getFullYear();
  const oil = PLAN_ITEMS.find(p => p.id === 'oil');
  const old = cur && ageDays(cur.date) > 30;
  const odoCell = `<div class="stat odo">
      <div class="sl">Пробег сейчас</div>
      <div class="sv">${cur ? `${nf.format(cur.km)} км` : '—'}</div>
      <div class="ss${old ? ' stale' : ''}">${cur ? `отмечен ${cur.date.toLocaleDateString('ru-RU')}${old ? ' · пора обновить' : ''}` : 'ещё не отмечен'}</div>
      <button class="odob" id="odob">✎ Обновить пробег</button></div>`;
  const oilSub = oil && oil.last ? `прошлая ${oil.last.date ? oil.last.date.toLocaleDateString('ru-RU') : ''}${oil.last.km ? ` на ${nf.format(oil.last.km)} км` : ''}` : '';
  const cells = [
    ['Потрачено всего', money(sum(RECS)), `${RECS.length} записей`],
    [`За ${year} год`, money(sum(RECS.filter(r => r.date && r.date.getFullYear() === year))), ''],
    ['Следующая замена масла', oil && oil.dueKm ? `${nf.format(oil.dueKm)} км` : '—', oilSub],
  ];
  $('#stats').innerHTML = odoCell + cells.map(([l, v, s]) => `<div class="stat"><div class="sl">${l}</div><div class="sv">${v}</div>${s ? `<div class="ss">${esc(s)}</div>` : ''}</div>`).join('');
  $('#odob').onclick = openOdo;
}

// ---------- плановое ТО ----------
const STATUS = { danger: 'Danger', soon: 'Скоро', ok: 'В норме', none: 'Нет данных' };
const yrs = m => m % 12 ? `${m} мес.` : m === 12 ? '1 год' : `${m / 12} года`;
const norm = p => p.km && p.months ? `каждые ${nf.format(p.km)} км или ${yrs(p.months)}` : p.km ? `каждые ${nf.format(p.km)} км` : `раз в ${yrs(p.months).replace('1 год', 'год')}`;
const kmLeft = it => it.remKm == null ? null : it.remKm < 0 ? `просрочено на ${nf.format(-it.remKm)} км` : `осталось ${nf.format(it.remKm)} км`;
const dayLeft = it => it.daysLeft == null ? null : it.daysLeft < 0 ? `просрочено на ${period(-it.daysLeft)}` : `осталось ${period(it.daysLeft)}`;
// причина тревоги: то, что уже подошло к сроку (км и/или время)
function reason(it) {
  const parts = [];
  if (it.remKm != null && it.remKm <= 1000) parts.push(kmLeft(it));
  if (it.daysLeft != null && it.daysLeft <= 30) parts.push(dayLeft(it));
  return parts.join(' · ') || [kmLeft(it), dayLeft(it)].filter(Boolean).join(' · ');
}

function renderAlerts() {
  const bad = PLAN_ITEMS.filter(it => it.status === 'danger');
  $('#alerts').innerHTML = bad.map(it => `<button class="alert" data-id="${it.id}">
      <span class="ai">!</span><span class="at"><b>${esc(it.name)}</b><span>${esc(reason(it))}</span></span><span class="ad">Danger</span></button>`).join('');
  $('#alerts').querySelectorAll('.alert').forEach(b => b.onclick = () => showView('service', b.dataset.id));
  const bd = $('#tobadge'); bd.hidden = !bad.length; bd.textContent = bad.length || '';
}

function renderService() {
  const cur = currentKm(RECS, ODO);
  $('#svchead').innerHTML = `<div><div class="sl">Расчёт от пробега</div><div class="sv">${cur ? nf.format(cur.km) + ' км' : '—'}</div>
      <div class="ss">${cur ? `отмечен ${cur.date.toLocaleDateString('ru-RU')} (${period(ageDays(cur.date))} назад)` : ''}</div></div>
    <button class="odob big" id="odob2">✎ Обновить пробег</button>
    <div class="svleg"><span class="lg danger">! Danger — осталось меньше 1 000 км или 30 дней</span><span class="lg soon">Скоро — меньше 3 000 км или 3 мес.</span></div>`;
  $('#odob2').onclick = openOdo;
  $('#svc').innerHTML = PLAN_ITEMS.map(it => {
    const l = it.last;
    const lastTxt = l ? `${l.date ? (l.dateApprox ? '≈ ' : '') + l.date.toLocaleDateString('ru-RU') : 'дата неизвестна'}${l.km ? ` · ${nf.format(l.km)} км` : l.kmEst ? ` · ≈ ${nf.format(l.kmEst)} км` : ''}` : '';
    const next = [it.dueKm ? `на ${nf.format(it.dueKm)} км` : '', it.dueDate ? `до ${it.dueDate.toLocaleDateString('ru-RU')}` : ''].filter(Boolean).join(' или ');
    const left = [kmLeft(it), dayLeft(it)].filter(Boolean).join(' · ');
    return `<div class="svi s-${it.status}" id="svi-${it.id}">
      <div class="svt">${it.status === 'danger' ? '<span class="ai">!</span>' : ''}<span class="svn1">${esc(it.name)}</span><span class="sts">${STATUS[it.status]}</span></div>
      ${l ? `<div class="svm">Последний раз: ${lastTxt}<span class="svw">${esc(l.item)}</span></div>
             ${next ? `<div class="svm">Следующий: ${next}</div>` : ''}
             ${left ? `<div class="svr">${left}</div>` : ''}
             ${it.used != null ? `<div class="bar"><i style="width:${Math.round(it.used * 100)}%"></i></div>` : ''}`
           : `<div class="svm">В журнале нет записи об этой работе. Отметьте, когда делали последний раз — и сайт начнёт считать срок.</div>`}
      <div class="svno">Норма: ${norm(it)}. ${esc(it.note)}</div>
      <button class="svdone" data-id="${it.id}">✓ Отметить выполнение</button>
    </div>`;
  }).join('');
  $('#svc').querySelectorAll('.svdone').forEach(b => b.onclick = () => {
    const it = PLAN_ITEMS.find(x => x.id === b.dataset.id);
    openForm({ node: it.node, item: it.done });
  });
}

function showView(name, focusId) {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x.dataset.view === name));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === `view-${name}`));
  if (name !== 'garage') closeNode();
  if (focusId) { const el = $(`#svi-${focusId}`); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); } }
  else window.scrollTo({ top: 0 });
}

// ---------- отметка пробега ----------
function openOdo() {
  const cur = currentKm(RECS, ODO);
  const box = document.createElement('div');
  box.className = 'modal';
  box.innerHTML = `<form class="addf" autocomplete="off">
    <div class="kt">Текущий пробег</div>
    <div class="ks">Посмотрите на одометр и введите число. По нему считаются сроки ТО.</div>
    <input class="odoin" name="km" type="number" inputmode="numeric" min="1" required placeholder="${cur ? cur.km : ''}" aria-label="Пробег, км">
    <div class="ks">${cur ? `Последний известный: ${nf.format(cur.km)} км (${cur.date.toLocaleDateString('ru-RU')})` : ''}</div>
    <div class="ke" id="oerr"></div>
    <div class="kb"><button type="button" class="skip">Отмена</button><button type="submit">Сохранить</button></div>
  </form>`;
  document.body.append(box);
  const f = box.querySelector('form');
  setTimeout(() => f.km.focus(), 50);
  const close = () => box.remove();
  box.querySelector('.skip').onclick = close;
  box.onclick = e => { if (e.target === box) close(); };
  let warned = false;
  f.onsubmit = async e => {
    e.preventDefault();
    const v = parseInt(f.km.value, 10);
    if (!(v > 0)) return;
    if (cur && v < cur.km && !warned) { warned = true; $('#oerr').textContent = `Это меньше последнего записанного (${nf.format(cur.km)} км). Проверьте число или нажмите «Сохранить» ещё раз.`; return; }
    const btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Сохраняю…'; $('#oerr').textContent = '';
    try {
      await addRecord({ item: ODO_ITEM, date: today(), km: v, price: '', who: '', node: ODO_NODE });
      close(); toast(`Пробег ${nf.format(v)} км сохранён`);
      await refresh();
    } catch (err) {
      console.error(err);
      $('#oerr').textContent = 'Не получилось сохранить. Проверьте интернет и попробуйте ещё раз.';
      btn.disabled = false; btn.textContent = 'Сохранить';
    }
  };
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
    <button class="addn" id="padd">+ Добавить запись в «${n.name}»</button>
    <div class="sect"><span>${partFilter ? esc(n.parts.find(p => p.id === partFilter).name) : 'Вся история узла'}</span>${partFilter ? '<button class="link" id="pall">показать всё</button>' : ''}</div>
    <div class="recs">${shown.map(r => recRow(r)).join('') || '<div class="empty-note">Записей пока нет.</div>'}</div>`;
  const setPart = id => { partFilter = partFilter === id ? null : id; renderPanel(); };
  $('#pbody').querySelectorAll('[data-p]').forEach(el => {
    el.addEventListener('click', () => setPart(el.dataset.p));
    el.addEventListener('mouseenter', () => $('#pbody').querySelectorAll(`[data-p="${el.dataset.p}"]`).forEach(x => x.classList.add('hl')));
    el.addEventListener('mouseleave', () => $('#pbody').querySelectorAll('.hl').forEach(x => x.classList.remove('hl')));
  });
  const all = $('#pall'); if (all) all.onclick = () => setPart(partFilter);
  $('#padd').onclick = () => openForm({ node: openId });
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

// ---------- новая запись ----------
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };

function openForm({ node: nodeId = '', item: preItem = '' } = {}) {
  const who = [...new Set(RECS.map(r => r.who).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
  const box = document.createElement('div');
  box.className = 'modal';
  box.innerHTML = `<form class="addf" autocomplete="off">
    <div class="kt">Новая запись</div>
    <div class="ks">Попадёт в Google-таблицу «Mercedes траты» и сразу появится на сайте.</div>
    <label class="fl">Что сделали или купили<input name="item" required maxlength="300" placeholder="Например: замена передних колодок" value="${esc(preItem)}"></label>
    <div class="fh" id="fnode"></div>
    <div class="row2">
      <label class="fl">Дата<input name="date" type="date" value="${today()}" required></label>
      <label class="fl">Пробег, км<input name="km" type="number" inputmode="numeric" min="0" placeholder="если знаете"></label>
    </div>
    <div class="row2">
      <label class="fl">Цена, ₸<input name="price" type="number" inputmode="numeric" min="0" placeholder="0"></label>
      <label class="fl">У кого делал<input name="who" list="whos" maxlength="100" placeholder="мастер, сервис"></label>
    </div>
    <datalist id="whos">${who.map(w => `<option value="${esc(w)}">`).join('')}</datalist>
    <label class="fl">Узел<select name="node"><option value="">Определить по названию</option>${NODES.map(n => `<option value="${n.id}"${n.id === nodeId ? ' selected' : ''}>${n.name}</option>`).join('')}</select></label>
    <div class="ke" id="ferr"></div>
    <div class="kb"><button type="button" class="skip">Отмена</button><button type="submit">Сохранить</button></div>
  </form>`;
  document.body.append(box);
  const f = box.querySelector('form');
  const hint = () => {
    const t = f.item.value.trim(), id = f.node.value || (t ? classify(t) : '');
    $('#fnode').innerHTML = id && !f.node.value ? `Попадёт в узел: <b style="color:${NODE_BY_ID[id].color}">${NODE_BY_ID[id].name}</b>` : '';
  };
  f.item.oninput = hint; f.node.onchange = hint; hint();
  setTimeout(() => f.item.focus(), 50);
  const close = () => box.remove();
  box.querySelector('.skip').onclick = close;
  box.onclick = e => { if (e.target === box) close(); };
  f.onsubmit = async e => {
    e.preventDefault();
    const btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Сохраняю…'; $('#ferr').textContent = '';
    try {
      await addRecord({ item: f.item.value.trim(), date: f.date.value, km: f.km.value, price: f.price.value, who: f.who.value.trim(), node: f.node.value ? NODE_BY_ID[f.node.value].name : '' });
      close(); toast('Запись добавлена в таблицу');
      await refresh();
    } catch (err) {
      console.error(err);
      $('#ferr').textContent = 'Не получилось сохранить. Проверьте интернет и попробуйте ещё раз.';
      btn.disabled = false; btn.textContent = 'Сохранить';
    }
  };
}

function toast(t) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = t;
  document.body.append(el); setTimeout(() => el.remove(), 3000);
}

// ---------- данные: загрузка и обновление ----------
let lastLoad = 0;
async function refresh() {
  const { recs, odo, source } = await loadRecords();
  lastLoad = Date.now();
  RECS = recs; ODO = odo; PLAN_ITEMS = computePlan(recs, odo);
  $('#src').textContent = { sheet: 'данные из Google-таблицы', cache: 'сохранённая копия (нет сети)', seed: 'локальная копия таблицы', none: 'данных нет' }[source];
  renderStats(); renderAlerts(); renderService(); renderChips(); renderJournal();
  if (openId) renderPanel();
}

// ---------- запуск ----------
async function main() {
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => showView(b.dataset.view));
  $('#pclose').onclick = closeNode;
  $('#scrim').onclick = closeNode;
  $('#add').onclick = () => openForm();
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = document.querySelector('.modal'); m ? m.remove() : closeNode(); } });
  $('#jf').innerHTML = `<option value="">Все узлы</option>` + NODES.map(n => `<option value="${n.id}">${n.name}</option>`).join('');
  $('#q').oninput = renderJournal; $('#jf').onchange = renderJournal;

  await refresh();
  // Сайт на телефоне часто остаётся открытым в фоне — при возвращении к нему перечитываем таблицу.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastLoad > 15000) refresh(); });
  $('#hint').textContent = HINT;
  renderPaints();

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
