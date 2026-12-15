// Receives one row per finished run from the game and appends it to the sheet "Wyniki".
// The same script serves a family's own sheet and the author's sheet (README: "Wyniki w Arkuszu Google",
// "Panel autora"). The sheet "Gracze" is a summary per child, built by formulas on first use.
// Optional token in Script Properties (key TOKEN); leave it empty for the author's sheet.

const SHEET = 'Wyniki';
const SUMMARY = 'Gracze';
const HEADERS = ['Czas', 'Gracz', 'Poziom', 'Stopień', 'Tryb', 'Wynik', 'Seria', 'Z ilu', 'Trafność %', 'Mediana s', 'Pomyłki', 'Sekundy', 'Urządzenie'];

function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN') || '';
  if (token && body.token !== token) return ContentService.createTextOutput('forbidden');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (sheet.getLastRow() === 0 || sheet.getLastColumn() < HEADERS.length) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  }
  ensureSummary(ss);

  // Text that starts with = + - @ would become a formula in the sheet; a leading ' keeps it text.
  const text = (v, max) => {
    const s = String(v == null ? '' : v).slice(0, max || 100);
    return /^[=+\-@]/.test(s) ? "'" + s : s;
  };
  const rows = (body.rows || []).slice(0, 100).map((r) => [
    new Date(r.ts), text(r.player, 30), text(r.level), text(r.tier), text(r.mode), text(r.result),
    Number(r.reached) || 0, Number(r.length) || 0, Number(r.accuracy) || 0,
    Math.round((Number(r.medianMs) || 0) / 100) / 10, text(r.missed, 300), Number(r.seconds) || 0, text(r.device, 12),
  ]);
  if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
  return ContentService.createTextOutput('ok');
}

/** Per child: runs, minutes, last play; and every level passed at Mistrz (known by heart). */
function ensureSummary(ss) {
  if (ss.getSheetByName(SUMMARY)) return;
  const s = ss.insertSheet(SUMMARY);
  s.getRange('A1').setFormula(
    "=QUERY(Wyniki!A:M, \"select M, B, count(A), sum(L)/60, max(A) where A is not null group by M, B order by max(A) desc " +
    "label M 'Urządzenie', B 'Gracz', count(A) 'Biegi', sum(L)/60 'Minuty', max(A) 'Ostatnio'\", 1)",
  );
  s.getRange('H1').setFormula(
    "=QUERY(Wyniki!A:M, \"select M, B, C, max(A) where (D starts with 'Mistrz' or D = 'Demon') and F = 'zaliczony' " +
    "group by M, B, C order by M, max(A) label M 'Urządzenie', B 'Gracz', C 'Umie na pamięć', max(A) 'Kiedy'\", 1)",
  );
}
