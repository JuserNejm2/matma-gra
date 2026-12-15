// All tunable game rules live here: tiers, levels, unlock rules, rewards, skins.
// Plan: PLAN.md §3.2 (tiers, decision D6) and §4 (worlds).

export type AnswerMode = 'choice3' | 'choice5' | 'typed';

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
}

export const TIERS: Tier[] = [
  { id: 'latwy', name: 'Łatwy', mode: 'choice3', timeMs: 5000, runLength: 5, bpm: 100, color: '#3ddc84', reward: 5 },
  { id: 'normalny', name: 'Normalny', mode: 'choice5', timeMs: 4000, runLength: 10, bpm: 115, color: '#38bdf8', reward: 10 },
  { id: 'trudny', name: 'Trudny', mode: 'typed', timeMs: 4000, runLength: 10, bpm: 130, color: '#facc15', reward: 20 },
  { id: 'mistrz', name: 'Mistrz', mode: 'typed', timeMs: 3000, runLength: 15, bpm: 145, color: '#f472b6', known: true, reward: 45 },
  { id: 'demon', name: 'Demon', mode: 'typed', timeMs: 2500, runLength: 25, bpm: 160, color: '#ef4444', demonOnly: true, reward: 125 },
];

export const MISTRZ = TIERS.findIndex((t) => t.known);
/** A level unlocks the next one once this tier is passed (index into TIERS). */
export const UNLOCK_NEXT_AT = 1; // Normalny
/** Levels open from the first launch (his decision 2026-12-15: products up to 50 are easy for him). */
export const OPEN_FROM_START = ['m9'];
/** In practice mode a crash sends you back to the last checkpoint, every N answers. */
export const PRACTICE_CHECKPOINT = 5;
/** Days between review runs of a known level (Mistrz passed). */
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30];
/** An answer counts as fast (automatic recall) at or under this time. */
export const FAST_MS = 3000;

export type WorldId = 'mul' | 'div' | 'mix' | 'big' | 'bigdiv';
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
];

/** Worlds planned for later stages (PLAN.md §4), shown locked on the map. */
export const SOON = ['Kwadraty i sześciany', 'Podzielność', 'Liczby pierwsze', 'NWD i NWW'];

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
