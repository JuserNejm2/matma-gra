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
