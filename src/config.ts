// All tunable game rules live here: tiers, levels, unlock rules, rewards, skins.
// Plan: PLAN.md §3.2 (tiers, decision D6) and §4 (worlds).

import { clean, evaluate, factorize, gcd, isPrime, lcm, range, seeded, shuffle } from './numbers';

export type AnswerMode = 'choice3' | 'choice4' | 'choice5' | 'typed';

/** One of two ways to pass a tier (decision D9: Normalny as A 3 options in 3 s, or B 4 options in 4 s). */
export interface TierVariant { id: string; label: string; mode: AnswerMode; timeMs: number }

export function choiceCount(mode: AnswerMode): number {
  return mode === 'choice3' ? 3 : mode === 'choice4' ? 4 : 5;
}

export function modeText(mode: AnswerMode): string {
  return mode === 'typed' ? 'wpisujesz' : `wybór z ${choiceCount(mode)}`;
}

export interface Tier {
  id: string;
  name: string;
  mode: AnswerMode;
  /** Time to answer one question, in milliseconds. */
  timeMs: number;
  /** Correct answers in a row needed to pass. */
  runLength: number;
  bpm: number;
  color: string;
  /** Passing this tier marks the level as known (starts reviews, counts for the day). */
  known?: boolean;
  /** Only offered on levels with demon: true. */
  demonOnly?: boolean;
  /** Blocks earned for a passed run. */
  reward: number;
  /** Alternative ways to pass this tier; either one passes it. */
  variants?: TierVariant[];
}

export const TIERS: Tier[] = [
  { id: 'latwy', name: 'Łatwy', mode: 'choice3', timeMs: 5000, runLength: 5, bpm: 100, color: '#3ddc84', reward: 5 },
  {
    id: 'normalny', name: 'Normalny', mode: 'choice4', timeMs: 4000, runLength: 10, bpm: 115, color: '#38bdf8', reward: 10,
    variants: [
      { id: 'a', label: 'A', mode: 'choice3', timeMs: 3000 },
      { id: 'b', label: 'B', mode: 'choice4', timeMs: 4000 },
    ],
  },
  { id: 'trudny', name: 'Trudny', mode: 'typed', timeMs: 4000, runLength: 10, bpm: 130, color: '#facc15', reward: 20 },
  { id: 'mistrz', name: 'Mistrz', mode: 'typed', timeMs: 3000, runLength: 15, bpm: 145, color: '#f472b6', known: true, reward: 45 },
  { id: 'demon', name: 'Demon', mode: 'typed', timeMs: 2500, runLength: 25, bpm: 160, color: '#ef4444', demonOnly: true, reward: 125 },
];

export const MISTRZ = TIERS.findIndex((t) => t.known);
/** A level unlocks the next one once this tier is passed (index into TIERS). */
export const UNLOCK_NEXT_AT = 1; // Normalny
/** Levels open from the first launch (his decision 2026-12-15: products up to 50 are easy for him). */
export const OPEN_FROM_START = ['m9'];

/**
 * Parent panel code: one fixed code that the game's author gives to parents who ask (D10).
 * Only its SHA-256 is here (the repository is public); change the code by changing the hash:
 * sha256("matma-gra:" + code).
 */
/** Master code (author only): typed where the parent code goes, it switches test mode on — every world, level and tier open. */
export const MASTER_CODE_SHA256 = 'f1bba4f98b4d2acbb4f1eee965681edd2c10eb628d75e777c8ded4247bc7576e';

export const PARENT_CODE_SHA256 = '3271b5f8098ba1a45485433dbed47817932c210966f84958787357b1632e628a';

/**
 * The author's results sheet (Apps Script web app, README "Panel autora"). Rows go there only from devices
 * where a parent typed the code and agreed (D10). Empty = sending to the author is off.
 */
export const CENTRAL_URL = 'https://script.google.com/macros/s/AKfycbzioUpXW0rCAsOvgw6dskFoW9L9poin0JD3pBfRAB0uLpNSANNj1xjh_tkFmKGyWFg/exec';
/** In practice mode a crash sends you back to the last checkpoint, every N answers. */
export const PRACTICE_CHECKPOINT = 5;
/** Days between review runs of a known level (Mistrz passed). */
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30];
/** An answer counts as fast (automatic recall) at or under this time. */
export const FAST_MS = 3000;

export type WorldId =
  | 'mul' | 'div' | 'mix' | 'big' | 'bigdiv' | 'pow' | 'dvw' | 'prw' | 'gcw'
  | 'ten' | 'rem' | 'rnd' | 'frac' | 'neg' | 'ord';
/** Answer mode that replaces the tier's mode on a level: yes/no buttons, or splitting into prime factors. */
export type LevelMode = 'yesno' | 'factor';
export type OreId =
  | 'kamien' | 'wegiel' | 'miedz' | 'zelazo' | 'zloto'
  | 'lazuryt' | 'rubin' | 'szmaragd' | 'diament' | 'obsydian';

export const ORES: Record<OreId, { name: string; color: string }> = {
  kamien: { name: 'Kamień', color: '#9ca3af' },
  wegiel: { name: 'Węgiel', color: '#4b5563' },
  miedz: { name: 'Miedź', color: '#f97316' },
  zelazo: { name: 'Żelazo', color: '#e5e7eb' },
  zloto: { name: 'Złoto', color: '#facc15' },
  lazuryt: { name: 'Lazuryt', color: '#3b82f6' },
  rubin: { name: 'Rubin', color: '#ef4444' },
  szmaragd: { name: 'Szmaragd', color: '#22c55e' },
  diament: { name: 'Diament', color: '#67e8f9' },
  obsydian: { name: 'Obsydian', color: '#a855f7' },
};

export interface LevelDef {
  id: string;
  world: WorldId;
  title: string;
  /** Tables covered: for 'mul' the factor, for 'div' the divisor. 'mix' uses both. */
  tables: number[];
  /** The other factor (for 'div': the quotient) runs over this range; default 1..10. */
  others?: [number, number];
  ore: OreId;
  demon?: boolean;
  /** Extra time per question on this level (bigger numbers), in ms. */
  timeBonusMs?: number;
  /** Explicit fact ids (worlds beyond × and :). When set, tables/others are ignored. */
  facts?: string[];
  mode?: LevelMode;
  /** Extra keys on the keypad: decimal comma, minus sign. */
  keys?: (',' | '−')[];
}

const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const ALL15 = [...ALL, 11, 12, 13, 14, 15];
export const BIG_BONUS = 1000;
// ×11 first (an easy pattern), then 12 and 15, then 13 and 14.
const BIG: { t: number; ore: OreId }[] = [
  { t: 11, ore: 'zelazo' },
  { t: 12, ore: 'zloto' },
  { t: 15, ore: 'lazuryt' },
  { t: 13, ore: 'rubin' },
  { t: 14, ore: 'diament' },
];

// ---------- pools for the worlds beyond × and : (deterministic, the same on every device) ----------

const sq = (from: number, to: number) => range(from, to).map((n) => `sq:${n}`);
const cu = (from: number, to: number) => range(from, to).map((n) => `cu:${n}`);
const pr = (from: number, to: number) => range(from, to).map((n) => `pr:${n}`);

/** About half divisible by k, the rest chosen to look tempting (e.g. even but not by 4). */
function divPool(k: number, count: number): string[] {
  const rng = seeded(1000 + k);
  const lo = k === 100 ? 100 : k >= 3 && k !== 5 && k !== 10 ? 100 : 10;
  const hi = k === 100 ? 9999 : 999;
  const out = new Set<number>();
  let guard = 0;
  while (out.size < count && guard++ < 10000) {
    const n = lo + Math.floor(rng() * (hi - lo + 1));
    const yes = n % k === 0;
    const want = out.size % 2 === 0;
    if (want && !yes) {
      const m = n - (n % k);
      if (m >= lo) out.add(m);
      continue;
    }
    if (!want && yes) continue;
    // Tempting "no" answers.
    if (!want) {
      if (k === 4 && n % 2 !== 0) continue;
      if (k === 9 && n % 3 !== 0 && rng() < 0.6) continue;
      if (k === 100 && n % 10 !== 0 && rng() < 0.7) continue;
      if (k === 10 && n % 5 !== 0 && rng() < 0.5) continue;
    }
    out.add(n);
  }
  return [...out].map((n) => `dv:${k}:${n}`);
}

const composites2 = range(10, 99).filter((n) => !isPrime(n)).map((n) => `fc:${n}`);
/** 3-digit numbers whose prime factors are at most 13, except at most one (podstawa II.14). */
const composites3 = shuffle(
  range(100, 999).filter((n) => {
    const f = factorize(n);
    return f.length >= 2 && f.filter((p) => p > 10).length <= 1 && f.filter((p) => p > 13).length <= 1;
  }),
  seeded(77),
).slice(0, 60).map((n) => `fc:${n}`);

function pairPool(seed: number, count: number, lo: number, hi: number, kind: 'gcd' | 'lcm', ok: (a: number, b: number) => boolean): string[] {
  const rng = seeded(seed);
  const out = new Set<string>();
  let guard = 0;
  while (out.size < count && guard++ < 20000) {
    const a = lo + Math.floor(rng() * (hi - lo + 1));
    const b = lo + Math.floor(rng() * (hi - lo + 1));
    if (a >= b || !ok(a, b)) continue;
    out.add(`${kind}:${a}:${b}`);
  }
  return [...out];
}

const smallFactors = (n: number) => factorize(n).filter((p) => p > 10).length <= 1;

/** count distinct ids from make(rng), deterministic per seed. */
function pool(seed: number, count: number, make: (rng: () => number) => string | null): string[] {
  const rng = seeded(seed);
  const out = new Set<string>();
  for (let guard = 0; out.size < count && guard < 20000; guard++) {
    const id = make(rng);
    if (id) out.add(id);
  }
  return [...out];
}
const pick = <T>(rng: () => number, list: T[]): T => list[Math.floor(rng() * list.length)];
const int = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const POW10 = [10, 100, 1000];

// ×/: by 10, 100, 1000 (II.3, V.2)
const tenMulNat = pool(21, 30, (r) => `s:m:${int(r, 2, 99)}:${pick(r, POW10)}`);
const tenDivNat = pool(22, 30, (r) => {
  const k = pick(r, POW10);
  return `s:d:${int(r, 2, 99) * k}:${k}`;
});
const tenMulDec = pool(23, 30, (r) => {
  const a = clean(int(r, 1, 999) / pick(r, [10, 100]));
  return Number.isInteger(a) ? null : `s:m:${a}:${pick(r, POW10)}`;
});
const tenDivDec = pool(24, 30, (r) => {
  const a = pick(r, [int(r, 1, 99), clean(int(r, 11, 99) / 10)]);
  const k = pick(r, POW10);
  return Number.isInteger(clean(a / k)) || String(clean(a / k)).length > 6 ? null : `s:d:${a}:${k}`;
});

// Division with remainder (II.15)
const remPool = (seed: number, count: number, nLo: number, nHi: number, dLo: number, dHi: number) =>
  pool(seed, count, (r) => {
    const d = int(r, dLo, dHi);
    const n = int(r, nLo, nHi);
    if (n % d === 0 || n < d) return null;
    return `${r() < 0.5 ? 'rq' : 'rr'}:${n}:${d}`;
  });

// Rounding (I.4)
const roundPool = (seed: number, count: number, lo: number, hi: number, k: number) =>
  pool(seed, count, (r) => {
    const n = int(r, lo, hi);
    return n % k === 0 ? null : `rd:${n}:${k}`;
  });

// Fractions (IV.3–IV.9)
const fracSimplify = pool(31, 25, (r) => {
  const b = int(r, 4, 36);
  const a = int(r, 2, b - 1);
  return gcd(a, b) > 1 ? `fs:${a}:${b}` : null;
});
const fracExpand = pool(32, 25, (r) => {
  const b = int(r, 2, 10);
  const a = int(r, 1, b - 1);
  return gcd(a, b) === 1 ? `fe:${a}:${b}:${int(r, 2, 6)}` : null;
});
const fracWhole = pool(33, 30, (r) => {
  const b = int(r, 2, 9);
  const a = int(r, b + 1, b * 9);
  return a % b === 0 ? null : `${r() < 0.5 ? 'fw' : 'fr'}:${a}:${b}`;
});
const fracDecimal = pool(34, 25, (r) => {
  const b = pick(r, [2, 4, 5, 10, 20, 25, 50, 100]);
  const a = int(r, 1, b - 1);
  return gcd(a, b) === 1 || b === 10 || b === 100 ? `fd:${a}:${b}` : null;
});

// Integers (III.5): ± in a range
const intPool = (seed: number, count: number, lim: number, ops: string[]) =>
  pool(seed, count, (r) => {
    const a = int(r, -lim, lim);
    const b = int(r, -lim, lim);
    const op = pick(r, ops);
    const res = op === 'p' ? a + b : a - b;
    if (a >= 0 && b >= 0 && res >= 0) return null; // at least one negative number somewhere
    return Math.abs(res) <= lim * 2 ? `z:${op}:${a}:${b}` : null;
  });

// Order of operations (II.9); every result a whole number ≥ 0
const exprPool = (seed: number, count: number, patterns: ((r: () => number) => string)[]) =>
  pool(seed, count, (r) => {
    const e = pick(r, patterns)(r);
    try {
      const v = evaluate(e);
      return Number.isInteger(v) && v >= 0 && v <= 400 ? `o:${e}` : null;
    } catch {
      return null;
    }
  });
const n = (r: () => number, lo = 2, hi = 9) => int(r, lo, hi);
const ordNoBrackets = exprPool(41, 25, [
  (r) => `${n(r)}p${n(r)}x${n(r)}`, (r) => `${n(r)}x${n(r)}p${n(r)}`, (r) => `${n(r, 20, 60)}m${n(r)}x${n(r)}`,
  (r) => { const c = n(r); return `${n(r)}p${c * n(r)}d${c}`; }, (r) => `${n(r)}x${n(r)}m${n(r)}x${n(r)}`,
]);
const ordBrackets = exprPool(42, 25, [
  (r) => `L${n(r)}p${n(r)}Rx${n(r)}`, (r) => `${n(r)}xL${n(r, 6, 15)}m${n(r)}R`, (r) => { const c = n(r); return `L${c * n(r)}p${c}Rd${c}`; },
  (r) => `${n(r, 30, 90)}mL${n(r)}p${n(r)}Rx${n(r, 2, 4)}`, (r) => `L${n(r, 10, 20)}m${n(r)}RxL${n(r)}p${n(r)}R`,
]);
const ordPowers = exprPool(43, 20, [
  (r) => `${n(r)}sp${n(r)}`, (r) => `L${n(r, 1, 5)}p${n(r, 1, 5)}Rs`, (r) => `${n(r, 2, 5)}x${n(r)}s`,
  (r) => `${n(r)}sm${n(r)}x${n(r)}`, (r) => `${n(r, 2, 4)}s+${n(r, 2, 4)}s`.replace('+', 'p'),
]);

// Order from the research (PLAN.md §2): easy anchors first, ×6 ×7 ×8 last.
const GROUPS: { tables: number[]; ore: OreId }[] = [
  { tables: [1, 2, 10], ore: 'kamien' },
  { tables: [5], ore: 'wegiel' },
  { tables: [4], ore: 'miedz' },
  { tables: [3], ore: 'zelazo' },
  { tables: [9], ore: 'zloto' },
  { tables: [6], ore: 'lazuryt' },
  { tables: [7], ore: 'diament' },
  { tables: [8], ore: 'rubin' },
];

export const LEVELS: LevelDef[] = [
  ...GROUPS.map((g, i) => ({
    id: `m${i + 1}`,
    world: 'mul' as const,
    title: g.tables.map((t) => `×${t}`).join(' '),
    tables: g.tables,
    ore: g.ore,
  })),
  { id: 'm9', world: 'mul', title: 'Cała tabliczka', tables: ALL, ore: 'szmaragd', demon: true },
  ...GROUPS.map((g, i) => ({
    id: `d${i + 1}`,
    world: 'div' as const,
    title: g.tables.map((t) => `:${t}`).join(' '),
    tables: g.tables,
    ore: g.ore,
  })),
  { id: 'd9', world: 'div', title: 'Całe dzielenie', tables: ALL, ore: 'szmaragd', demon: true },
  { id: 'x1', world: 'mix', title: '× i : razem', tables: ALL, ore: 'obsydian', demon: true },
  // Up to 15×15 (decision D8). One second more per question: these are bigger products.
  ...BIG.map((g, i) => ({
    id: `b${i + 1}`, world: 'big' as const, title: `×${g.t}`, tables: [g.t], others: [1, 15] as [number, number], ore: g.ore, timeBonusMs: BIG_BONUS,
  })),
  { id: 'b6', world: 'big', title: 'Cała do 15×15', tables: ALL15, others: [1, 15], ore: 'obsydian', demon: true, timeBonusMs: BIG_BONUS },
  ...BIG.map((g, i) => ({
    id: `e${i + 1}`, world: 'bigdiv' as const, title: `:${g.t}`, tables: [g.t], others: [1, 15] as [number, number], ore: g.ore, timeBonusMs: BIG_BONUS,
  })),
  { id: 'e6', world: 'bigdiv', title: 'Wynik 11–15', tables: ALL, others: [11, 15], ore: 'szmaragd', timeBonusMs: BIG_BONUS },
  { id: 'e7', world: 'bigdiv', title: 'Całe dzielenie do 15', tables: ALL15, others: [1, 15], ore: 'obsydian', demon: true, timeBonusMs: BIG_BONUS },

  // Powers (D8): squares up to 20², cubes up to 10³.
  { id: 'p1', world: 'pow', title: 'Kwadraty do 10²', tables: [], facts: sq(1, 10), ore: 'kamien' },
  { id: 'p2', world: 'pow', title: 'Kwadraty 11²–15²', tables: [], facts: sq(11, 15), ore: 'zelazo', timeBonusMs: 1000 },
  { id: 'p3', world: 'pow', title: 'Kwadraty 16²–20²', tables: [], facts: sq(16, 20), ore: 'zloto', timeBonusMs: 1000 },
  { id: 'p4', world: 'pow', title: 'Sześciany do 5³', tables: [], facts: cu(1, 5), ore: 'lazuryt', timeBonusMs: 1000 },
  { id: 'p5', world: 'pow', title: 'Sześciany 6³–10³', tables: [], facts: cu(6, 10), ore: 'diament', timeBonusMs: 2000 },
  { id: 'p6', world: 'pow', title: 'Wszystkie potęgi', tables: [], facts: [...sq(1, 20), ...cu(1, 10)], ore: 'obsydian', demon: true, timeBonusMs: 2000 },

  // Divisibility rules (podstawa II.6): yes/no.
  { id: 'v1', world: 'dvw', title: 'Przez 2, 5 i 10', tables: [], facts: [...divPool(2, 16), ...divPool(5, 16), ...divPool(10, 16)], ore: 'kamien', mode: 'yesno', timeBonusMs: 1000 },
  { id: 'v2', world: 'dvw', title: 'Przez 100 i 4', tables: [], facts: [...divPool(100, 16), ...divPool(4, 20)], ore: 'miedz', mode: 'yesno', timeBonusMs: 1500 },
  { id: 'v3', world: 'dvw', title: 'Przez 3 i 9', tables: [], facts: [...divPool(3, 20), ...divPool(9, 20)], ore: 'zloto', mode: 'yesno', timeBonusMs: 2000 },
  { id: 'v4', world: 'dvw', title: 'Wszystkie cechy', tables: [], facts: [2, 3, 4, 5, 9, 10, 100].flatMap((k) => divPool(k, 16)), ore: 'obsydian', demon: true, mode: 'yesno', timeBonusMs: 2000 },

  // Primes (II.12) and prime factorisation (II.14).
  { id: 'r1', world: 'prw', title: 'Pierwsze do 30', tables: [], facts: pr(2, 30), ore: 'kamien', mode: 'yesno', timeBonusMs: 1000 },
  { id: 'r2', world: 'prw', title: 'Pierwsze 31–60', tables: [], facts: pr(31, 60), ore: 'zelazo', mode: 'yesno', timeBonusMs: 1000 },
  { id: 'r3', world: 'prw', title: 'Pierwsze 61–100', tables: [], facts: pr(61, 100), ore: 'rubin', mode: 'yesno', timeBonusMs: 1000 },
  { id: 'r4', world: 'prw', title: 'Rozkład dwucyfrowych', tables: [], facts: composites2, ore: 'szmaragd', mode: 'factor', timeBonusMs: 7000 },
  { id: 'r5', world: 'prw', title: 'Rozkład trzycyfrowych', tables: [], facts: composites3, ore: 'diament', mode: 'factor', timeBonusMs: 10000 },
  { id: 'r6', world: 'prw', title: 'Mistrz pierwszych do 100', tables: [], facts: pr(2, 100), ore: 'obsydian', demon: true, mode: 'yesno', timeBonusMs: 1000 },

  // NWD and NWW (II.11).
  { id: 'g1', world: 'gcw', title: 'NWD małych liczb', tables: [], facts: pairPool(11, 30, 4, 30, 'gcd', (a, b) => gcd(a, b) > 1), ore: 'kamien', timeBonusMs: 3000 },
  { id: 'g2', world: 'gcw', title: 'NWW małych liczb', tables: [], facts: pairPool(12, 30, 2, 15, 'lcm', (a, b) => lcm(a, b) <= 120), ore: 'miedz', timeBonusMs: 3000 },
  {
    id: 'g3', world: 'gcw', title: 'NWD i NWW do 100', tables: [], ore: 'zloto', timeBonusMs: 6000,
    facts: [...pairPool(13, 20, 10, 100, 'gcd', (a, b) => gcd(a, b) > 1), ...pairPool(14, 20, 6, 60, 'lcm', (a, b) => lcm(a, b) <= 600 && gcd(a, b) > 1)],
  },
  {
    id: 'g4', world: 'gcw', title: 'Trzycyfrowe przez rozkład', tables: [], ore: 'obsydian', demon: true, timeBonusMs: 12000,
    facts: [
      ...pairPool(15, 20, 100, 999, 'gcd', (a, b) => gcd(a, b) > 5 && smallFactors(a) && smallFactors(b)),
      ...pairPool(16, 15, 100, 400, 'lcm', (a, b) => gcd(a, b) > 10 && lcm(a, b) <= 9999 && smallFactors(a) && smallFactors(b)),
    ],
  },

  // ×/: by 10, 100, 1000
  { id: 't1', world: 'ten', title: '× 10, 100, 1000', tables: [], facts: tenMulNat, ore: 'kamien', timeBonusMs: 1000 },
  { id: 't2', world: 'ten', title: ': 10, 100, 1000', tables: [], facts: tenDivNat, ore: 'miedz', timeBonusMs: 1000 },
  { id: 't3', world: 'ten', title: 'Dziesiętne ×', tables: [], facts: tenMulDec, ore: 'zloto', timeBonusMs: 3000, keys: [','] },
  { id: 't4', world: 'ten', title: 'Dziesiętne :', tables: [], facts: tenDivDec, ore: 'lazuryt', timeBonusMs: 3000, keys: [','] },
  { id: 't5', world: 'ten', title: 'Wszystko × i : 10, 100, 1000', tables: [], facts: [...tenMulNat, ...tenDivNat, ...tenMulDec, ...tenDivDec], ore: 'obsydian', demon: true, timeBonusMs: 3000, keys: [','] },

  // Division with remainder
  { id: 'q1', world: 'rem', title: 'Reszta w tabliczce', tables: [], facts: remPool(51, 30, 10, 89, 2, 9), ore: 'zelazo', timeBonusMs: 3000 },
  { id: 'q2', world: 'rem', title: 'Reszta do 150', tables: [], facts: remPool(52, 30, 40, 150, 3, 12), ore: 'rubin', timeBonusMs: 4000 },
  { id: 'q3', world: 'rem', title: 'Mistrz reszty', tables: [], facts: [...remPool(51, 30, 10, 89, 2, 9), ...remPool(52, 30, 40, 150, 3, 12)], ore: 'obsydian', demon: true, timeBonusMs: 4000 },

  // Rounding
  { id: 'n1', world: 'rnd', title: 'Do dziesiątek', tables: [], facts: roundPool(61, 25, 11, 999, 10), ore: 'kamien', timeBonusMs: 2000 },
  { id: 'n2', world: 'rnd', title: 'Do setek', tables: [], facts: roundPool(62, 25, 101, 9999, 100), ore: 'zloto', timeBonusMs: 2000 },
  { id: 'n3', world: 'rnd', title: 'Do tysięcy', tables: [], facts: roundPool(63, 25, 1001, 99999, 1000), ore: 'diament', timeBonusMs: 3000 },
  { id: 'n4', world: 'rnd', title: 'Zaokrąglanie — mistrz', tables: [], facts: [...roundPool(61, 25, 11, 999, 10), ...roundPool(62, 25, 101, 9999, 100), ...roundPool(63, 25, 1001, 99999, 1000)], ore: 'obsydian', demon: true, timeBonusMs: 3000 },

  // Fractions
  { id: 'u1', world: 'frac', title: 'Skracanie', tables: [], facts: fracSimplify, ore: 'miedz', timeBonusMs: 3000 },
  { id: 'u2', world: 'frac', title: 'Rozszerzanie', tables: [], facts: fracExpand, ore: 'zelazo', timeBonusMs: 3000 },
  { id: 'u3', world: 'frac', title: 'Całości', tables: [], facts: fracWhole, ore: 'zloto', timeBonusMs: 3000 },
  { id: 'u4', world: 'frac', title: 'Na dziesiętne', tables: [], facts: fracDecimal, ore: 'lazuryt', timeBonusMs: 3000, keys: [','] },
  { id: 'u5', world: 'frac', title: 'Ułamki — mistrz', tables: [], facts: [...fracSimplify, ...fracExpand, ...fracWhole, ...fracDecimal], ore: 'obsydian', demon: true, timeBonusMs: 4000, keys: [','] },

  // Integers
  { id: 'z1', world: 'neg', title: 'Dodawanie do 10', tables: [], facts: intPool(71, 25, 10, ['p']), ore: 'kamien', timeBonusMs: 1000, keys: ['−'] },
  { id: 'z2', world: 'neg', title: 'Odejmowanie do 10', tables: [], facts: intPool(72, 25, 10, ['m']), ore: 'wegiel', timeBonusMs: 1000, keys: ['−'] },
  { id: 'z3', world: 'neg', title: '+ i − do 20', tables: [], facts: intPool(73, 30, 20, ['p', 'm']), ore: 'rubin', timeBonusMs: 2000, keys: ['−'] },
  { id: 'z4', world: 'neg', title: 'Ujemne — mistrz', tables: [], facts: [...intPool(71, 25, 10, ['p']), ...intPool(72, 25, 10, ['m']), ...intPool(73, 30, 20, ['p', 'm'])], ore: 'obsydian', demon: true, timeBonusMs: 2000, keys: ['−'] },

  // Order of operations
  { id: 'k1', world: 'ord', title: 'Najpierw × i :', tables: [], facts: ordNoBrackets, ore: 'miedz', timeBonusMs: 5000 },
  { id: 'k2', world: 'ord', title: 'Nawiasy', tables: [], facts: ordBrackets, ore: 'zloto', timeBonusMs: 6000 },
  { id: 'k3', world: 'ord', title: 'Z potęgami', tables: [], facts: ordPowers, ore: 'diament', timeBonusMs: 6000 },
  { id: 'k4', world: 'ord', title: 'Kolejność — mistrz', tables: [], facts: [...ordNoBrackets, ...ordBrackets, ...ordPowers], ore: 'obsydian', demon: true, timeBonusMs: 7000 },
];

export interface WorldDef {
  id: WorldId | 'soon';
  name: string;
  /** Level that must reach UNLOCK_NEXT_AT before this world opens. */
  unlockAfter?: string;
}

export const WORLDS: WorldDef[] = [
  { id: 'mul', name: 'Mnożenie' },
  { id: 'div', name: 'Dzielenie', unlockAfter: 'm9' },
  { id: 'mix', name: 'Mistrz tabliczki', unlockAfter: 'd9' },
  { id: 'big', name: '× do 15', unlockAfter: 'm9' },
  { id: 'bigdiv', name: ': do 15', unlockAfter: 'b6' },
  { id: 'pow', name: 'Potęgi', unlockAfter: 'm9' },
  { id: 'dvw', name: 'Podzielność', unlockAfter: 'd9' },
  { id: 'prw', name: 'Pierwsze', unlockAfter: 'v4' },
  { id: 'gcw', name: 'NWD i NWW', unlockAfter: 'r4' },
  { id: 'ten', name: '×10 ×100', unlockAfter: 'm9' },
  { id: 'rem', name: 'Reszta', unlockAfter: 'd9' },
  { id: 'rnd', name: 'Zaokrąglanie', unlockAfter: 'm9' },
  { id: 'frac', name: 'Ułamki', unlockAfter: 'd9' },
  { id: 'neg', name: 'Ujemne', unlockAfter: 'm9' },
  { id: 'ord', name: 'Kolejność', unlockAfter: 'd9' },
];

/** How each world opens, in the child's words (map hint and the rules page). */
export function unlockHint(world: WorldDef): string {
  if (!world.unlockAfter) return 'otwarty od początku';
  const level = LEVELS.find((l) => l.id === world.unlockAfter)!;
  const worldName = WORLDS.find((w) => w.id === level.world)!.name;
  return `zalicz „${level.title}” (${worldName}) na stopniu Normalny`;
}

/** Worlds planned for later stages (PLAN.md §4), shown locked on the map. */
export const SOON: string[] = [];

export interface Skin {
  id: string;
  name: string;
  fill: string;
  glow: string;
  inner: string;
  recipe: Partial<Record<OreId, number>>;
}

export const SKINS: Skin[] = [
  { id: 'neon', name: 'Neon', fill: '#22d3ee', glow: '#22d3ee', inner: '#0e7490', recipe: {} },
  { id: 'lawa', name: 'Lawa', fill: '#fb923c', glow: '#f97316', inner: '#9a3412', recipe: { kamien: 20, wegiel: 20 } },
  { id: 'las', name: 'Las', fill: '#4ade80', glow: '#22c55e', inner: '#166534', recipe: { miedz: 30, zelazo: 30 } },
  { id: 'zloto', name: 'Złota', fill: '#fde047', glow: '#facc15', inner: '#a16207', recipe: { zloto: 60 } },
  { id: 'ocean', name: 'Ocean', fill: '#60a5fa', glow: '#3b82f6', inner: '#1e3a8a', recipe: { lazuryt: 60 } },
  { id: 'diament', name: 'Diamentowa', fill: '#a5f3fc', glow: '#67e8f9', inner: '#0891b2', recipe: { diament: 80 } },
  { id: 'rubin', name: 'Rubinowa', fill: '#f87171', glow: '#ef4444', inner: '#7f1d1d', recipe: { rubin: 80 } },
  { id: 'cien', name: 'Cień', fill: '#c084fc', glow: '#a855f7', inner: '#3b0764', recipe: { obsydian: 150, szmaragd: 100 } },
];
