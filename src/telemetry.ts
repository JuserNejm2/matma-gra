// Technical data for keeping the game working and improving it (D11): a session row at start and
// an error row when something breaks. Sent to the author's sheet only while sending is on.

import { CHANGELOG } from './changelog';
import { LEVELS } from './config';
import { currentStreak, dayKey, levelKnown, type RemoteRow, type Save } from './progress';
import { enqueueCentral, flush } from './remote';
import { persist } from './storage';

export const APP_VERSION = CHANGELOG[0].version;

/** Version as sent to the author; '-test' marks rows from test mode, so they can be filtered out. */
export const sentVersion = (save: Save): string => (save.settings.testMode ? `${APP_VERSION}-test` : APP_VERSION);

export function platform(): string {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iOS'
    : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'inny';
  const osVer = (ua.match(/OS (\d+)[_.](\d+)/) ?? ua.match(/Android (\d+)/) ?? [])[1] ?? '';
  const browser = /SamsungBrowser/.test(ua) ? 'Samsung' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox'
    : /Safari/.test(ua) ? 'Safari' : 'inna';
  return `${os}${osVer ? ' ' + osVer : ''} · ${browser}`;
}

function base(save: Save, type: 'session' | 'error'): RemoteRow {
  return {
    type, ts: new Date().toISOString(), player: save.nick, version: sentVersion(save), level: '', tier: platform(), mode: type,
    result: type, reached: 0, length: 0, accuracy: 0, medianMs: 0, missed: '', seconds: 0,
  };
}

/** One row per app start: device, screen, and how far the child is. */
export function sessionStart(save: Save): void {
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const passed = Object.values(save.levels).filter((l) => l.passed >= 0).length;
  const known = LEVELS.filter((l) => levelKnown(save, l.id)).length;
  const ores = Object.values(save.ores).reduce((a, b) => a + (b ?? 0), 0);
  const facts = Object.keys(save.facts).length;
  const info = [
    `ekran ${screen.width}x${screen.height}@${devicePixelRatio}`,
    standalone ? 'z ekranu głównego' : 'w przeglądarce',
    `język ${navigator.language}`,
    `strefa ${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
    `od ${save.installed}`,
    `seria ${currentStreak(save, dayKey())}`,
    `poziomy zaliczone ${passed}, na pamięć ${known}`,
    `działania ${facts}, bloki ${ores}`,
    `dźwięk ${save.settings.muted ? 'wył.' : 'wł.'}`,
  ].join(' · ');
  enqueueCentral(save, { ...base(save, 'session'), info });
  persist(save);
  void flush(save, persist);
}

let errorsThisSession = 0;

/** Errors in the game itself (not in the child's answers), at most 5 per launch. */
export function watchErrors(save: Save): void {
  const report = (message: string, where: string, stack: string) => {
    if (errorsThisSession++ >= 5) return;
    enqueueCentral(save, { ...base(save, 'error'), info: `${message} @ ${where} ${stack}`.slice(0, 500) });
    persist(save);
    void flush(save, persist);
  };
  window.addEventListener('error', (e) => report(String(e.message), `${e.filename?.split('/').pop()}:${e.lineno}:${e.colno}`, String(e.error?.stack ?? '').slice(0, 300)));
  window.addEventListener('unhandledrejection', (e) => report(String((e.reason as Error)?.message ?? e.reason), 'promise', String((e.reason as Error)?.stack ?? '').slice(0, 300)));
}
