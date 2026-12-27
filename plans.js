// Планы: будущие покупки и работы. Хранятся на листе «Mercedes планы», в расходы не входят.
import { classify, NODES } from './nodes.js';

export const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const STEMS = ['янв', 'фев', 'мар', 'апр', 'ма', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

// Месяц хранится числом «год × 12 + месяц» — так его легко сравнивать.
export const monthKey = (y, m) => y * 12 + m;
export const thisMonth = () => { const d = new Date(); return monthKey(d.getFullYear(), d.getMonth()); };
export const monthName = k => k == null ? '' : `${MONTHS[k % 12]} ${Math.floor(k / 12)}`;

// Понимает «март 2027», «03.2027», «15.03.2027», «2027-03»: таблицу можно править и вручную.
export function parseWhen(s) {
  const t = String(s || '').trim().toLowerCase();
  const y = t.match(/\b(20\d\d)\b/);
  if (!y) return null;
  const word = t.match(/[а-яё]+/);
  if (word) { const i = STEMS.findIndex(x => word[0].startsWith(x)); return i < 0 ? null : monthKey(+y[1], i); }
  const m = t.match(/^20\d\d[-./](\d{1,2})/) || t.match(/(\d{1,2})[-./]20\d\d$/);
  return m && +m[1] >= 1 && +m[1] <= 12 ? monthKey(+y[1], +m[1] - 1) : null;
}

// Строка листа: [что, тип, когда, бюджет, узел, заметка, статус, код]
export function parsePlans(rows) {
  return (rows || []).map((r, i) => {
    const digits = String(r[3] || '').replace(/\D/g, ''), st = String(r[6] || '').trim().toLowerCase();
    return {
      id: String(r[7] || '').trim() || `r${i + 2}`,
      what: String(r[0] || '').trim(),
      type: /покуп/i.test(r[1]) ? 'Покупка' : 'Работа',
      when: parseWhen(r[2]),
      price: digits ? +digits : null,
      node: classify(r[0], r[4]),
      note: String(r[5] || '').trim(),
      status: st.startsWith('готов') ? 'готово' : st.startsWith('удал') ? 'удалено' : 'план',
    };
  }).filter(p => p.what && p.status !== 'удалено');
}

// То, что уходит в таблицу.
export const planRow = p => ({
  id: p.id, what: p.what, type: p.type, when: monthName(p.when), price: p.price ?? '',
  node: (NODES.find(n => n.id === p.node) || {}).name || '', note: p.note || '', status: p.status || 'план',
});

export function whenText(k) {
  if (k == null) return 'без срока';
  const d = k - thisMonth();
  return d < 0 ? 'срок прошёл' : d === 0 ? 'в этом месяце' : d === 1 ? 'в следующем месяце' : `через ${d} мес.`;
}

export const byWhen = (a, b) => (a.when ?? Infinity) - (b.when ?? Infinity) || a.what.localeCompare(b.what, 'ru');
