// Google Apps Script: отдаёт сайту записи с листа «Mercedes траты».
// Отдельный проект на script.google.com, развёрнут как веб-приложение (запуск от моего имени, доступ: все).
// Читается только лист SHEET; без верного кода (KEY) скрипт ничего не отдаёт.
// Настоящий код доступа и id таблицы хранятся только в самом проекте Apps Script, не здесь.
var SHEET_ID = 'ID_ТАБЛИЦЫ', SHEET = 'Mercedes траты', KEY = 'ЗАМЕНИТЕ_НА_СВОЙ_КОД';

function doGet(e) {
  if ((e.parameter.key || '') !== KEY) return json({ error: 'key' });
  var sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET);
  return json({ rows: sh.getDataRange().getDisplayValues().slice(1) });
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
