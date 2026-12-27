import { loadRecords, addRecord, savePlan, ODO_ITEM, ODO_NODE } from './data.js';
import { MONTHS, monthKey, monthName, thisMonth, whenText, byWhen } from './plans.js';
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
let RECS = [], ODO = [], PLAN_ITEMS = [], PLANS = []; // PLAN_ITEMS — регламент ТО, PLANS — планы владельца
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
  const n = NODE_BY_ID[openId], rs = RECS.filter(r => r.node === openId), nodePlans = OPEN().filter(p => p.node === openId);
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
    ${nodePlans.length ? `<div class="sect"><span>В планах</span></div><div class="plgrid">${nodePlans.map(planCard).join('')}</div>` : ''}
    <button class="addn" id="pplan">+ Запланировать</button>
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
  $('#pplan').onclick = () => openPlan(null, openId);
  wirePlans($('#pbody'));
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

// ---------- планы: будущие покупки и работы ----------
const OPEN = () => PLANS.filter(p => p.status === 'план').sort(byWhen);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

function planCard(p) {
  const n = NODE_BY_ID[p.node], late = p.when != null && p.when < thisMonth(), done = p.status === 'готово';
  return `<div class="plc${late && !done ? ' late' : ''}${done ? ' done' : ''}" style="--c:${n.color}">
    <div class="plt"><span class="pln">${esc(p.what)}</span><span class="plp">${p.price != null ? money(p.price) : ''}</span></div>
    <div class="plm"><span class="nd">${n.name}</span>${p.type}${p.when != null ? ` · ${monthName(p.when)}` : ''}${done ? '' : ` · <span class="plw">${whenText(p.when)}</span>`}</div>
    ${p.note ? `<div class="plo">${esc(p.note)}</div>` : ''}
    <div class="plb">${done ? '' : `<button data-done="${esc(p.id)}">✓ ${p.type === 'Покупка' ? 'Куплено' : 'Сделано'}</button>`}<button data-edit="${esc(p.id)}">Изменить</button></div>
  </div>`;
}

function wirePlans(root) {
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openPlan(PLANS.find(p => p.id === b.dataset.edit)));
  root.querySelectorAll('[data-done]').forEach(b => b.onclick = () => finishPlan(PLANS.find(p => p.id === b.dataset.done)));
}

function renderPlans() {
  const open = OPEN(), done = PLANS.filter(p => p.status === 'готово'), blank = open.filter(p => p.price == null).length;
  $('#plhead').innerHTML = `<div><div class="sl">Запланировано</div><div class="sv">${money(sum(open))}</div>
      <div class="ss">планов: ${open.length}${blank ? ` · без суммы: ${blank}` : ''}</div></div>
    <button class="addb" id="pladd">+ План</button>`;
  $('#pladd').onclick = () => openPlan();
  const groups = new Map();
  for (const p of open) { if (!groups.has(p.when)) groups.set(p.when, []); groups.get(p.when).push(p); }
  $('#pllist').innerHTML = ([...groups].map(([k, list]) => `<div class="plg"><div class="yh"><span>${k == null ? 'Без срока' : cap(monthName(k))}</span><span>${sum(list) ? money(sum(list)) : ''}</span></div>
      <div class="plgrid">${list.map(planCard).join('')}</div></div>`).join('')
    || '<div class="empty-note">Планов пока нет. Нажмите «+ План» и запишите, что хотите купить или сделать.</div>')
    + (done.length ? `<details class="pldone"><summary>Выполнено: ${done.length}</summary><div class="plgrid">${done.map(planCard).join('')}</div></details>` : '');
  wirePlans($('#pllist'));

  // На главном — только то, что в этом или следующем месяце, и просроченное.
  const soon = open.filter(p => p.when != null && p.when - thisMonth() <= 1);
  $('#plsoon').innerHTML = soon.map(p => `<button class="alert plan"><span class="at"><b>${esc(p.what)}</b><span>${cap(monthName(p.when))} · ${whenText(p.when)}${p.price != null ? ` · ${money(p.price)}` : ''}</span></span><span class="ad">План</span></button>`).join('');
  $('#plsoon').querySelectorAll('.alert').forEach(b => b.onclick = () => showView('plans'));
}

// Выполненный план превращается в обычную запись журнала, а сам план отмечается готовым.
function finishPlan(p) {
  openForm({ node: p.node, item: p.what, price: p.price, after: () => savePlan({ ...p, status: 'готово' }) });
}

function openPlan(p, nodeId = '') {
  const year = new Date().getFullYear(), py = p && p.when != null ? Math.floor(p.when / 12) : null;
  const years = [...new Set([py, year, year + 1, year + 2, year + 3].filter(Boolean))].sort();
  const id = p ? p.id : `p${Date.now()}${Math.floor(Math.random() * 1000)}`; // один код на форму: повторное «Сохранить» не создаст дубль
  const box = document.createElement('div');
  box.className = 'modal';
  const opt = (v, t, on) => `<option value="${v}"${on ? ' selected' : ''}>${t}</option>`;
  box.innerHTML = `<form class="addf" autocomplete="off">
    <div class="kt">${p ? 'Изменить план' : 'Новый план'}</div>
    <div class="ks">В расходы не попадает, пока вы не отметите, что сделано.</div>
    <label class="fl">Что планируете<input name="what" required maxlength="300" placeholder="Например: покраска всего автомобиля" value="${esc(p ? p.what : '')}"></label>
    <div class="fh" id="plnode"></div>
    <div class="row2">
      <label class="fl">Месяц<select name="m">${opt('', 'Без срока', !p || p.when == null)}${MONTHS.map((m, i) => opt(i, cap(m), p && p.when != null && p.when % 12 === i)).join('')}</select></label>
      <label class="fl">Год<select name="y">${years.map(y => opt(y, y, y === (py || year))).join('')}</select></label>
    </div>
    <div class="row2">
      <label class="fl">Тип<select name="type">${['Работа', 'Покупка'].map(t => opt(t, t, p && p.type === t)).join('')}</select></label>
      <label class="fl">Бюджет, ₸<input name="price" type="number" inputmode="numeric" min="0" placeholder="если знаете" value="${p && p.price != null ? p.price : ''}"></label>
    </div>
    <label class="fl">Узел<select name="node">${opt('', 'Определить по названию', false)}${NODES.map(n => opt(n.id, n.name, n.id === (p ? p.node : nodeId))).join('')}</select></label>
    <label class="fl">Заметка<input name="note" maxlength="500" placeholder="мастер, магазин, ссылка" value="${esc(p ? p.note : '')}"></label>
    <div class="ke" id="plerr"></div>
    <div class="kb">${p ? '<button type="button" class="del">Удалить</button>' : ''}<button type="button" class="skip">Отмена</button><button type="submit">Сохранить</button></div>
  </form>`;
  document.body.append(box);
  const f = box.querySelector('form'), close = () => box.remove();
  const hint = () => {
    const t = f.what.value.trim(), nid = !f.node.value && t ? classify(t) : '';
    $('#plnode').innerHTML = nid ? `Попадёт в узел: <b style="color:${NODE_BY_ID[nid].color}">${NODE_BY_ID[nid].name}</b>` : '';
  };
  f.what.oninput = hint; f.node.onchange = hint; hint();
  // Месяц, который в этом году уже прошёл, почти всегда означает следующий год.
  f.m.onchange = () => { if (f.m.value !== '' && monthKey(+f.y.value, +f.m.value) < thisMonth()) f.y.value = year + 1; };
  if (!p) setTimeout(() => f.what.focus(), 50);
  box.querySelector('.skip').onclick = close;
  box.onclick = e => { if (e.target === box) close(); };
  const store = async (data, msg) => {
    const btns = [...f.querySelectorAll('.kb button')]; btns.forEach(b => b.disabled = true); $('#plerr').textContent = '';
    try { await savePlan(data); }
    catch (err) {
      console.error(err); btns.forEach(b => b.disabled = false);
      $('#plerr').textContent = 'Не получилось сохранить. Проверьте интернет и попробуйте ещё раз.';
      return;
    }
    close(); toast(msg); await refresh();
  };
  f.onsubmit = e => {
    e.preventDefault();
    const what = f.what.value.trim(); if (!what) return;
    store({ id, what, type: f.type.value, when: f.m.value === '' ? null : monthKey(+f.y.value, +f.m.value), price: f.price.value === '' ? null : parseInt(f.price.value, 10),
      node: f.node.value || classify(what), note: f.note.value.trim(), status: p ? p.status : 'план' }, 'План сохранён');
  };
  const del = box.querySelector('.del');
  if (del) del.onclick = () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Точно удалить?'; } else store({ ...p, status: 'удалено' }, 'План удалён'); };
}

// ---------- новая запись ----------
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };

function openForm({ node: nodeId = '', item: preItem = '', price: prePrice = null, after = null } = {}) {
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
      <label class="fl">Цена, ₸<input name="price" type="number" inputmode="numeric" min="0" placeholder="0" value="${prePrice ?? ''}"></label>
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
      close();
      let msg = 'Запись добавлена в таблицу';
      if (after) try { await after(); } catch (e2) { console.error(e2); msg = 'Запись добавлена, но план не отметился. Удалите его во вкладке «Планы»'; }
      toast(msg);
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
  const { recs, odo, plans, source } = await loadRecords();
  lastLoad = Date.now();
  RECS = recs; ODO = odo; PLANS = plans; PLAN_ITEMS = computePlan(recs, odo);
  $('#src').textContent = { sheet: 'данные из Google-таблицы', cache: 'сохранённая копия (нет сети)', seed: 'локальная копия таблицы', none: 'данных нет' }[source];
  renderStats(); renderAlerts(); renderService(); renderPlans(); renderChips(); renderJournal();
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
