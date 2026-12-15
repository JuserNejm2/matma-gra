// Facts: one question with a stable id for progress tracking.
// m:a:b multiplication (unordered pair) · d:p:a division p : a · sq:n n² · cu:n n³
// pr:n "is n prime?" · dv:k:n "is n divisible by k?" · fc:n split n into prime factors
// gcd:a:b NWD · lcm:a:b NWW · s:m|d:a:k a × or : 10/100/1000 · rq|rr:n:d division with remainder
// (ask the quotient | the remainder) · rd:n:k rounding · fs:a:b simplify · fe:a:b:m expand · fw|fr:a:b
// improper fraction to whole part | to the fraction's numerator · fd:a:b fraction to decimal
// z:p|m:a:b integers · o:expr order of operations (letters, see numbers.ts).
// Multiplication and division are tracked apart, because practising 7×8 does not speed up 56:8 (PLAN.md §2).

import { LEVELS, type LevelDef } from './config';
import { clean, divisibilityRule, evaluate, evaluateLeftToRight, factorize, fmt, gcd, isPrime, lcm, range, showExpr, shuffle, type Rng } from './numbers';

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

export type Kind =
  | 'mul' | 'div' | 'sq' | 'cu' | 'pr' | 'dv' | 'fc' | 'gcd' | 'lcm'
  | 's' | 'rq' | 'rr' | 'rd' | 'fs' | 'fe' | 'fw' | 'fr' | 'fd' | 'z' | 'o';

export interface Fact { kind: Kind; x: number; y: number; answer: number; op?: string; m?: number; expr?: string }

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
    case 's': {
      // s:m|d:a:k — here xs is the operation, ys the number, the 4th part the power of ten.
      const a = Number(ys);
      const k = Number(id.split(':')[3]);
      return { kind: 's', x: a, y: k, op: xs, answer: clean(xs === 'm' ? a * k : a / k) };
    }
    case 'rq': return { kind: 'rq', x, y, answer: Math.floor(x / y) };
    case 'rr': return { kind: 'rr', x, y, answer: x % y };
    case 'rd': return { kind: 'rd', x, y, answer: Math.round(x / y) * y };
    case 'fs': return { kind: 'fs', x, y, answer: x / gcd(x, y) };
    case 'fe': {
      const m = Number(id.split(':')[3]);
      return { kind: 'fe', x, y, m, answer: x * m };
    }
    case 'fw': return { kind: 'fw', x, y, answer: Math.floor(x / y) };
    case 'fr': return { kind: 'fr', x, y, answer: x % y };
    case 'fd': return { kind: 'fd', x, y, answer: clean(x / y) };
    case 'z': {
      // z:p|m:a:b
      const a = Number(ys);
      const b = Number(id.split(':')[3]);
      return { kind: 'z', x: a, y: b, op: xs, answer: xs === 'p' ? a + b : a - b };
    }
    case 'o': return { kind: 'o', x: 0, y: 0, expr: xs, answer: evaluate(xs) };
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
    case 's': return q(`${fmt(f.x)} ${f.op === 'm' ? '×' : ':'} ${f.y}`);
    case 'rq': return q(`${f.x} : ${f.y} = ? r ${f.x % f.y}`, `${f.x} : ${f.y}`, false);
    case 'rr': return q(`${f.x} : ${f.y} = ${Math.floor(f.x / f.y)} r ?`, `${f.x} : ${f.y}`, false);
    case 'rd': return q(`Zaokrąglij ${f.x} do ${ROUND_NAMES[f.y]}`, `${f.x} ≈ ?`, false);
    case 'fs': return q(`Skróć: ${f.x}/${f.y} = ?/${f.y / gcd(f.x, f.y)}`, `${f.x}/${f.y}`, false);
    case 'fe': return q(`Rozszerz: ${f.x}/${f.y} = ?/${f.y * f.m!}`, `${f.x}/${f.y}`, false);
    case 'fw': return q(`${f.x}/${f.y} = ? całe i ${f.x % f.y}/${f.y}`, `${f.x}/${f.y}`, false);
    case 'fr': return q(`${f.x}/${f.y} = ${Math.floor(f.x / f.y)} i ?/${f.y}`, `${f.x}/${f.y}`, false);
    case 'fd': return q(`${f.x}/${f.y} = ? (dziesiętnie)`, `${f.x}/${f.y}`, false);
    case 'z': return q(`${signed(f.x, false)} ${f.op === 'p' ? '+' : '−'} ${signed(f.y, true)}`);
    case 'o': return q(showExpr(f.expr!));
  }
}

const ROUND_NAMES: Record<number, string> = { 10: 'dziesiątek', 100: 'setek', 1000: 'tysięcy' };

/** −7 at the start stays as is; a negative second number goes in brackets: 5 − (−3). */
function signed(n: number, bracket: boolean): string {
  return n < 0 && bracket ? `(${fmt(n)})` : fmt(n);
}

/** Questions whose text already says where the answer goes (no "= ?" added), but the answer is typed. */
export function typedPrompt(id: string): boolean {
  return /^(rq|rr|rd|fs|fe|fw|fr|fd):/.test(id);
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
    case 's': return `${fmt(f.x)} ${f.op === 'm' ? '×' : ':'} ${f.y} = ${fmt(f.answer)}`;
    case 'rq':
    case 'rr': return `${f.x} : ${f.y} = ${Math.floor(f.x / f.y)} r ${f.x % f.y}  (${Math.floor(f.x / f.y)} × ${f.y} + ${f.x % f.y} = ${f.x})`;
    case 'rd': return `${f.x} ≈ ${f.answer}`;
    case 'fs': return `${f.x}/${f.y} = ${f.answer}/${f.y / gcd(f.x, f.y)}  (dzielimy przez ${gcd(f.x, f.y)})`;
    case 'fe': return `${f.x}/${f.y} = ${f.answer}/${f.y * f.m!}  (mnożymy przez ${f.m})`;
    case 'fw':
    case 'fr': return `${f.x}/${f.y} = ${Math.floor(f.x / f.y)} i ${f.x % f.y}/${f.y}`;
    case 'fd': return `${f.x}/${f.y} = ${fmt(f.answer)}`;
    case 'z': return `${signed(f.x, false)} ${f.op === 'p' ? '+' : '−'} ${signed(f.y, true)} = ${fmt(f.answer)}`;
    case 'o': return `${showExpr(f.expr!)} = ${fmt(f.answer)}`;
  }
}

/** Short reason that helps next time (shown under the fact after a mistake). */
export function factHint(id: string): string {
  const f = parseFact(id);
  if (f.kind === 'o') return 'Najpierw nawiasy, potem potęgi, potem × i :, na końcu + i −.';
  if (f.kind === 'rd') return `Patrz na cyfrę zaraz za ${ROUND_NAMES[f.y]}: 0–4 w dół, 5–9 w górę.`;
  if (f.kind === 'z' && f.y < 0) return f.op === 'p' ? 'Dodać liczbę ujemną = odjąć.' : 'Odjąć liczbę ujemną = dodać.';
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
    case 's':
      primary.push(ans * 10, clean(ans / 10));
      secondary.push(f.op === 'm' ? x + y : x, ans * 100, clean(ans / 100));
      break;
    case 'rq':
    case 'rr':
      primary.push(ans + 1, ans - 1, f.kind === 'rq' ? x % y : Math.floor(x / y));
      secondary.push(ans + 2, y - ans);
      break;
    case 'rd':
      primary.push(Math.floor(x / y) * y, Math.ceil(x / y) * y, ans + y, ans - y);
      secondary.push(Math.round(x / (y / 10)) * (y / 10), ans * 10);
      break;
    case 'fs':
    case 'fe':
    case 'fw':
    case 'fr':
      primary.push(ans + 1, ans - 1, x, y);
      secondary.push(ans * 2, ans + 2);
      break;
    case 'fd':
      primary.push(clean(ans * 10), clean(ans / 10), clean(y / x), clean(x / 10));
      secondary.push(clean(ans + 0.1), clean(ans - 0.1), clean(ans + 0.05));
      break;
    case 'z':
      primary.push(-ans, f.op === 'p' ? x - y : x + y, ans + 1, ans - 1);
      secondary.push(ans + 2, ans - 2, Math.abs(x) + Math.abs(y));
      break;
    case 'o': {
      let wrong = ans;
      try {
        wrong = evaluateLeftToRight(f.expr!);
      } catch {
        /* expression the left-to-right reading cannot handle */
      }
      primary.push(wrong, ans + 1, ans - 1);
      secondary.push(ans + 10, ans - 10, ans * 2);
      break;
    }
    default:
      break;
  }
  const decimal = !Number.isInteger(ans);
  const negativeOk = f.kind === 'z';
  const ok = (n: number) =>
    Number.isFinite(n) && !sameish(n, ans) && (decimal ? n > 0 : Number.isInteger(n)) && (negativeOk || n > 0);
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
  // Fill with nearby numbers in the answer's own step (1, 0,1 or 0,01).
  const step = decimal ? 10 ** -Math.min(3, String(ans).split('.')[1].length) : 1;
  let k = 2;
  while (chosen.length < count && k < 500) {
    const n = clean(ans + (k % 2 === 0 ? k / 2 : -(k + 1) / 2) * step);
    if (ok(n) && !chosen.includes(n)) chosen.push(n);
    k++;
  }
  return chosen.map(clean);
}

/** The answer plus distractors, in random order. */
export function choicesFor(q: Question, count: number, rng: Rng): number[] {
  return shuffle([q.answer, ...distractors(q.factId, count - 1, rng)], rng);
}

/** True for questions that are only multiplication or division (they have a wall). */
export function isTableFact(id: string): boolean {
  return id.startsWith('m:') || id.startsWith('d:');
}

function sameish(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-9;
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
