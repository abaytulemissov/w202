// Google Apps Script: связь сайта с листами «Mercedes траты» и «Mercedes планы».
// Отдельный проект на script.google.com, развёрнут как веб-приложение (запуск от моего имени, доступ: все).
// Трогаются только эти два листа; другие листы таблицы не читаются и не меняются.
// doGet — отдаёт записи и планы; doPost — добавляет запись, а с полем plan — сохраняет план.
var SHEET_ID = 'ID_ТАБЛИЦЫ', SHEET = 'Mercedes траты', PLANS = 'Mercedes планы';

function book() { return SpreadsheetApp.openById(SHEET_ID); }

// Доступ открытый, поэтому текст не должен стать формулой: через формулу можно было бы прочитать другие листы.
function clean(s, n) { return String(s == null ? '' : s).replace(/^[\s=+]+/, '').trim().slice(0, n); }

function doGet() {
  var b = book(), v = b.getSheetByName(SHEET).getDataRange().getDisplayValues(), p = b.getSheetByName(PLANS);
  return json({ head: v[0], rows: v.slice(1), plans: p ? p.getDataRange().getDisplayValues().slice(1) : [] });
}

function doPost(e) {
  var d = JSON.parse(e.postData.contents), lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return json(d.plan ? savePlan(d.plan) : addRow(d)); } finally { lock.releaseLock(); }
}

function addRow(d) {
  var t = clean(d.item, 300);
  if (!t) return { error: 'item' };
  var p = String(d.date || '').split('-'), dt = p.length == 3 ? new Date(+p[0], p[1] - 1, +p[2], 12) : new Date();
  var km = parseInt(d.km, 10), pr = parseInt(d.price, 10);
  book().getSheetByName(SHEET).appendRow([new Date(), dt, km > 0 ? km : 'Неизвестно', t, pr >= 0 ? pr : '', clean(d.who, 100), clean(d.node, 40)]);
  return { ok: true };
}

// План ищется по коду (столбец H): найден — строка обновляется, нет — добавляется новая.
// Строка, вписанная в таблицу вручную, кода не имеет; сайт называет её «r» + номер строки.
// Удаление — это статус «удалено»: строка остаётся в таблице, и её можно вернуть.
function savePlan(d) {
  var t = clean(d.what, 300), id = clean(d.id, 40), pr = parseInt(d.price, 10);
  if (!t || !id) return { error: 'plan' };
  var b = book(), s = b.getSheetByName(PLANS);
  if (!s) {
    s = b.insertSheet(PLANS, b.getNumSheets());
    s.appendRow(['Что планирую', 'Тип', 'Когда', 'Бюджет', 'Узел', 'Заметка', 'Статус', 'Код']);
    s.setFrozenRows(1);
  }
  var v = s.getDataRange().getDisplayValues(), n = v.length + 1;
  for (var i = 1; i < v.length; i++) if (v[i][7] ? v[i][7] == id : id == 'r' + (i + 1)) n = i + 1;
  if (n > v.length && id.charAt(0) == 'r') return { error: 'row' };
  if (n > s.getMaxRows()) s.insertRowAfter(s.getMaxRows());
  s.getRange(n, 1, 1, 8).setNumberFormats([['@', '@', '@', '0', '@', '@', '@', '@']])
    .setValues([[t, clean(d.type, 20), clean(d.when, 30), pr >= 0 ? pr : '', clean(d.node, 40), clean(d.note, 500), clean(d.status, 20), id.charAt(0) == 'r' ? 'p' + Date.now() : id]]);
  return { ok: true };
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
