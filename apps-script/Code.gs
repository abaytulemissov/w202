// Google Apps Script: связь сайта с листом «Mercedes траты».
// Отдельный проект на script.google.com, развёрнут как веб-приложение (запуск от моего имени, доступ: все).
// Читается и дополняется только лист SHEET; другие листы таблицы не трогаются.
// doGet — отдаёт записи; doPost — добавляет новую строку (как ответ формы).
var SHEET_ID = 'ID_ТАБЛИЦЫ', SHEET = 'Mercedes траты';

function sh() { return SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET); }

function doGet() {
  var v = sh().getDataRange().getDisplayValues();
  return json({ head: v[0], rows: v.slice(1) });
}

function doPost(e) {
  var d = JSON.parse(e.postData.contents), t = String(d.item || '').trim().slice(0, 300);
  if (!t) return json({ error: 'item' });
  var p = String(d.date || '').split('-'), dt = p.length == 3 ? new Date(+p[0], p[1] - 1, +p[2], 12) : new Date();
  var km = parseInt(d.km, 10), pr = parseInt(d.price, 10);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    sh().appendRow([new Date(), dt, km > 0 ? km : 'Неизвестно', t, pr >= 0 ? pr : '', String(d.who || '').trim().slice(0, 100), String(d.node || '').slice(0, 40)]);
  } finally { lock.releaseLock(); }
  return json({ ok: true });
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
