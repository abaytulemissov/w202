// Плановое обслуживание: нормативы и расчёт, что и когда пора делать.
// km — через сколько километров, months — через сколько месяцев; срабатывает то, что наступит раньше.
// match — по каким словам в записи журнала узнать, что работа сделана.
// Чтобы поменять норматив, достаточно исправить число здесь.

export const DANGER_KM = 1000, DANGER_DAYS = 30;   // «Danger»: осталось ≤ 1000 км или ≤ 30 дней
export const SOON_KM = 3000, SOON_DAYS = 90;       // «Скоро»: осталось ≤ 3000 км или ≤ 90 дней

const has = (t, re) => re.test(t);

export const PLAN = [
  {
    id: 'oil', name: 'Масло двигателя и масляный фильтр', node: 'engine', km: 10000, months: 12,
    note: 'Для M111 и старого мотора — не реже раза в год, даже при малом пробеге.',
    match: t => has(t, /масл/) && !has(t, /кпп|коробк|редукт|гур|тормоз|доливк/),
    done: 'Замена масла + масляный фильтр',
  },
  {
    id: 'air', name: 'Воздушный фильтр', node: 'engine', km: 20000, months: 24,
    note: 'В пыльном городе лучше чаще — вместе с каждой второй заменой масла.',
    match: t => has(t, /воздуш|фильтр\S* воздух/),
    done: 'Воздушный фильтр',
  },
  {
    id: 'plugs', name: 'Свечи зажигания', node: 'engine', km: 30000, months: 36,
    note: 'Обычные никелевые свечи. Иридиевые служат дольше — тогда норматив можно увеличить.',
    match: t => has(t, /свеч/),
    done: 'Замена свечей зажигания',
  },
  {
    id: 'brakefluid', name: 'Тормозная жидкость', node: 'brakes', km: null, months: 24,
    note: 'Mercedes: замена раз в 2 года независимо от пробега — жидкость набирает воду.',
    match: t => has(t, /тормозн\S* жидк|жидк\S* тормоз|\bdot\s?4/),
    done: 'Замена тормозной жидкости',
  },
  {
    id: 'coolant', name: 'Антифриз', node: 'engine', km: null, months: 36,
    note: 'Полная замена раз в 3 года; доливка не считается.',
    match: t => has(t, /антифриз|тосол|охлаждающ/) && !has(t, /долив/),
    done: 'Замена антифриза',
  },
  {
    id: 'chain', name: 'Цепь ГРМ и натяжитель: проверка', node: 'engine', km: 200000, months: null,
    note: 'Заводского срока нет. Обычно растяжение цепи проверяют около 200 000 км и меняют на 200–300 тыс. км по состоянию.',
    match: t => has(t, /(^|[^с])цеп[ьи]|натяжител\S* цеп/),
    done: 'Проверка/замена цепи ГРМ и натяжителя',
  },
  {
    id: 'insurance', name: 'Страховка (ОГПО)', node: 'other', km: null, months: 12,
    note: 'Полис действует год — отметьте дату покупки.',
    match: t => has(t, /страхов|огпо|полис/),
    done: 'Страховка ОГПО',
  },
  {
    id: 'inspection', name: 'Техосмотр', node: 'other', km: null, months: 12,
    note: 'Для машин 2019 года и старше — каждый год.',
    match: t => has(t, /техосм|тех\.?\s?осмотр/),
    done: 'Техосмотр',
  },
];

const addMonths = (d, m) => { const x = new Date(d); x.setMonth(x.getMonth() + m); return x; };

// Текущий пробег: самое свежее показание — отметка пробега или запись с пробегом.
export function currentKm(recs, odo) {
  const pts = [...odo.map(o => ({ km: o.km, date: o.date })), ...recs.filter(r => r.km && r.date).map(r => ({ km: r.km, date: r.date }))];
  if (!pts.length) return null;
  const km = Math.max(...pts.map(p => p.km));
  const date = pts.filter(p => p.km === km).sort((a, b) => b.date - a.date)[0].date;
  return { km, date };
}

export function computePlan(recs, odo) {
  const cur = currentKm(recs, odo), now = new Date();
  return PLAN.map(p => {
    const last = recs.filter(r => p.match(r.item.toLowerCase()))
      .sort((a, b) => (b.date || 0) - (a.date || 0) || (b.km || b.kmEst || 0) - (a.km || a.kmEst || 0))[0];
    const it = { ...p, last, status: 'none', remKm: null, daysLeft: null, dueKm: null, dueDate: null, cur };
    if (!last) return it;
    const lastKm = last.km || last.kmEst || null;
    if (p.km && lastKm) { it.dueKm = lastKm + p.km; if (cur) it.remKm = it.dueKm - cur.km; }
    if (p.months && last.date) { it.dueDate = addMonths(last.date, p.months); it.daysLeft = Math.round((it.dueDate - now) / 864e5); }
    const kmD = it.remKm != null && it.remKm <= DANGER_KM, dD = it.daysLeft != null && it.daysLeft <= DANGER_DAYS;
    const kmS = it.remKm != null && it.remKm <= SOON_KM, dS = it.daysLeft != null && it.daysLeft <= SOON_DAYS;
    it.status = kmD || dD ? 'danger' : kmS || dS ? 'soon' : (it.remKm == null && it.daysLeft == null ? 'none' : 'ok');
    // доля пройденного интервала — для полоски
    const fr = [];
    if (it.remKm != null) fr.push(1 - it.remKm / p.km);
    if (it.daysLeft != null) fr.push(1 - it.daysLeft / (p.months * 30.4));
    it.used = fr.length ? Math.max(0, Math.min(1, Math.max(...fr))) : null;
    return it;
  }).sort((a, b) => rank(a) - rank(b));
}

const ORDER = { danger: 0, soon: 1, none: 2, ok: 3 };
function rank(it) {
  const k = it.remKm != null ? it.remKm : Infinity, d = it.daysLeft != null ? it.daysLeft * 30 : Infinity; // ~30 км в день для сравнения
  return ORDER[it.status] * 1e9 + Math.min(k, d);
}
