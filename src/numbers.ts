// Number helpers with no game imports (used by config.ts to build question pools and by facts.ts).

export type Rng = () => number;

export function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

/** Prime factors in ascending order, e.g. 84 → [2, 2, 3, 7]. */
export function factorize(n: number): number[] {
  const out: number[] = [];
  let m = n;
  for (let d = 2; d * d <= m; d++) {
    while (m % d === 0) {
      out.push(d);
      m /= d;
    }
  }
  if (m > 1) out.push(m);
  return out;
}

export function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export function lcm(a: number, b: number): number {
  return (a / gcd(a, b)) * b;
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

/** Deterministic generator: the same seed gives the same pools on every device. */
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

/** Polish rule of thumb that decides divisibility by k, for the explanation after a mistake. */
export function divisibilityRule(k: number, n: number): string {
  const digits = String(n).split('').map(Number);
  const sum = digits.reduce((a, b) => a + b, 0);
  const last2 = n % 100;
  switch (k) {
    case 2: return `ostatnia cyfra ${n % 10} ${n % 2 === 0 ? 'jest' : 'nie jest'} parzysta`;
    case 5: return `ostatnia cyfra to ${n % 10} (przez 5 dzielą się liczby kończące się na 0 lub 5)`;
    case 10: return `ostatnia cyfra to ${n % 10} (przez 10 dzielą się liczby kończące się na 0)`;
    case 100: return `dwie ostatnie cyfry to ${String(last2).padStart(2, '0')} (przez 100 dzielą się liczby kończące się na 00)`;
    case 4: return `${String(last2).padStart(2, '0')} ${last2 % 4 === 0 ? 'dzieli się' : 'nie dzieli się'} przez 4`;
    case 3:
    case 9: return `suma cyfr ${digits.join('+')} = ${sum}${sum % k === 0 ? '' : ` nie`} dzieli się przez ${k}`;
    default: return '';
  }
}

/** Rounds away floating-point noise (0.1 + 0.2 → 0.3). */
export function clean(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

/** A number as written in a Polish school: decimal comma, a real minus sign. */
export function fmt(n: number): string {
  const s = String(clean(n)).replace('.', ',');
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** What the child typed ("−3,5") as a number, or NaN. */
export function parseTyped(s: string): number {
  const t = s.replace('−', '-').replace(',', '.');
  return t === '' || t === '-' || t === '.' ? NaN : Number(t);
}

export function sameNumber(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-9;
}

// ---------- a tiny, safe evaluator for order-of-operations questions ----------
// Expressions are stored in fact ids with letters instead of symbols, e.g. "3p4x5" = 3 + 4 × 5:
// p plus, m minus, x times, d divided by, L ( , R ) , s squared (postfix).

const OPS: Record<string, { prec: number; fn: (a: number, b: number) => number }> = {
  p: { prec: 1, fn: (a, b) => a + b },
  m: { prec: 1, fn: (a, b) => a - b },
  x: { prec: 2, fn: (a, b) => a * b },
  d: { prec: 2, fn: (a, b) => a / b },
};

function tokens(expr: string): string[] {
  const out: string[] = [];
  let num = '';
  for (const ch of expr) {
    if (ch >= '0' && ch <= '9') num += ch;
    else {
      if (num) out.push(num);
      num = '';
      if (!'pmxdLRs'.includes(ch)) throw new Error(`Bad expression ${expr}`);
      out.push(ch);
    }
  }
  if (num) out.push(num);
  return out;
}

/** Evaluates with the school order: brackets, powers, × and :, then + and −, left to right. */
export function evaluate(expr: string): number {
  const values: number[] = [];
  const ops: string[] = [];
  const apply = () => {
    const op = ops.pop()!;
    const b = values.pop()!;
    const a = values.pop()!;
    values.push(OPS[op].fn(a, b));
  };
  for (const t of tokens(expr)) {
    if (/^\d+$/.test(t)) values.push(Number(t));
    else if (t === 's') values.push(values.pop()! ** 2);
    else if (t === 'L') ops.push(t);
    else if (t === 'R') {
      while (ops.length && ops[ops.length - 1] !== 'L') apply();
      ops.pop();
    } else {
      while (ops.length && ops[ops.length - 1] !== 'L' && OPS[ops[ops.length - 1]].prec >= OPS[t].prec) apply();
      ops.push(t);
    }
  }
  while (ops.length) apply();
  if (values.length !== 1 || !Number.isFinite(values[0])) throw new Error(`Bad expression ${expr}`);
  return clean(values[0]);
}

/** The classic mistake: everything left to right, ignoring precedence (brackets still count). */
export function evaluateLeftToRight(expr: string): number {
  let flat = expr;
  // Evaluate innermost brackets first, then the rest strictly left to right.
  const ltr = (e: string): number => {
    const ts = tokens(e);
    let acc = Number(ts[0]);
    let i = 1;
    if (ts[i] === 's') {
      acc = acc ** 2;
      i++;
    }
    while (i < ts.length) {
      const op = ts[i];
      let b = Number(ts[i + 1]);
      i += 2;
      if (ts[i] === 's') {
        b = b ** 2;
        i++;
      }
      acc = OPS[op].fn(acc, b);
    }
    return acc;
  };
  for (let guard = 0; flat.includes('L') && guard < 10; guard++) {
    flat = flat.replace(/L([^LR]*)R(s?)/, (_, inner: string, sq: string) => String(sq ? ltr(inner) ** 2 : ltr(inner)));
  }
  return clean(ltr(flat));
}

/** Shows an expression id the way it is written: "3p4x5" → "3 + 4 × 5". */
export function showExpr(expr: string): string {
  return tokens(expr)
    .map((t) => ({ p: ' + ', m: ' − ', x: ' × ', d: ' : ', L: '(', R: ')', s: '²' })[t] ?? t)
    .join('');
}
