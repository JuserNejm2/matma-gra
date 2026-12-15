// Sends one row per finished run to the parent's Google Sheet (Apps Script web app, PLAN.md §5).
// The URL and token are typed in the parent panel on the device; they are never in the repository.
// Rows wait in a queue while offline and are sent when the network is back.

import type { RemoteRow, Save } from './progress';

const MAX_QUEUE = 500;

export function enqueue(save: Save, row: RemoteRow): void {
  if (!save.settings.remoteUrl) return;
  save.queue = [...save.queue, row].slice(-MAX_QUEUE);
}

let sending = false;

/** Tries to send the queue, one batch at a time. Returns the number of rows sent. */
export async function flush(save: Save, persist: (s: Save) => void): Promise<number> {
  const { remoteUrl, remoteToken } = save.settings;
  if (sending || !remoteUrl || save.queue.length === 0 || !navigator.onLine) return 0;
  sending = true;
  const rows = save.queue.slice(0, 50);
  try {
    // text/plain avoids a CORS preflight, which Apps Script does not answer.
    await fetch(remoteUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: remoteToken, rows }),
    });
    // Remove exactly the rows sent (rows may have been queued meanwhile).
    const sent = new Set(rows);
    save.queue = save.queue.filter((r) => !sent.has(r));
    persist(save);
    sending = false;
    if (save.queue.length) return rows.length + (await flush(save, persist));
    return rows.length;
  } catch {
    return 0;
  } finally {
    sending = false;
  }
}

export async function sendTest(save: Save): Promise<boolean> {
  const { remoteUrl, remoteToken } = save.settings;
  if (!remoteUrl) return false;
  try {
    await fetch(remoteUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        token: remoteToken,
        rows: [{ ts: new Date().toISOString(), player: save.nick, level: 'TEST', tier: '-', mode: 'test', result: 'test', reached: 0, length: 0, accuracy: 0, medianMs: 0, missed: '', seconds: 0 }],
      }),
    });
    return true;
  } catch {
    return false;
  }
}
