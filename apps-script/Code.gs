// Receives one row per finished run from the game and appends it to the sheet "Wyniki".
// Set up: see README.md, section "Wyniki w Arkuszu Google".
// The token is kept in Script Properties (key TOKEN), not in this file.

const SHEET = 'Wyniki';
const HEADERS = ['Czas', 'Gracz', 'Poziom', 'Stopień', 'Tryb', 'Wynik', 'Seria', 'Z ilu', 'Trafność %', 'Mediana s', 'Pomyłki', 'Sekundy'];

function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN') || '';
  if (token && body.token !== token) return ContentService.createTextOutput('forbidden');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  // Text that starts with = + - @ would become a formula in the sheet; a leading ' keeps it text.
  const text = (v, max) => {
    const s = String(v == null ? '' : v).slice(0, max || 100);
    return /^[=+\-@]/.test(s) ? "'" + s : s;
  };
  const rows = (body.rows || []).slice(0, 100).map((r) => [
    new Date(r.ts), text(r.player, 30), text(r.level), text(r.tier), text(r.mode), text(r.result),
    Number(r.reached) || 0, Number(r.length) || 0, Number(r.accuracy) || 0,
    Math.round((Number(r.medianMs) || 0) / 100) / 10, text(r.missed, 300), Number(r.seconds) || 0,
  ]);
  if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
  return ContentService.createTextOutput('ok');
}
