// Facts: one multiplication or division fact, with a stable id for progress tracking.
// Multiplication is tracked per unordered pair (7×8 = 8×7); division per (product, divisor),
// because practising 7×8 does not speed up 56:8 (PLAN.md §2).

import { LEVELS, type LevelDef } from './config';

export type Rng = () => number;

export interface Question {
  factId: string;
  text: string;
  answer: number;
}

export function mulId(a: number, b: number): string {
  return a <= b ? `m:${a}:${b}` : `m:${b}:${a}`;
}

export function divId(product: number, divisor: number): string {
  return `d:${product}:${divisor}`;
}

export function factsForLevel(level: LevelDef): string[] {
  const ids = new Set<string>();
  const [from, to] = level.others ?? [1, 10];
  const addMul = () => level.tables.forEach((t) => range(from, to).forEach((b) => ids.add(mulId(t, b))));
  const addDiv = () => level.tables.forEach((t) => range(from, to).forEach((b) => ids.add(divId(t * b, t))));
  if (level.world === 'mul' || level.world === 'big') addMul();
  if (level.world === 'div' || level.world === 'bigdiv') addDiv();
  if (level.world === 'mix') {
    addMul();
    addDiv();
  }
  return [...ids];
}

export function levelById(id: string): LevelDef {
  const level = LEVELS.find((l) => l.id === id);
  if (!level) throw new Error(`Unknown level ${id}`);
  return level;
}

export function parseFact(id: string): { kind: 'mul' | 'div'; x: number; y: number; answer: number } {
  const [kind, xs, ys] = id.split(':');
  const x = Number(xs);
  const y = Number(ys);
  if (kind === 'm') return { kind: 'mul', x, y, answer: x * y };
  if (kind === 'd') return { kind: 'div', x, y, answer: x / y };
  throw new Error(`Bad fact id ${id}`);
}

/** The question as shown. Multiplication shows the factors in a random order. */
export function questionFor(id: string, rng: Rng): Question {
  const f = parseFact(id);
  if (f.kind === 'mul') {
    const [a, b] = rng() < 0.5 ? [f.x, f.y] : [f.y, f.x];
    return { factId: id, text: `${a} × ${b}`, answer: f.answer };
  }
  return { factId: id, text: `${f.x} : ${f.y}`, answer: f.answer };
}

export function factLabel(id: string): string {
  const f = parseFact(id);
  return f.kind === 'mul' ? `${f.x} × ${f.y} = ${f.answer}` : `${f.x} : ${f.y} = ${f.answer}`;
}

/**
 * Wrong options that a child who does not know the fact would plausibly pick:
 * a neighbouring product, the sum instead of the product, swapped digits (PLAN.md §3.3).
 * Returns `count` distinct positive numbers, none equal to the answer.
 */
export function distractors(id: string, count: number, rng: Rng): number[] {
  const f = parseFact(id);
  const ans = f.answer;
  const primary: number[] = [];
  const secondary: number[] = [];
  if (f.kind === 'mul') {
    const { x, y } = f;
    primary.push((x + 1) * y, (x - 1) * y, x * (y + 1), x * (y - 1));
    secondary.push(x + y, swapDigits(ans), ans + 1, ans - 1, ans + 10, ans - 10, (x + 1) * (y + 1), (x - 1) * (y - 1));
  } else {
    const q = ans;
    const d = f.y;
    primary.push(q + 1, q - 1);
    secondary.push(q + 2, q - 2, d, f.x - d, swapDigits(q), q * 10);
  }
  const ok = (n: number) => Number.isInteger(n) && n > 0 && n !== ans;
  const chosen: number[] = [];
  const take = (list: number[]) => {
    for (const n of shuffle(list.filter(ok), rng)) {
      if (chosen.length >= count) return;
      if (!chosen.includes(n)) chosen.push(n);
    }
  };
  // Mostly neighbours, with one "different kind of mistake" mixed in when there is room.
  take(shuffle(primary, rng).slice(0, Math.max(1, count - 1)));
  take(secondary);
  take(primary);
  let k = 2;
  while (chosen.length < count) {
    const n = ans + (k % 2 === 0 ? k / 2 : -(k + 1) / 2);
    if (ok(n) && !chosen.includes(n)) chosen.push(n);
    k++;
  }
  return chosen;
}

/** The answer plus distractors, in random order. */
export function choicesFor(q: Question, count: number, rng: Rng): number[] {
  return shuffle([q.answer, ...distractors(q.factId, count - 1, rng)], rng);
}

function swapDigits(n: number): number {
  if (n < 10 || n > 999) return -1;
  if (n > 99) return Number(String(n).slice(0, 1) + String(n)[2] + String(n)[1]);
  const s = String(n);
  if (s[0] === s[1] || s[1] === '0') return -1;
  return Number(s[1] + s[0]);
}

export function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

export function shuffle<T>(list: T[], rng: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Deterministic generator for tests. */
export function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
