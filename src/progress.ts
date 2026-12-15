// Progress model and game rules, as pure functions over a Save (no DOM, no storage).
// Rules: PLAN.md §3.2–3.4 and decision D6.

import {
  FAST_MS, LEVELS, MISTRZ, OPEN_FROM_START, ORES, REVIEW_INTERVALS, SKINS, TIERS, UNLOCK_NEXT_AT, WORLDS,
  type LevelDef, type OreId, type WorldId,
} from './config';

export interface Answer { ok: boolean; ms: number; day: string }

export interface FactStat {
  seen: number;
  correct: number;
  /** Most recent answers, newest last (at most 6). */
  last: Answer[];
  /** Distinct days with a fast correct answer (at most 5, newest last). */
  fastDays: string[];
}

export interface LevelState {
  /** Highest tier index passed (-1 = none). */
  passed: number;
  /** Best progress per tier, 0..1. */
  best: number[];
  /** Set once Mistrz is passed: review schedule. */
  review?: { stage: number; due: string };
  /** A review run was failed: Mistrz has to be passed again. */
  refresh?: boolean;
}

export interface DayStat { ms: number; runs: number; passedRuns: number; known: boolean }

export interface RemoteRow {
  /** Absent for a run; 'session' and 'error' rows go to the author's sheet only. */
  type?: 'run' | 'session' | 'error';
  device?: string;
  version?: string;
  /** Every answer of the run: fact:ok:ms;… (for tuning difficulty). */
  answers?: string;
  /** Session and error rows: free-form details. */
  info?: string;
  ts: string; player: string; level: string; tier: string; mode: string; result: string;
  reached: number; length: number; accuracy: number; medianMs: number; missed: string; seconds: number;
}

export interface Save {
  v: 1;
  nick: string;
  skin: string;
  skins: string[];
  ores: Partial<Record<OreId, number>>;
  facts: Record<string, FactStat>;
  levels: Record<string, LevelState>;
  days: Record<string, DayStat>;
  streak: { count: number; lastDay: string };
  settings: {
    muted: boolean; remoteUrl: string; remoteToken: string; pin: string; normalVariant: string;
    /** Send results and technical data to the author (on by default, D11). */
    shareWithAuthor: boolean;
    /** Someone switched sending on or off by hand; migrations do not touch it then. */
    shareDecided: boolean;
    /** Author's test mode: everything open; progress is still recorded as usual. */
    testMode: boolean;
  };
  queue: RemoteRow[];
  /** Rows waiting for the author's sheet (only with the parent's consent). */
  centralQueue: RemoteRow[];
  /** Random id of this install, so the author can tell two children with the same nick apart. */
  device: string;
  /** Day of the first launch. */
  installed: string;
}

export function newSave(): Save {
  return {
    v: 1, nick: '', skin: 'neon', skins: ['neon'], ores: {}, facts: {}, levels: {}, days: {},
    streak: { count: 0, lastDay: '' },
    settings: { muted: false, remoteUrl: '', remoteToken: '', pin: '', normalVariant: 'b', shareWithAuthor: true, shareDecided: false, testMode: false },
    installed: dayKey(),
    queue: [],
    centralQueue: [],
    device: randomId(),
  };
}

export function randomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

// ---------- dates (local calendar days) ----------

export function dayKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

// ---------- facts ----------

export function stat(save: Save, id: string): FactStat {
  return save.facts[id] ?? { seen: 0, correct: 0, last: [], fastDays: [] };
}

export function recordAnswer(save: Save, id: string, ok: boolean, ms: number, day: string): void {
  const s = stat(save, id);
  s.seen++;
  if (ok) s.correct++;
  s.last = [...s.last, { ok, ms: Math.round(ms), day }].slice(-6);
  if (ok && ms <= FAST_MS && !s.fastDays.includes(day)) s.fastDays = [...s.fastDays, day].slice(-5);
  save.facts[id] = s;
}

/**
 * Colour level of one fact on the wall:
 * 0 not seen · 1 seen · 2 last 3 answers correct · 3 and the last one fast · 4 known
 * (fast and correct on at least 2 different days, last 3 correct).
 */
export function factLevel(save: Save, id: string): 0 | 1 | 2 | 3 | 4 {
  const s = save.facts[id];
  if (!s || s.seen === 0) return 0;
  const last3 = s.last.slice(-3);
  const allOk = last3.length > 0 && last3.every((a) => a.ok);
  if (!allOk) return 1;
  const lastFast = last3[last3.length - 1].ms <= FAST_MS;
  if (lastFast && s.fastDays.length >= 2 && last3.length >= 3) return 4;
  if (lastFast) return 3;
  return 2;
}

/** Facts sorted from weakest: recent mistakes first, then slow ones. */
export function weakest(save: Save, limit: number): { id: string; errors: number; medianMs: number }[] {
  return Object.entries(save.facts)
    .map(([id, s]) => ({ id, errors: s.last.filter((a) => !a.ok).length, medianMs: median(s.last.filter((a) => a.ok).map((a) => a.ms)) }))
    .filter((f) => f.errors > 0 || f.medianMs > FAST_MS)
    .sort((a, b) => b.errors - a.errors || b.medianMs - a.medianMs)
    .slice(0, limit);
}

export function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

// ---------- levels, tiers, worlds ----------

export function levelState(save: Save, id: string): LevelState {
  return save.levels[id] ?? { passed: -1, best: [] };
}

export function tiersFor(level: LevelDef): number[] {
  return TIERS.map((_, i) => i).filter((i) => !TIERS[i].demonOnly || level.demon);
}

export function worldUnlocked(save: Save, world: WorldId): boolean {
  const w = WORLDS.find((x) => x.id === world);
  if (!w || !w.unlockAfter || save.settings.testMode) return true;
  return levelState(save, w.unlockAfter).passed >= UNLOCK_NEXT_AT;
}

export function levelUnlocked(save: Save, id: string): boolean {
  const level = LEVELS.find((l) => l.id === id);
  if (!level || !worldUnlocked(save, level.world)) return false;
  if (OPEN_FROM_START.includes(id) || save.settings.testMode) return true;
  const inWorld = LEVELS.filter((l) => l.world === level.world);
  const idx = inWorld.findIndex((l) => l.id === id);
  // The final "whole table" level needs every earlier level of its world; others need the previous one.
  const needed = level.demon ? inWorld.slice(0, idx) : inWorld.slice(Math.max(0, idx - 1), idx);
  return needed.every((l) => levelState(save, l.id).passed >= UNLOCK_NEXT_AT);
}

export function tierUnlocked(save: Save, levelId: string, tier: number): boolean {
  const level = LEVELS.find((l) => l.id === levelId);
  if (!level || !levelUnlocked(save, levelId)) return false;
  if (!tiersFor(level).includes(tier)) return false;
  if (save.settings.testMode) return true;
  return tier === 0 || levelState(save, levelId).passed >= tier - 1;
}

/** The level counts as known: Mistrz passed and not waiting for a refresh. */
export function levelKnown(save: Save, id: string): boolean {
  const s = levelState(save, id);
  return s.passed >= MISTRZ && !s.refresh;
}

export function reviewDue(save: Save, id: string, day: string): boolean {
  const s = levelState(save, id);
  return !!s.review && !s.refresh && s.review.due <= day;
}

/** Levels whose review is due today, plus levels with a failed review that need Mistrz again. */
export function dueReviews(save: Save, day: string): string[] {
  return LEVELS.filter((l) => reviewDue(save, l.id, day) || levelState(save, l.id).refresh).map((l) => l.id);
}

// ---------- day and streak ----------

export function dayStat(save: Save, day: string): DayStat {
  return save.days[day] ?? { ms: 0, runs: 0, passedRuns: 0, known: false };
}

/** Day pass: at least one passed Mistrz (or harder) run today and no review left (D6). */
export function dayPassed(save: Save, day: string): boolean {
  return dayStat(save, day).known && dueReviews(save, day).length === 0;
}

function updateStreak(save: Save, day: string): void {
  if (!dayPassed(save, day) || save.streak.lastDay === day) return;
  save.streak.count = save.streak.lastDay === addDays(day, -1) ? save.streak.count + 1 : 1;
  save.streak.lastDay = day;
}

/** Streak as shown today: it survives until the end of the day after the last passed day. */
export function currentStreak(save: Save, day: string): number {
  const { count, lastDay } = save.streak;
  return lastDay === day || lastDay === addDays(day, -1) ? count : 0;
}

/** Time played in a run that was left before it ended. */
export function addPlayTime(save: Save, day: string, ms: number): void {
  const d = dayStat(save, day);
  d.ms += ms;
  save.days[day] = d;
}

// ---------- finishing a run ----------

export interface RunOutcome {
  levelId: string;
  tier: number;
  practice: boolean;
  passed: boolean;
  /** Correct answers in a row reached (for practice: total correct). */
  reached: number;
  ms: number;
}

export interface RunResult {
  ore: OreId;
  blocks: number;
  newTier: boolean;
  review: 'passed' | 'failed' | null;
  dayJustPassed: boolean;
  newBest: boolean;
}

export function finishRun(save: Save, o: RunOutcome, day: string): RunResult {
  const level = LEVELS.find((l) => l.id === o.levelId)!;
  const tier = TIERS[o.tier];
  const s = levelState(save, o.levelId);
  const d = dayStat(save, day);
  const wasDayPassed = dayPassed(save, day);
  const result: RunResult = { ore: level.ore, blocks: 0, newTier: false, review: null, dayJustPassed: false, newBest: false };

  d.ms += o.ms;
  d.runs++;

  const progress = Math.min(1, o.reached / tier.runLength);
  if (!o.practice && progress > (s.best[o.tier] ?? 0)) {
    s.best[o.tier] = progress;
    result.newBest = true;
  }

  if (o.practice) {
    result.blocks = Math.floor(o.reached / 4);
  } else if (o.passed) {
    d.passedRuns++;
    result.blocks = tier.reward;
    const isReview = o.tier === MISTRZ && reviewDue(save, o.levelId, day);
    if (o.tier > s.passed) {
      s.passed = o.tier;
      result.newTier = true;
    }
    if (o.tier >= MISTRZ) {
      d.known = true;
      if (isReview && s.review) {
        const stage = Math.min(s.review.stage + 1, REVIEW_INTERVALS.length - 1);
        s.review = { stage, due: addDays(day, REVIEW_INTERVALS[stage]) };
        result.review = 'passed';
      } else if (!s.review || s.refresh) {
        s.review = { stage: 0, due: addDays(day, REVIEW_INTERVALS[0]) };
      }
      s.refresh = false;
    }
  } else {
    result.blocks = Math.floor(o.reached / 3);
    if (o.tier === MISTRZ && reviewDue(save, o.levelId, day)) {
      // Failed review: the level has to be passed at Mistrz again. Nothing earned is taken away.
      s.refresh = true;
      result.review = 'failed';
    }
  }

  save.ores[level.ore] = (save.ores[level.ore] ?? 0) + result.blocks;
  save.levels[o.levelId] = s;
  save.days[day] = d;
  updateStreak(save, day);
  result.dayJustPassed = !wasDayPassed && dayPassed(save, day);
  return result;
}

// ---------- skins ----------

export function canCraft(save: Save, skinId: string): boolean {
  const skin = SKINS.find((s) => s.id === skinId);
  if (!skin || save.skins.includes(skinId)) return false;
  return Object.entries(skin.recipe).every(([ore, n]) => (save.ores[ore as OreId] ?? 0) >= (n ?? 0));
}

export function craft(save: Save, skinId: string): boolean {
  if (!canCraft(save, skinId)) return false;
  const skin = SKINS.find((s) => s.id === skinId)!;
  for (const [ore, n] of Object.entries(skin.recipe)) save.ores[ore as OreId] = (save.ores[ore as OreId] ?? 0) - (n ?? 0);
  save.skins.push(skinId);
  save.skin = skinId;
  return true;
}

export function oreName(ore: OreId): string {
  return ORES[ore].name;
}
