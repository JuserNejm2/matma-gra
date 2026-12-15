// Picks the facts for one run: weak, unseen and recently missed facts come more often,
// and the same fact never comes twice in a row (PLAN.md §3.3).

import { FAST_MS } from './config';
import type { Rng } from './facts';
import { stat, type Save } from './progress';

export function weight(save: Save, id: string): number {
  const s = stat(save, id);
  if (s.seen === 0) return 3;
  const errors = s.last.filter((a) => !a.ok).length;
  const lastWrong = s.last.length > 0 && !s.last[s.last.length - 1].ok ? 3 : 0;
  const slow = s.last.filter((a) => a.ok && a.ms > FAST_MS).length * 0.5;
  return 1 + errors * 1.5 + lastWrong + slow;
}

/**
 * A sequence of `length` fact ids from `pool`.
 * `first` (e.g. the fact that just caused a crash) is placed at position 1 or 2.
 * No fact repeats within the last `gap` picks, where gap = min(3, pool size - 1).
 */
export function buildRun(save: Save, pool: string[], length: number, rng: Rng, first?: string): string[] {
  if (pool.length === 0) return [];
  const gap = Math.min(3, pool.length - 1);
  const out: string[] = [];
  const w = new Map(pool.map((id) => [id, weight(save, id)]));
  const firstAt = first && pool.includes(first) ? 1 + Math.floor(rng() * 2) : -1;
  while (out.length < length) {
    if (out.length === firstAt && first && !out.slice(-gap).includes(first)) {
      out.push(first);
      continue;
    }
    const recent = new Set(out.slice(gap > 0 ? -gap : out.length));
    // The crash fact waits for its own slot, so it does not come first by chance.
    const waiting = firstAt >= 0 && out.length < firstAt && first;
    let candidates = pool.filter((id) => !recent.has(id) && id !== waiting);
    if (candidates.length === 0) candidates = pool.filter((id) => !recent.has(id));
    const total = candidates.reduce((sum, id) => sum + w.get(id)!, 0);
    let r = rng() * total;
    let pick = candidates[candidates.length - 1];
    for (const id of candidates) {
      r -= w.get(id)!;
      if (r <= 0) {
        pick = id;
        break;
      }
    }
    out.push(pick);
    // A fact picked once in this run weighs less, so one run covers more of the level.
    w.set(pick, Math.max(0.3, w.get(pick)! * 0.5));
  }
  return out;
}
