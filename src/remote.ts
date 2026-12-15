// Results rows, sent after each run to up to two Google Sheets (Apps Script web apps):
// - the parent's own sheet: URL and token typed in the parent panel on the device (PLAN.md §5);
// - the author's sheet (CENTRAL_URL): while sending is on (on by default with a notice, can be switched off; D11).
// Rows wait in a queue while offline and are sent when the network is back.

import { CENTRAL_URL } from './config';
import type { RemoteRow, Save } from './progress';

const MAX_QUEUE = 500;

export function enqueue(save: Save, row: RemoteRow): void {
  // The family's own sheet gets the plain run row; the author's also gets version and answers.
  if (save.settings.remoteUrl) {
    const { answers: _a, version: _v, ...plain } = row;
    save.queue = [...save.queue, plain].slice(-MAX_QUEUE);
  }
  if (CENTRAL_URL && save.settings.shareWithAuthor) {
    save.centralQueue = [...(save.centralQueue ?? []), { ...row, device: save.device }].slice(-MAX_QUEUE);
  }
}

/** Session and error rows: the author's sheet only. */
export function enqueueCentral(save: Save, row: RemoteRow): void {
  if (CENTRAL_URL && save.settings.shareWithAuthor) {
    save.centralQueue = [...(save.centralQueue ?? []), { ...row, device: save.device }].slice(-MAX_QUEUE);
  }
}

type Target = 'own' | 'central';
const sending: Record<Target, boolean> = { own: false, central: false };

function target(save: Save, t: Target): { url: string; token: string; rows: RemoteRow[] } {
  return t === 'own'
    ? { url: save.settings.remoteUrl, token: save.settings.remoteToken, rows: save.queue }
    : { url: save.settings.shareWithAuthor ? CENTRAL_URL : '', token: '', rows: save.centralQueue ?? [] };
}

function setRows(save: Save, t: Target, rows: RemoteRow[]): void {
  if (t === 'own') save.queue = rows;
  else save.centralQueue = rows;
}

async function post(url: string, token: string, rows: RemoteRow[]): Promise<void> {
  // text/plain avoids a CORS preflight, which Apps Script does not answer.
  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token, rows }),
  });
}

/** Sends one target's queue, one batch at a time, one send at a time. Returns the number of rows sent. */
async function flushTarget(save: Save, persist: (s: Save) => void, t: Target): Promise<number> {
  const { url, token, rows: queued } = target(save, t);
  if (sending[t] || !url || queued.length === 0 || !navigator.onLine) return 0;
  sending[t] = true;
  const rows = queued.slice(0, 50);
  try {
    await post(url, token, rows);
    // Remove exactly the rows sent (rows may have been queued meanwhile).
    const sent = new Set(rows);
    setRows(save, t, target(save, t).rows.filter((r) => !sent.has(r)));
    persist(save);
    sending[t] = false;
    return rows.length + (target(save, t).rows.length ? await flushTarget(save, persist, t) : 0);
  } catch {
    return 0;
  } finally {
    sending[t] = false;
  }
}

export async function flush(save: Save, persist: (s: Save) => void): Promise<number> {
  const [a, b] = await Promise.all([flushTarget(save, persist, 'own'), flushTarget(save, persist, 'central')]);
  return a + b;
}

export async function sendTest(save: Save): Promise<boolean> {
  const { remoteUrl, remoteToken } = save.settings;
  if (!remoteUrl) return false;
  try {
    await post(remoteUrl, remoteToken, [
      { ts: new Date().toISOString(), player: save.nick, level: 'TEST', tier: '-', mode: 'test', result: 'test', reached: 0, length: 0, accuracy: 0, medianMs: 0, missed: '', seconds: 0 },
    ]);
    return true;
  } catch {
    return false;
  }
}

/** True when this build can send to the author at all. */
export const centralAvailable = (): boolean => !!CENTRAL_URL;
