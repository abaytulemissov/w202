import { CONFIG } from './config.js';
import { classify } from './nodes.js';
import { parsePlans, planRow } from './plans.js';

const num = s => { const d = String(s ?? '').replace(/[^\d]/g, ''); return d ? +d : null; };
const date = s => {
  const m = String(s || '').match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
};

// Строки таблицы: [отметка времени, дата, пробег, товар/услуга, цена, у кого делал, (узел)]
async function fetchRows() {
  if (CONFIG.scriptUrl) {
    try {
      const r = await fetch(CONFIG.scriptUrl, { cache: 'no-store' });
      const j = await r.json();
      if (Array.isArray(j.rows)) {
        localStorage.setItem('w202cache', JSON.stringify(j.rows));
        if (Array.isArray(j.plans)) localStorage.setItem('w202plans', JSON.stringify(j.plans));
        return { rows: j.rows, plans: j.plans, source: 'sheet' };
      }
    } catch (e) { /* нет сети — берём кэш */ }
    const cached = localStorage.getItem('w202cache');
    if (cached) return { rows: JSON.parse(cached), plans: JSON.parse(localStorage.getItem('w202plans') || '[]'), source: 'cache' };
  }
  try {
    const r = await fetch('data/seed.json', { cache: 'no-store' });
    if (r.ok) return { rows: await r.json(), source: 'seed' };
  } catch (e) { /* нет локальной копии */ }
  return { rows: [], source: 'none' };
}

// Строки «Отметка пробега» (узел «Пробег» в столбце G) — это не траты, а показания одометра.
export const ODO_ITEM = 'Отметка пробега', ODO_NODE = 'Пробег';
const isOdo = r => String(r[6] || '').trim().toLowerCase() === 'пробег' || /^отметка пробега/i.test(String(r[3] || '').trim());

export async function loadRecords() {
  const { rows, plans, source } = await fetchRows();
  const all = (rows || []).filter(r => r && String(r[3] || '').trim());
  const odo = all.filter(isOdo).map(r => ({ km: num(r[2]), date: date(r[1]) || date(r[0]) })).filter(o => o.km && o.date)
    .sort((a, b) => b.date - a.date);
  const recs = all.filter(r => !isOdo(r))
    .map((r, i) => {
      const d = date(r[1]);
      return {
        id: i,
        date: d || date(r[0]),
        dateApprox: !d,
        km: num(r[2]),
        item: String(r[3]).trim().replace(/\s+,/g, ',').replace(/,\s*$/, ''),
        price: num(r[4]),
        who: String(r[5] || '').trim().replace(/^-$/, ''),
        node: classify(r[3], r[6]),
      };
    });
  estimateKm(recs, odo);
  recs.sort((a, b) => (b.date || 0) - (a.date || 0) || (b.km || b.kmEst || 0) - (a.km || a.kmEst || 0));
  return { recs, odo, plans: parsePlans(plans), source };
}

// Если пробег не записан — оцениваем по соседним записям (линейно по дате).
function estimateKm(recs, odo = []) {
  const known = [...recs.filter(r => r.km && r.date), ...odo].sort((a, b) => a.date - b.date);
  for (const r of recs) {
    if (r.km || !r.date) continue;
    let prev = null, next = null;
    for (const k of known) { if (k.date <= r.date) prev = k; else { next = k; break; } }
    if (prev && next && next.km >= prev.km) {
      const t = (r.date - prev.date) / ((next.date - prev.date) || 1);
      r.kmEst = Math.round((prev.km + t * (next.km - prev.km)) / 100) * 100;
    }
  }
}

// Новая запись → новая строка на листе «Mercedes траты» (через тот же Apps Script).
// Тип text/plain — чтобы браузер не делал лишний предварительный запрос, который Apps Script не понимает.
export const addRecord = rec => send(rec);
// План: новый или изменённый (ищется по коду) — на лист «Mercedes планы».
export const savePlan = p => send({ plan: planRow(p) });

async function send(rec) {
  if (!CONFIG.scriptUrl) throw new Error('нет адреса таблицы');
  const r = await fetch(CONFIG.scriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(rec) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || 'таблица не приняла запись');
}
