// Save in localStorage, plus JSON export/import (backup, or moving to another device).

import { newSave, type Save } from './progress';

const KEY = 'matma-gra.save.v1';

export function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return newSave();
    return migrate(JSON.parse(raw));
  } catch {
    return newSave();
  }
}

export function persist(save: Save): void {
  localStorage.setItem(KEY, JSON.stringify(save));
}

export function migrate(data: unknown): Save {
  const base = newSave();
  if (!data || typeof data !== 'object' || (data as Save).v !== 1) throw new Error('To nie jest zapis tej gry.');
  const d = data as Save;
  const settings = { ...base.settings, ...d.settings };
  // D11: sending to the author is on by default; a hand-made choice (shareDecided) is kept.
  if (!settings.shareDecided) settings.shareWithAuthor = true;
  return {
    ...base, ...d, settings, streak: { ...base.streak, ...d.streak },
    centralQueue: d.centralQueue ?? [], device: d.device || base.device, installed: d.installed || base.installed,
  };
}

export function exportJson(save: Save): void {
  // Settings (sheet URL, token, parent PIN) stay on this device and are not exported.
  const { settings: _settings, queue: _queue, centralQueue: _central, device: _device, ...rest } = save;
  const blob = new Blob([JSON.stringify({ ...rest, settings: {}, queue: [], centralQueue: [] }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `matma-gra-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
