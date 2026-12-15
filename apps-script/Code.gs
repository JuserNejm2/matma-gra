/**
 * @OnlyCurrentDoc
 * The line above limits this script's permission to this one spreadsheet (not the whole Drive).
 */
// Receives one row per finished run from the game and appends it to the sheet "Wyniki".
// The same script serves a family's own sheet and the author's sheet (README: "Wyniki w Arkuszu Google",
// "Panel autora"). The sheet "Gracze" is a summary per child, built by formulas on first use.
// Optional token in Script Properties (key TOKEN); leave it empty for the author's sheet.
//
// Safety: the web app URL is public, so anyone can POST to it. It can only append validated rows to
// this spreadsheet: there is no doGet (nothing can be read through the URL), rows that do not look
// like game results are dropped, text cannot become a formula, and appending stops at MAX_ROWS.

const SHEET = 'Wyniki';
const SUMMARY = 'Gracze';
const HEADERS = ['Czas', 'Gracz', 'Poziom', 'Stopień', 'Tryb', 'Wynik', 'Seria', 'Z ilu', 'Trafność %', 'Mediana s', 'Pomyłki', 'Sekundy', 'Urządzenie', 'Wersja', 'Odpowiedzi'];
// Technical rows (only in the author's sheet): one per app start, one per error in the game.
const SESSIONS = 'Sesje';
const ERRORS = 'Błędy';
const TECH_HEADERS = ['Czas', 'Gracz', 'Urządzenie', 'Wersja', 'System i przeglądarka', 'Szczegóły'];
const MAX_ROWS = 200000;
const MODES = ['bieg', 'trening', 'powtórka', 'test'];
const RESULTS = ['zaliczony', 'rozbicie', 'test'];

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return ContentService.createTextOutput('bad request');
  }
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN') || '';
  if (token && body.token !== token) return ContentService.createTextOutput('forbidden');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (sheet.getLastRow() === 0 || sheet.getLastColumn() < HEADERS.length) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  }
  ensureSummary(ss);
  if (sheet.getLastRow() >= MAX_ROWS) return ContentService.createTextOutput('full');

  // Text that starts with = + - @ would become a formula in the sheet; a leading ' keeps it text.
  const text = (v, max) => {
    const s = String(v == null ? '' : v).slice(0, max || 60);
    return /^[=+\-@]/.test(s) ? "'" + s : s;
  };
  const num = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));
  const now = Date.now();
  const all = (Array.isArray(body.rows) ? body.rows : []).slice(0, 50)
    .filter((r) => r && typeof r === 'object')
    .filter((r) => !r.device || /^[A-Z0-9]{6}$/.test(String(r.device)))
    .filter((r) => {
      const t = new Date(r.ts).getTime();
      return t > now - 30 * 864e5 && t < now + 864e5; // within the last 30 days, at most a day ahead
    });
  appendTech(ss, SESSIONS, all.filter((r) => r.type === 'session'), text);
  appendTech(ss, ERRORS, all.filter((r) => r.type === 'error'), text);
  const rows = all
    .filter((r) => !r.type || r.type === 'run')
    .filter((r) => MODES.indexOf(r.mode) >= 0 && RESULTS.indexOf(r.result) >= 0)
    .map((r) => [
      new Date(r.ts), text(r.player, 30), text(r.level), text(r.tier, 20), text(r.mode, 12), text(r.result, 12),
      num(r.reached, 1000), num(r.length, 1000), num(r.accuracy, 100),
      Math.round(num(r.medianMs, 600000) / 100) / 10, text(r.missed, 300), num(r.seconds, 36000), text(r.device, 6),
      text(r.version, 10), text(r.answers, 1500),
    ]);
  if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
  return ContentService.createTextOutput('ok');
}

function appendTech(ss, name, list, text) {
  if (!list.length) return;
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, TECH_HEADERS.length).setValues([TECH_HEADERS]);
    sheet.setFrozenRows(1);
  }
  if (sheet.getLastRow() >= MAX_ROWS) return;
  const rows = list.map((r) => [new Date(r.ts), text(r.player, 30), text(r.device, 6), text(r.version, 10), text(r.tier, 60), text(r.info, 500)]);
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, TECH_HEADERS.length).setValues(rows);
}

/** Per child: runs, minutes, last play; and every level passed at Mistrz (known by heart). */
function ensureSummary(ss) {
  const s = ss.getSheetByName(SUMMARY) || ss.insertSheet(SUMMARY);
  // Rebuild when new, or when the formulas show an error (e.g. written with the wrong separator).
  const a1 = s.getRange('A1');
  if (a1.getFormula() && a1.getDisplayValue().indexOf('#') !== 0) return;
  // Sheets in locales with a decimal comma (Polish too) separate formula arguments with ";".
  const sep = /^(pl|de|fr|es|it|pt|nl|cs|sk|ru|uk|sv|da|fi|nb|tr|hu|ro|hr|sl|lt|lv|et|bg|el)/.test(ss.getSpreadsheetLocale()) ? ';' : ',';
  a1.setFormula(
    '=QUERY(Wyniki!A:O' + sep + ' "select M, B, count(A), sum(L)/60, max(A) where A is not null group by M, B order by max(A) desc ' +
    "label M 'Urządzenie', B 'Gracz', count(A) 'Biegi', sum(L)/60 'Minuty', max(A) 'Ostatnio'\"" + sep + ' 1)',
  );
  s.getRange('H1').setFormula(
    '=QUERY(Wyniki!A:O' + sep + " \"select M, B, C, max(A) where (D starts with 'Mistrz' or D = 'Demon') and F = 'zaliczony' " +
    "group by M, B, C order by M, max(A) label M 'Urządzenie', B 'Gracz', C 'Umie na pamięć', max(A) 'Kiedy'\"" + sep + ' 1)',
  );
}
