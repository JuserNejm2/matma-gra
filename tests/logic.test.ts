import { describe, expect, it } from 'vitest';
import { choiceCount, LEVELS, MISTRZ, TIERS, UNLOCK_NEXT_AT } from '../src/config';
import { choicesFor, distractors, divId, factLabel, factsForLevel, levelById, mulId, parseFact, questionFor, seeded } from '../src/facts';
import { evaluate, evaluateLeftToRight, factorize, fmt, parseTyped, showExpr } from '../src/numbers';
import { migrate } from '../src/storage';
import {
  addDays, craft, currentStreak, dayPassed, dueReviews, factLevel, finishRun, levelKnown, levelUnlocked,
  newSave, recordAnswer, tierUnlocked, worldUnlocked, type Save,
} from '../src/progress';
import { buildRun } from '../src/scheduler';

const DAY = '2026-12-15';

function pass(save: Save, levelId: string, tier: number, day = DAY) {
  return finishRun(save, { levelId, tier, practice: false, passed: true, reached: TIERS[tier].runLength, ms: 60000 }, day);
}

describe('facts', () => {
  it('multiplication ids ignore factor order', () => {
    expect(mulId(8, 7)).toBe(mulId(7, 8));
  });

  it('every table up to 10x10 is covered by the multiplication levels, and division likewise', () => {
    const mul = new Set(LEVELS.filter((l) => l.world === 'mul').flatMap(factsForLevel));
    const div = new Set(LEVELS.filter((l) => l.world === 'div').flatMap(factsForLevel));
    for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) {
      expect(mul.has(mulId(a, b))).toBe(true);
      expect(div.has(divId(a * b, a))).toBe(true);
    }
    expect(mul.size).toBe(55);
    expect(div.size).toBe(100);
  });

  it('the worlds up to 15 cover every fact up to 15×15, with one second more per question', () => {
    const mul = new Set(LEVELS.filter((l) => l.world === 'mul' || l.world === 'big').flatMap(factsForLevel));
    const div = new Set(LEVELS.filter((l) => l.world === 'div' || l.world === 'bigdiv').flatMap(factsForLevel));
    for (let a = 1; a <= 15; a++) for (let b = 1; b <= 15; b++) {
      expect(mul.has(mulId(a, b))).toBe(true);
      expect(div.has(divId(a * b, a))).toBe(true);
    }
    expect(mul.size).toBe(120);
    expect(div.size).toBe(225);
    expect(factsForLevel(levelById('b6'))).toHaveLength(120);
    expect(factsForLevel(levelById('e7'))).toHaveLength(225);
    expect(factsForLevel(levelById('b4')).map((id) => parseFact(id).answer)).toContain(13 * 14);
    LEVELS.filter((l) => l.world === 'big' || l.world === 'bigdiv').forEach((l) => expect(l.timeBonusMs).toBe(1000));
  });

  it('the ×15 world opens after the whole table at Normalny, its division after the whole ×15', () => {
    const s = newSave();
    expect(worldUnlocked(s, 'big')).toBe(false);
    pass(s, 'm9', UNLOCK_NEXT_AT);
    expect(levelUnlocked(s, 'b1')).toBe(true);
    expect(levelUnlocked(s, 'b2')).toBe(false);
    expect(worldUnlocked(s, 'bigdiv')).toBe(false);
    for (let i = 1; i <= 5; i++) pass(s, `b${i}`, UNLOCK_NEXT_AT);
    pass(s, 'b6', UNLOCK_NEXT_AT);
    expect(levelUnlocked(s, 'e1')).toBe(true);
  });

  it('a ×7 level has the ten facts of the 7 table', () => {
    const ids = factsForLevel(levelById('m7'));
    expect(ids).toHaveLength(10);
    expect(ids.map((id) => parseFact(id).answer).sort((a, b) => a - b)).toEqual([7, 14, 21, 28, 35, 42, 49, 56, 63, 70]);
  });

  it('division answers are whole numbers up to 10', () => {
    for (const id of factsForLevel(levelById('d9'))) {
      const { answer } = parseFact(id);
      expect(Number.isInteger(answer)).toBe(true);
      expect(answer).toBeGreaterThanOrEqual(1);
      expect(answer).toBeLessThanOrEqual(10);
    }
  });

  it('distractors are distinct, positive, never the answer, for every fact and many seeds', () => {
    const all = [...factsForLevel(levelById('x1')), ...factsForLevel(levelById('b6')), ...factsForLevel(levelById('e7'))];
    for (const id of all) for (let seed = 0; seed < 20; seed++) {
      const rng = seeded(seed);
      const ds = distractors(id, 4, rng);
      const { answer } = parseFact(id);
      expect(ds).toHaveLength(4);
      expect(new Set(ds).size).toBe(4);
      ds.forEach((d) => {
        expect(d).toBeGreaterThan(0);
        expect(d).not.toBe(answer);
        expect(Number.isInteger(d)).toBe(true);
      });
    }
  });

  it('7×8 distractors are mostly neighbouring products', () => {
    const ds = distractors(mulId(7, 8), 2, seeded(1));
    const neighbours = [48, 64, 49, 63];
    expect(ds.filter((d) => neighbours.includes(d)).length).toBeGreaterThanOrEqual(1);
  });

  it('choices contain the answer exactly once', () => {
    const q = questionFor(mulId(6, 7), seeded(3));
    const c = choicesFor(q, 5, seeded(4));
    expect(c).toHaveLength(5);
    expect(c.filter((x) => x === 42)).toHaveLength(1);
  });
});

describe('fact mastery', () => {
  it('a fact is known only after fast correct answers on two different days', () => {
    const s = newSave();
    const id = mulId(7, 8);
    expect(factLevel(s, id)).toBe(0);
    recordAnswer(s, id, false, 5000, DAY);
    expect(factLevel(s, id)).toBe(1);
    recordAnswer(s, id, true, 2000, DAY);
    recordAnswer(s, id, true, 2000, DAY);
    recordAnswer(s, id, true, 2000, DAY);
    expect(factLevel(s, id)).toBe(3);
    recordAnswer(s, id, true, 2500, addDays(DAY, 1));
    expect(factLevel(s, id)).toBe(4);
  });

  it('a slow correct answer is not fast', () => {
    const s = newSave();
    const id = mulId(6, 7);
    for (let i = 0; i < 3; i++) recordAnswer(s, id, true, 3500, DAY);
    expect(factLevel(s, id)).toBe(2);
  });
});

describe('unlocking', () => {
  it('only the first level, the whole table, and their first tiers are open at the start', () => {
    const s = newSave();
    expect(levelUnlocked(s, 'm1')).toBe(true);
    expect(levelUnlocked(s, 'm9')).toBe(true);
    expect(tierUnlocked(s, 'm9', 0)).toBe(true);
    expect(tierUnlocked(s, 'm9', 1)).toBe(false);
    expect(levelUnlocked(s, 'm2')).toBe(false);
    expect(tierUnlocked(s, 'm1', 0)).toBe(true);
    expect(tierUnlocked(s, 'm1', 1)).toBe(false);
    expect(worldUnlocked(s, 'div')).toBe(false);
  });

  it('tiers open one by one, and the next level opens at Normalny', () => {
    const s = newSave();
    pass(s, 'm1', 0);
    expect(tierUnlocked(s, 'm1', 1)).toBe(true);
    expect(levelUnlocked(s, 'm2')).toBe(false);
    pass(s, 'm1', UNLOCK_NEXT_AT);
    expect(levelUnlocked(s, 'm2')).toBe(true);
  });

  it('Demon exists only on whole-table levels', () => {
    const s = newSave();
    for (let t = 0; t <= MISTRZ; t++) pass(s, 'm1', t);
    expect(tierUnlocked(s, 'm1', MISTRZ + 1)).toBe(false);
  });

  it('the whole-table level and the division world need every earlier level', () => {
    const s = newSave();
    for (let i = 1; i <= 7; i++) pass(s, `m${i}`, UNLOCK_NEXT_AT);
    expect(levelUnlocked(s, 'd9')).toBe(false);
    pass(s, 'm8', UNLOCK_NEXT_AT);
    expect(worldUnlocked(s, 'div')).toBe(false);
    pass(s, 'm9', UNLOCK_NEXT_AT);
    expect(worldUnlocked(s, 'div')).toBe(true);
    expect(levelUnlocked(s, 'd1')).toBe(true);
  });
});

describe('reviews, day pass and streak', () => {
  it('passing Mistrz marks the level known, passes the day and schedules a review tomorrow', () => {
    const s = newSave();
    const r = pass(s, 'm1', MISTRZ);
    expect(levelKnown(s, 'm1')).toBe(true);
    expect(r.dayJustPassed).toBe(true);
    expect(dayPassed(s, DAY)).toBe(true);
    expect(dueReviews(s, DAY)).toEqual([]);
    expect(dueReviews(s, addDays(DAY, 1))).toEqual(['m1']);
  });

  it('a due review blocks the day pass until it is run', () => {
    const s = newSave();
    pass(s, 'm1', MISTRZ);
    const tomorrow = addDays(DAY, 1);
    pass(s, 'm2', 0, tomorrow);
    expect(dayPassed(s, tomorrow)).toBe(false);
    const r = pass(s, 'm1', MISTRZ, tomorrow);
    expect(r.review).toBe('passed');
    expect(dayPassed(s, tomorrow)).toBe(true);
    expect(dueReviews(s, addDays(tomorrow, 2))).toEqual([]);
    expect(dueReviews(s, addDays(tomorrow, 3))).toEqual(['m1']);
  });

  it('a failed review asks for Mistrz again but takes nothing away', () => {
    const s = newSave();
    pass(s, 'm1', MISTRZ);
    const before = s.ores.kamien;
    const tomorrow = addDays(DAY, 1);
    const r = finishRun(s, { levelId: 'm1', tier: MISTRZ, practice: false, passed: false, reached: 7, ms: 20000 }, tomorrow);
    expect(r.review).toBe('failed');
    expect(levelKnown(s, 'm1')).toBe(false);
    expect(s.levels.m1.passed).toBe(MISTRZ);
    expect(s.ores.kamien).toBeGreaterThanOrEqual(before!);
    pass(s, 'm1', MISTRZ, tomorrow);
    expect(levelKnown(s, 'm1')).toBe(true);
  });

  it('a failed review keeps the day open until Mistrz is passed again on that level', () => {
    const s = newSave();
    pass(s, 'm1', MISTRZ);
    const tomorrow = addDays(DAY, 1);
    finishRun(s, { levelId: 'm1', tier: MISTRZ, practice: false, passed: false, reached: 3, ms: 9000 }, tomorrow);
    pass(s, 'm2', MISTRZ, tomorrow);
    expect(dueReviews(s, tomorrow)).toEqual(['m1']);
    expect(dayPassed(s, tomorrow)).toBe(false);
    pass(s, 'm1', MISTRZ, tomorrow);
    expect(dayPassed(s, tomorrow)).toBe(true);
  });

  it('the streak counts consecutive passed days and resets after a gap', () => {
    const s = newSave();
    pass(s, 'm1', MISTRZ, DAY);
    pass(s, 'm1', MISTRZ, addDays(DAY, 1));
    expect(currentStreak(s, addDays(DAY, 1))).toBe(2);
    expect(currentStreak(s, addDays(DAY, 2))).toBe(2);
    expect(currentStreak(s, addDays(DAY, 3))).toBe(0);
    pass(s, 'm1', MISTRZ, addDays(DAY, 5));
    expect(s.streak.count).toBe(1);
  });

  it('crafting spends ores and selects the skin', () => {
    const s = newSave();
    s.ores = { kamien: 25, wegiel: 20 };
    expect(craft(s, 'lawa')).toBe(true);
    expect(s.ores).toEqual({ kamien: 5, wegiel: 0 });
    expect(s.skin).toBe('lawa');
    expect(craft(s, 'lawa')).toBe(false);
  });
});

describe('scheduler', () => {
  const pool = factsForLevel(levelById('m7'));

  it('builds a run of the right length with no fact twice in a row', () => {
    const run = buildRun(newSave(), pool, 25, seeded(7));
    expect(run).toHaveLength(25);
    for (let i = 1; i < run.length; i++) expect(run[i]).not.toBe(run[i - 1]);
  });

  it('puts the fact that caused the crash at position 2 or 3, never first', () => {
    const s = newSave();
    recordAnswer(s, mulId(7, 8), false, 4000, DAY);
    for (let seed = 0; seed < 300; seed++) {
      const run = buildRun(s, pool, 10, seeded(seed), mulId(7, 8));
      expect(run[0]).not.toBe(mulId(7, 8));
      expect(run.slice(1, 3)).toContain(mulId(7, 8));
    }
  });

  it('asks weak facts more often than known ones', () => {
    const s = newSave();
    for (const id of pool) for (let i = 0; i < 3; i++) recordAnswer(s, id, true, 1500, DAY);
    recordAnswer(s, mulId(7, 8), false, 4000, DAY);
    let weak = 0;
    let known = 0;
    for (let seed = 0; seed < 200; seed++) {
      const run = buildRun(s, pool, 10, seeded(seed));
      weak += run.filter((id) => id === mulId(7, 8)).length;
      known += run.filter((id) => id === mulId(7, 2)).length;
    }
    expect(weak).toBeGreaterThan(known * 2);
  });

  it('works with a pool smaller than the gap', () => {
    const run = buildRun(newSave(), [mulId(1, 1), mulId(1, 2)], 6, seeded(1));
    expect(run).toHaveLength(6);
    for (let i = 1; i < run.length; i++) expect(run[i]).not.toBe(run[i - 1]);
  });
});

describe('worlds beyond × and :', () => {
  const newLevels = LEVELS.filter((l) => ['pow', 'dvw', 'prw', 'gcw'].includes(l.world));

  it('every new level has a pool of distinct, parseable questions', () => {
    for (const l of newLevels) {
      const ids = factsForLevel(l);
      expect(ids.length, l.id).toBeGreaterThanOrEqual(5);
      expect(new Set(ids).size, l.id).toBe(ids.length);
      ids.forEach((id) => expect(() => questionFor(id, seeded(1))).not.toThrow());
    }
  });

  it('powers: squares up to 20², cubes up to 10³', () => {
    expect(parseFact('sq:17').answer).toBe(289);
    expect(parseFact('cu:6').answer).toBe(216);
    expect(factsForLevel(levelById('p6'))).toHaveLength(30);
    for (const id of factsForLevel(levelById('p6'))) {
      const ds = distractors(id, 4, seeded(2));
      expect(new Set(ds).size).toBe(4);
      ds.forEach((d) => expect(d).not.toBe(parseFact(id).answer));
    }
  });

  it('divisibility pools are about half yes and half no, and the answers are right', () => {
    for (const id of ['v1', 'v2', 'v3', 'v4']) {
      const facts = factsForLevel(levelById(id)).map(parseFact);
      const yes = facts.filter((f) => f.answer === 1).length;
      expect(yes / facts.length, id).toBeGreaterThan(0.3);
      expect(yes / facts.length, id).toBeLessThan(0.7);
      facts.forEach((f) => expect(f.answer).toBe(f.y % f.x === 0 ? 1 : 0));
    }
    expect(factLabel('dv:9:756')).toContain('7+5+6 = 18');
  });

  it('primes up to 100 are classified correctly', () => {
    const primes = factsForLevel(levelById('r6')).map(parseFact).filter((f) => f.answer === 1).map((f) => f.x);
    expect(primes).toHaveLength(25);
    expect(primes).toContain(97);
    expect(primes).not.toContain(91);
    expect(factLabel('pr:91')).toBe('91 = 7 · 13 — złożona');
  });

  it('3-digit factorisation numbers have at most one factor above 10 and need only the offered buttons', () => {
    for (const id of factsForLevel(levelById('r5'))) {
      const n = parseFact(id).x;
      expect(n).toBeGreaterThanOrEqual(100);
      expect(n).toBeLessThanOrEqual(999);
      const big = factorize(n).filter((p) => p > 13);
      expect(big.length).toBeLessThanOrEqual(1);
      expect(factorize(n).filter((p) => p > 10).length).toBeLessThanOrEqual(1);
    }
    expect(factLabel('fc:84')).toBe('84 = 2 · 2 · 3 · 7');
  });

  it('NWD and NWW answers are right and distractors never equal them', () => {
    expect(parseFact('gcd:12:18').answer).toBe(6);
    expect(parseFact('lcm:4:6').answer).toBe(12);
    for (const l of newLevels.filter((x) => x.world === 'gcw')) {
      for (const id of factsForLevel(l)) {
        const f = parseFact(id);
        expect(f.answer).toBeGreaterThan(1);
        const ds = distractors(id, 4, seeded(3));
        expect(new Set(ds).size).toBe(4);
        ds.forEach((d) => expect(d).not.toBe(f.answer));
      }
    }
  });

  it('worlds open in order: powers after the whole table, divisibility after whole division, primes after it, NWD after factorisation', () => {
    const s = newSave();
    expect(worldUnlocked(s, 'pow')).toBe(false);
    pass(s, 'm9', UNLOCK_NEXT_AT);
    expect(worldUnlocked(s, 'pow')).toBe(true);
    pass(s, 'd9', UNLOCK_NEXT_AT);
    expect(worldUnlocked(s, 'dvw')).toBe(true);
    expect(worldUnlocked(s, 'prw')).toBe(false);
    pass(s, 'v4', UNLOCK_NEXT_AT);
    expect(worldUnlocked(s, 'prw')).toBe(true);
    pass(s, 'r4', UNLOCK_NEXT_AT);
    expect(worldUnlocked(s, 'gcw')).toBe(true);
  });
});

describe('Normalny paths (D9)', () => {
  it('Normalny offers A: 3 options in 3 s and B: 4 options in 4 s, 10 in a row', () => {
    const n = TIERS[UNLOCK_NEXT_AT];
    expect(n.name).toBe('Normalny');
    expect(n.runLength).toBe(10);
    expect(n.variants?.map((v) => [v.id, choiceCount(v.mode), v.timeMs])).toEqual([['a', 3, 3000], ['b', 4, 4000]]);
  });

  it('four choices contain the answer once', () => {
    const q = questionFor(mulId(7, 8), seeded(5));
    const c = choicesFor(q, 4, seeded(6));
    expect(c).toHaveLength(4);
    expect(c.filter((x) => x === 56)).toHaveLength(1);
  });
});

describe('sending results', () => {
  it('sending to the author is on by default and can be switched off', async () => {
    const { enqueue } = await import('../src/remote');
    const row = { ts: '', player: 'x', level: '', tier: '', mode: '', result: '', reached: 0, length: 0, accuracy: 0, medianMs: 0, missed: '', seconds: 0, answers: 'm:7:8:1:2100' };
    const s = newSave();
    expect(s.settings.shareWithAuthor).toBe(true);
    enqueue(s, row);
    expect(s.centralQueue).toEqual([{ ...row, device: s.device }]);
    expect(s.queue).toEqual([]);
    s.settings.shareWithAuthor = false;
    enqueue(s, row);
    expect(s.centralQueue).toHaveLength(1);
  });

  it("the family's own sheet gets the run without version and answers", async () => {
    const { enqueue } = await import('../src/remote');
    const s = newSave();
    s.settings.remoteUrl = 'https://example.invalid/exec';
    enqueue(s, { ts: '', player: 'x', level: '', tier: '', mode: '', result: '', reached: 0, length: 0, accuracy: 0, medianMs: 0, missed: '', seconds: 0, answers: 'a', version: '0.6' });
    expect(s.queue[0]).not.toHaveProperty('answers');
    expect(s.queue[0]).not.toHaveProperty('version');
  });

  it('an older save gets sending switched on, unless someone switched it by hand', () => {
    const old = { ...newSave(), settings: { ...newSave().settings, shareWithAuthor: false, shareDecided: false } };
    expect(migrate(JSON.parse(JSON.stringify(old))).settings.shareWithAuthor).toBe(true);
    const decided = { ...old, settings: { ...old.settings, shareDecided: true } };
    expect(migrate(JSON.parse(JSON.stringify(decided))).settings.shareWithAuthor).toBe(false);
  });

  it('every install gets a random 6-character device id', () => {
    expect(newSave().device).toMatch(/^[A-Z2-9]{6}$/);
    expect(newSave().device).not.toBe(newSave().device);
  });
});

describe('the rest of grade 5 (D11)', () => {
  const worlds = ['ten', 'rem', 'rnd', 'frac', 'neg', 'ord'];
  const levels = LEVELS.filter((l) => worlds.includes(l.world));

  it('numbers are written the Polish way and typed answers read back', () => {
    expect(fmt(3.5)).toBe('3,5');
    expect(fmt(-7)).toBe('−7');
    expect(fmt(0.1 + 0.2)).toBe('0,3');
    expect(parseTyped('−3,5')).toBe(-3.5);
    expect(parseTyped('')).toBeNaN();
  });

  it('order of operations: brackets, powers, × and :, then + and −', () => {
    expect(evaluate('3p4x5')).toBe(23);
    expect(evaluateLeftToRight('3p4x5')).toBe(35);
    expect(evaluate('L3p4Rx5')).toBe(35);
    expect(evaluate('4sp8')).toBe(24);
    expect(evaluate('L2p3Rs')).toBe(25);
    expect(evaluate('20m6d2x3')).toBe(11);
    expect(showExpr('L3p4Rx5')).toBe('(3 + 4) × 5');
    expect(() => evaluate('alert(1)')).toThrow();
  });

  it('every new level has a full pool of valid questions with sensible wrong options', () => {
    for (const l of levels) {
      const ids = factsForLevel(l);
      expect(ids.length, l.id).toBeGreaterThanOrEqual(20);
      for (const id of ids) {
        const f = parseFact(id);
        expect(Number.isFinite(f.answer), id).toBe(true);
        const q = questionFor(id, seeded(1));
        expect(q.text.length).toBeGreaterThan(0);
        const ds = distractors(id, 4, seeded(9));
        expect(new Set(ds).size, id).toBe(4);
        ds.forEach((d) => expect(Math.abs(d - f.answer), id).toBeGreaterThan(1e-9));
      }
    }
  });

  it('answers match the grade-5 rules', () => {
    expect(parseFact('s:m:3.5:100').answer).toBe(350);
    expect(parseFact('s:d:7:10').answer).toBe(0.7);
    expect(parseFact('rq:47:6').answer).toBe(7);
    expect(parseFact('rr:47:6').answer).toBe(5);
    expect(parseFact('rd:3478:100').answer).toBe(3500);
    expect(parseFact('rd:3450:100').answer).toBe(3500);
    expect(parseFact('fs:12:18').answer).toBe(2);
    expect(parseFact('fe:3:4:3').answer).toBe(9);
    expect(parseFact('fw:17:5').answer).toBe(3);
    expect(parseFact('fr:17:5').answer).toBe(2);
    expect(parseFact('fd:3:4').answer).toBe(0.75);
    expect(parseFact('z:m:5:-3').answer).toBe(8);
    expect(questionFor('z:m:5:-3', seeded(1)).text).toBe('5 − (−3)');
    expect(factLabel('rr:47:6')).toContain('7 × 6 + 5 = 47');
  });

  it('integer levels always involve a negative number; order-of-operations answers are whole and ≥ 0', () => {
    for (const id of factsForLevel(levelById('z4'))) {
      const f = parseFact(id);
      expect(f.x < 0 || f.y < 0 || f.answer < 0, id).toBe(true);
    }
    for (const id of factsForLevel(levelById('k4'))) {
      const a = parseFact(id).answer;
      expect(Number.isInteger(a) && a >= 0, id).toBe(true);
    }
  });

  it('decimal levels offer the comma key, integer levels the minus key', () => {
    expect(levelById('t3').keys).toContain(',');
    expect(levelById('u4').keys).toContain(',');
    expect(levelById('z1').keys).toContain('−');
  });
});

describe('test mode (master code)', () => {
  it('opens every world, level and tier without touching progress', () => {
    const s = newSave();
    s.settings.testMode = true;
    for (const l of LEVELS) {
      expect(levelUnlocked(s, l.id), l.id).toBe(true);
      expect(tierUnlocked(s, l.id, MISTRZ), l.id).toBe(true);
      expect(tierUnlocked(s, l.id, MISTRZ + 1), l.id).toBe(!!l.demon);
    }
    expect(Object.keys(s.levels)).toHaveLength(0);
    s.settings.testMode = false;
    expect(levelUnlocked(s, 'm2')).toBe(false);
  });
});
