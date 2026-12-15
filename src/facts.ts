// Facts: one question with a stable id for progress tracking.
// m:a:b multiplication (unordered pair) · d:p:a division p : a · sq:n n² · cu:n n³
// pr:n "is n prime?" · dv:k:n "is n divisible by k?" · fc:n split n into prime factors
// gcd:a:b NWD · lcm:a:b NWW.
// Multiplication and division are tracked apart, because practising 7×8 does not speed up 56:8 (PLAN.md §2).

import { LEVELS, type LevelDef } from './config';
import { divisibilityRule, factorize, gcd, isPrime, lcm, range, shuffle, type Rng } from './numbers';

export { range, seeded, shuffle, type Rng } from './numbers';

export interface Question {
  factId: string;
  /** Shown in the answer panel. */
  text: string;
  /** Shown on the obstacle in the run. */
  short: string;
  answer: number;
  /** Yes/no questions show no "= ?". */
  equation: boolean;
}

export type Kind = 'mul' | 'div' | 'sq' | 'cu' | 'pr' | 'dv' | 'fc' | 'gcd' | 'lcm';

export interface Fact { kind: Kind; x: number; y: number; answer: number }

export function mulId(a: number, b: number): string {
  return a <= b ? `m:${a}:${b}` : `m:${b}:${a}`;
}

export function divId(product: number, divisor: number): string {
  return `d:${product}:${divisor}`;
}

export function factsForLevel(level: LevelDef): string[] {
  if (level.facts) return [...level.facts];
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

export function parseFact(id: string): Fact {
  const [k, xs, ys] = id.split(':');
  const x = Number(xs);
  const y = Number(ys);
  switch (k) {
    case 'm': return { kind: 'mul', x, y, answer: x * y };
    case 'd': return { kind: 'div', x, y, answer: x / y };
    case 'sq': return { kind: 'sq', x, y: 2, answer: x * x };
    case 'cu': return { kind: 'cu', x, y: 3, answer: x * x * x };
    case 'pr': return { kind: 'pr', x, y: 0, answer: isPrime(x) ? 1 : 0 };
    case 'dv': return { kind: 'dv', x, y, answer: y % x === 0 ? 1 : 0 }; // dv:k:n — x = k, y = n
    case 'fc': return { kind: 'fc', x, y: 0, answer: x };
    case 'gcd': return { kind: 'gcd', x, y, answer: gcd(x, y) };
    case 'lcm': return { kind: 'lcm', x, y, answer: lcm(x, y) };
    default: throw new Error(`Bad fact id ${id}`);
  }
}

/** The question as shown. Multiplication and NWD/NWW show the numbers in a random order. */
export function questionFor(id: string, rng: Rng): Question {
  const f = parseFact(id);
  const q = (text: string, short = text, equation = true): Question => ({ factId: id, text, short, answer: f.answer, equation });
  const [a, b] = rng() < 0.5 ? [f.x, f.y] : [f.y, f.x];
  switch (f.kind) {
    case 'mul': return q(`${a} × ${b}`);
    case 'div': return q(`${f.x} : ${f.y}`);
    case 'sq': return q(`${f.x}²`);
    case 'cu': return q(`${f.x}³`);
    case 'pr': return q(`Czy ${f.x} jest liczbą pierwszą?`, `${f.x} pierwsza?`, false);
    case 'dv': return q(`Czy ${f.y} dzieli się przez ${f.x}?`, `${f.y} : ${f.x} ?`, false);
    case 'fc': return q(`Rozłóż ${f.x} na czynniki pierwsze`, `${f.x}`, false);
    case 'gcd': return q(`NWD(${a}, ${b})`);
    case 'lcm': return q(`NWW(${a}, ${b})`);
  }
}

/** The fact with its answer, shown after a mistake (with the reason for yes/no questions). */
export function factLabel(id: string): string {
  const f = parseFact(id);
  switch (f.kind) {
    case 'mul': return `${f.x} × ${f.y} = ${f.answer}`;
    case 'div': return `${f.x} : ${f.y} = ${f.answer}`;
    case 'sq': return `${f.x}² = ${f.x} × ${f.x} = ${f.answer}`;
    case 'cu': return `${f.x}³ = ${f.x} × ${f.x} × ${f.x} = ${f.answer}`;
    case 'pr': return isPrime(f.x) ? `${f.x} — pierwsza` : f.x === 1 ? '1 — ani pierwsza, ani złożona' : `${f.x} = ${factorize(f.x).join(' · ')} — złożona`;
    case 'dv': return `${f.y} ${f.answer ? 'dzieli się' : 'nie dzieli się'} przez ${f.x}: ${divisibilityRule(f.x, f.y)}`;
    case 'fc': return `${f.x} = ${factorize(f.x).join(' · ')}`;
    case 'gcd': return `NWD(${f.x}, ${f.y}) = ${f.answer}`;
    case 'lcm': return `NWW(${f.x}, ${f.y}) = ${f.answer}`;
  }
}

/** Short reason that helps next time (shown under the fact after a mistake). */
export function factHint(id: string): string {
  const f = parseFact(id);
  if (f.kind === 'gcd' || f.kind === 'lcm') {
    return `${f.x} = ${factorize(f.x).join(' · ') || '1'},  ${f.y} = ${factorize(f.y).join(' · ') || '1'}`;
  }
  return '';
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
  const { x, y } = f;
  switch (f.kind) {
    case 'mul':
      primary.push((x + 1) * y, (x - 1) * y, x * (y + 1), x * (y - 1));
      secondary.push(x + y, swapDigits(ans), ans + 1, ans - 1, ans + 10, ans - 10, (x + 1) * (y + 1), (x - 1) * (y - 1));
      break;
    case 'div':
      primary.push(ans + 1, ans - 1);
      secondary.push(ans + 2, ans - 2, y, x - y, swapDigits(ans), ans * 10);
      break;
    case 'sq':
      primary.push((x - 1) * (x - 1), (x + 1) * (x + 1), x * (x + 1), x * (x - 1));
      secondary.push(2 * x, x * 10, swapDigits(ans), ans + 10, ans - 10);
      break;
    case 'cu':
      primary.push((x - 1) ** 3, (x + 1) ** 3, x * x, x * x * (x + 1));
      secondary.push(3 * x, x * x * 3, swapDigits(ans), ans + 10);
      break;
    case 'gcd':
      primary.push(...divisorsOf(x).filter((d) => y % d !== 0 || d < ans), ...divisorsOf(y).filter((d) => d !== ans && d < y));
      secondary.push(1, Math.min(x, y), lcm(x, y), ans * 2);
      break;
    case 'lcm':
      primary.push(x * y, ans + Math.min(x, y), ans - Math.min(x, y), ans * 2);
      secondary.push(Math.max(x, y), gcd(x, y), ans + Math.max(x, y));
      break;
    default:
      break;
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

/** True for questions that are only multiplication or division (they have a wall). */
export function isTableFact(id: string): boolean {
  return id.startsWith('m:') || id.startsWith('d:');
}

function divisorsOf(n: number): number[] {
  return range(2, n - 1).filter((d) => n % d === 0);
}

function swapDigits(n: number): number {
  if (n < 10 || n > 999) return -1;
  if (n > 99) return Number(String(n)[0] + String(n)[2] + String(n)[1]);
  const s = String(n);
  if (s[0] === s[1] || s[1] === '0') return -1;
  return Number(s[1] + s[0]);
}
