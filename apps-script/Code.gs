// Google Apps Script: отдаёт сайту записи с листа «Mercedes траты».
// Устанавливается в самой таблице: Расширения → Apps Script. Другие листы не читаются.
const SHEET = 'Mercedes траты';
const KEY = 'ЗАМЕНИТЕ_НА_СВОЙ_КОД';

function doGet(e) {
  if ((e.parameter.key || '') !== KEY) return json({ error: 'key' });
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET);
  const rows = sh.getDataRange().getDisplayValues().slice(1);
  return json({ rows });
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
