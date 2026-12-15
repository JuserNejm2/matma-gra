// One run: questions, answers, the timer, crash and win. Drives the Runner canvas.

import { choiceCount, FAST_MS, MISTRZ, modeText, PRACTICE_CHECKPOINT, SKINS, TIERS, type AnswerMode, type LevelDef } from '../config';
import { choicesFor, factHint, factLabel, factsForLevel, questionFor, type Question } from '../facts';
import { sfx, startBeat, stopBeat, unlockAudio } from '../game/audio';
import { Runner } from '../game/runner';
import { addPlayTime, dayKey, finishRun, median, oreName, recordAnswer, reviewDue, tierUnlocked, type RunResult, type Save } from '../progress';
import { enqueue, flush } from '../remote';
import { fmt, isPrime, parseTyped, sameNumber } from '../numbers';
import { buildRun } from '../scheduler';
import { sentVersion } from '../telemetry';
import { persist } from '../storage';
import { esc } from './dom';

export interface RunOptions {
  save: Save;
  level: LevelDef;
  tier: number;
  practice: boolean;
  /** Which way to pass the tier, when it has variants (Normalny A / B). */
  variant?: string;
  onExit: () => void;
  onNextTier: (tier: number) => void;
}

export function startRun(root: HTMLElement, opt: RunOptions): void {
  const { save, level, practice } = opt;
  const tier = TIERS[opt.tier];
  // Levels with their own mode (yes/no, factor) ignore tier variants.
  const variant = level.mode ? undefined : tier.variants?.find((v) => v.id === opt.variant);
  const timeMs = (variant?.timeMs ?? tier.timeMs) + (level.timeBonusMs ?? 0);
  /** The level's own mode (yes/no, factor) replaces the tier's answer mode. */
  const mode = level.mode ?? variant?.mode ?? tier.mode;
  const tierName = variant ? `${tier.name} ${variant.label}` : tier.name;
  /** Prime buttons for splitting into factors; the last button says the rest is prime. */
  const PRIMES = [2, 3, 5, 7, 11, 13];
  const skin = SKINS.find((s) => s.id === save.skin) ?? SKINS[0];
  const pool = factsForLevel(level);
  const isReview = !practice && reviewDue(save, level.id, dayKey()) && opt.tier === MISTRZ;

  root.innerHTML = `
    <div class="run" style="--tier:${tier.color}">
      <div class="run-top">
        <button class="icon-btn" data-act="exit" aria-label="Wyjdź">✕</button>
        <div class="run-title">${esc(level.title)} · <b>${tierName}</b>${practice ? ' · trening' : ''}${isReview ? ' · powtórka' : ''}</div>
        <div class="run-count" data-ref="count">0/${tier.runLength}</div>
      </div>
      <canvas class="run-canvas"></canvas>
      <div class="panel" data-ref="panel"></div>
    </div>`;

  const canvas = root.querySelector('canvas')!;
  const panel = root.querySelector<HTMLElement>('[data-ref=panel]')!;
  const count = root.querySelector<HTMLElement>('[data-ref=count]')!;
  const runner = new Runner(canvas, skin, tier.color);

  let queue: string[] = [];
  let idx = 0;
  let streak = 0;
  let correctTotal = 0;
  let q: Question | null = null;
  let qStart = 0;
  let timeout = 0;
  let disposed = false;
  const timers = new Set<number>();
  /** Every delayed step goes through here, so leaving the run cancels all of them. */
  const later = (fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
    return id;
  };
  let crashResult: RunResult | null = null;
  let typed = '';
  let locked = true;
  let missed: string[] = [];
  const answers: { id: string; ok: boolean; ms: number }[] = [];
  const runStart = performance.now();
  let finished = false;

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return exit();
    const btn = panel.querySelector<HTMLButtonElement>(`[data-key="${CSS.escape(e.key)}"]`);
    if (btn) {
      e.preventDefault();
      btn.click();
    }
  };
  window.addEventListener('keydown', onKey);

  root.querySelector('[data-act=exit]')!.addEventListener('click', () => exit());

  function cleanup(): void {
    disposed = true;
    window.clearTimeout(timeout);
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();
    window.removeEventListener('keydown', onKey);
    stopBeat();
    runner.destroy();
  }

  function exit(): void {
    if (!finished) {
      if (practice && correctTotal > 0) record(false);
      else addPlayTime(save, dayKey(), performance.now() - runStart);
      persist(save);
    }
    cleanup();
    opt.onExit();
  }

  function ready(first?: string): void {
    queue = buildRun(save, pool, tier.runLength, Math.random, first);
    idx = 0;
    panel.innerHTML = `
      <div class="ready">
        <div class="ready-rule">${modeLabel()} · ${timeMs / 1000} s na odpowiedź · <b>${tier.runLength} z rzędu</b></div>
        ${practice ? `<div class="hint">Trening: po pomyłce wracasz do punktu kontrolnego co ${PRACTICE_CHECKPOINT}.</div>` : '<div class="hint">Jedna pomyłka albo za wolno = rozbicie i od nowa.</div>'}
        <button class="big-btn" data-act="go" data-key="Enter">Start!</button>
      </div>`;
    panel.querySelector('[data-act=go]')!.addEventListener('click', () => {
      unlockAudio();
      startBeat(tier.bpm, level.id.charCodeAt(1));
      ask();
    });
  }

  function modeLabel(): string {
    if (mode === 'yesno') return 'tak albo nie';
    if (mode === 'factor') return 'rozkładasz na czynniki';
    return modeText(mode);
  }

  function ask(): void {
    if (disposed) return;
    window.clearTimeout(timeout);
    if (idx >= queue.length) queue.push(...buildRun(save, pool, tier.runLength, Math.random));
    q = questionFor(queue[idx], Math.random);
    typed = '';
    locked = false;
    runner.spawn(timeMs, q.short);
    panel.innerHTML = `
      <div class="question ${q.equation ? '' : 'ask'}">${questionHtml(q)}</div>
      ${mode === 'factor' ? `<div class="factors" data-ref="factors">${q.answer} = <span class="typed">?</span></div>` : ''}
      <div class="timer"><div class="timer-fill" style="animation-duration:${timeMs}ms"></div></div>
      ${inputFor(q)}`;
    remaining = q.answer;
    factors = [];
    bindAnswerButtons();
    qStart = performance.now();
    timeout = later(() => answer(null), timeMs);
  }

  let remaining = 0;
  let factors: number[] = [];

  function inputFor(question: Question): string {
    if (mode === 'typed') return numpad();
    if (mode === 'yesno') {
      return `<div class="choices choices-2"><button class="choice yes" data-val="1" data-key="t">TAK</button><button class="choice no" data-val="0" data-key="n">NIE</button></div>`;
    }
    if (mode === 'factor') {
      return `<div class="primes">${PRIMES.map((p) => `<button class="prime" data-p="${p}" data-key="${p < 10 ? p : ''}">${p}</button>`).join('')}<button class="prime done" data-p="0" data-key="Enter">✓ reszta pierwsza</button></div>`;
    }
    return choices(question);
  }

  /** One tap in factor mode: a prime that divides what is left, or "the rest is prime". */
  function tapPrime(p: number): void {
    if (disposed || locked || !q) return;
    const ok = p === 0 ? remaining > 1 && isPrime(remaining) : remaining % p === 0;
    if (!ok) return answer(-1);
    if (p === 0) {
      factors.push(remaining);
      remaining = 1;
    } else {
      factors.push(p);
      remaining /= p;
    }
    const el = panel.querySelector<HTMLElement>('[data-ref=factors]');
    if (el) el.innerHTML = `${q.answer} = ${factors.join(' · ')}${remaining > 1 ? ' · <span class="typed">?</span>' : ''}`;
    sfx.tap();
    if (remaining === 1) answer(q.answer);
  }

  function choices(question: Question): string {
    const n = choiceCount(mode as AnswerMode); // only called for the choice modes
    const opts = choicesFor(question, n, Math.random);
    return `<div class="choices choices-${n}">${opts.map((v, i) => `<button class="choice" data-val="${v}" data-key="${i + 1}">${fmt(v)}</button>`).join('')}</div>`;
  }

  /** The question with a typing slot: after "=" for equations, or in place of "?" in the text. */
  function questionHtml(question: Question): string {
    const slot = '<span class="typed" data-ref="typed">?</span>';
    if (question.equation) return `${esc(question.text)} = ${slot}`;
    if (mode === 'yesno' || mode === 'factor' || !question.text.includes('?')) return esc(question.text);
    return esc(question.text).replace('?', slot);
  }

  function numpad(): string {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'];
    const extra = (level.keys ?? []).map((k) => `<button class="key extra" data-num="${k}" data-key="${k === ',' ? ',' : '-'}">${k}</button>`).join('');
    return `<div class="numpad">${keys.map((k) => `<button class="key${k === 'OK' ? ' ok' : ''}" data-num="${k}" data-key="${k === '⌫' ? 'Backspace' : k === 'OK' ? 'Enter' : k}">${k}</button>`).join('')}</div>${extra ? `<div class="numpad-extra">${extra}</div>` : ''}`;
  }

  /** Adds one key press to what was typed; ',' once, '−' only first. */
  function addKey(current: string, k: string, max: number): string {
    if (k === '⌫') return current.slice(0, -1);
    if (k === ',') return current.includes(',') || current === '' || current === '−' ? current : current + k;
    if (k === '−') return current === '' ? k : current;
    return current.length < max ? current + k : current;
  }

  function bindAnswerButtons(): void {
    // Plain click: with touch-action: manipulation (style.css) there is no tap delay on phones.
    panel.querySelectorAll<HTMLButtonElement>('.choice').forEach((b) =>
      b.addEventListener('click', () => answer(Number(b.dataset.val), b)),
    );
    panel.querySelectorAll<HTMLButtonElement>('.key').forEach((b) =>
      b.addEventListener('click', () => press(b.dataset.num!)),
    );
    panel.querySelectorAll<HTMLButtonElement>('.prime').forEach((b) =>
      b.addEventListener('click', () => tapPrime(Number(b.dataset.p))),
    );
  }

  function press(k: string): void {
    if (locked || !q) return;
    if (k === 'OK') {
      if (typed) answer(parseTyped(typed));
      return;
    }
    typed = addKey(typed, k, 8);
    const el = panel.querySelector<HTMLElement>('[data-ref=typed]');
    if (el) el.textContent = typed || '?';
    // Submit as soon as the number has as many digits as the answer.
    if (typed.length >= fmt(q.answer).length) answer(parseTyped(typed));
  }

  function answer(value: number | null, btn?: HTMLButtonElement): void {
    if (disposed || locked || !q) return;
    locked = true;
    window.clearTimeout(timeout);
    const ms = performance.now() - qStart;
    const ok = value !== null && sameNumber(value, q.answer) && ms <= timeMs + 150;
    recordAnswer(save, q.factId, ok, ms, dayKey());
    answers.push({ id: q.factId, ok, ms });
    panel.querySelector<HTMLElement>('.timer-fill')?.style.setProperty('animation-play-state', 'paused');
    if (ok) {
      btn?.classList.add('right');
      streak++;
      correctTotal++;
      sfx.jump();
      runner.clear();
      runner.setProgress(streak / tier.runLength);
      count.textContent = `${streak}/${tier.runLength}`;
      if (ms <= FAST_MS) panel.querySelector('.question')?.classList.add('fast');
      if (streak >= tier.runLength) {
        // Recorded at once: leaving during the win animation still counts the win.
        const res = record(true);
        later(() => showResult(true, res), 450);
      } else {
        idx++;
        later(ask, 380);
      }
    } else {
      btn?.classList.add('wrong');
      missed.push(q.factId);
      crash(q, value === null);
    }
  }

  function crash(question: Question, late: boolean): void {
    sfx.crash();
    runner.crash();
    stopBeat();
    // A normal run is recorded at once, so leaving on the retype screen cannot dodge a failed review.
    if (!practice) crashResult = record(false);
    persist(save);
    let retype = '';
    let solved = false;
    const label = factLabel(question.factId);
    const hint = factHint(question.factId);
    const head = `
        <div class="crash-why">${late ? 'Za wolno!' : 'Pomyłka!'}</div>
        <div class="crash-fact ${label.length > 18 ? 'long' : ''}">${esc(label)}</div>
        ${hint ? `<div class="hint">${esc(hint)}</div>` : ''}`;
    if (mode === 'yesno' || mode === 'factor') {
      // Yes/no and factor questions: read the explanation, then go on.
      panel.innerHTML = `<div class="crash">${head}<button class="big-btn" data-act="ok" data-key="Enter">Rozumiem</button></div>`;
      panel.querySelector('[data-act=ok]')!.addEventListener('click', () => {
        if (solved || disposed) return;
        solved = true;
        afterRetype(question);
      });
      return;
    }
    panel.innerHTML = `
      <div class="crash">${head}
        <div class="hint">Wpisz wynik, żeby go zapamiętać:</div>
        <div class="question small ${question.equation ? '' : 'ask'}">${questionHtml(question)}</div>
        ${numpad()}
      </div>`;
    const typedEl = panel.querySelector<HTMLElement>('[data-ref=typed]')!;
    const onPress = (k: string) => {
      if (solved || disposed) return;
      if (k === 'OK') return;
      retype = addKey(retype, k, 8);
      typedEl.textContent = retype || '?';
      if (retype.length >= fmt(question.answer).length) {
        if (sameNumber(parseTyped(retype), question.answer)) {
          solved = true;
          afterRetype(question);
        } else {
          typedEl.classList.add('shake');
          later(() => {
            retype = '';
            typedEl.textContent = '?';
            typedEl.classList.remove('shake');
          }, 400);
        }
      }
    };
    panel.querySelectorAll<HTMLButtonElement>('.key').forEach((b) =>
      b.addEventListener('click', () => onPress(b.dataset.num!)),
    );
  }

  function afterRetype(question: Question): void {
    if (practice) {
      streak = Math.floor(streak / PRACTICE_CHECKPOINT) * PRACTICE_CHECKPOINT;
      runner.revive();
      runner.setProgress(streak / tier.runLength);
      count.textContent = `${streak}/${tier.runLength}`;
      queue = buildRun(save, pool, tier.runLength, Math.random, question.factId);
      idx = 0;
      startBeat(tier.bpm, level.id.charCodeAt(1));
      later(ask, 300);
      return;
    }
    showResult(false, crashResult!, question.factId);
  }

  /** Saves the run's outcome (progress, day, result row). */
  function record(passed: boolean): RunResult {
    finished = true;
    const day = dayKey();
    const ms = performance.now() - runStart;
    const reached = practice ? correctTotal : streak;
    const res = finishRun(save, { levelId: level.id, tier: opt.tier, practice, passed, reached, ms }, day);
    enqueue(save, {
      ts: new Date().toISOString(), player: save.nick, level: level.title, tier: tierName,
      mode: practice ? 'trening' : isReview ? 'powtórka' : 'bieg', result: passed ? 'zaliczony' : 'rozbicie',
      reached, length: tier.runLength,
      accuracy: answers.length ? Math.round((answers.filter((a) => a.ok).length / answers.length) * 100) : 0,
      medianMs: median(answers.filter((a) => a.ok).map((a) => Math.round(a.ms))),
      missed: missed.map(factLabel).join(', '), seconds: Math.round(ms / 1000),
      version: sentVersion(save),
      answers: answers.map((a) => `${a.id}:${a.ok ? 1 : 0}:${Math.round(a.ms)}`).join(';').slice(0, 1500),
    });
    persist(save);
    void flush(save, persist);
    return res;
  }

  function showResult(passed: boolean, res: RunResult, lastMissed?: string): void {
    const reached = practice ? correctTotal : streak;
    if (passed) {
      sfx.win();
      runner.win();
      stopBeat();
    }
    const nextTier = opt.tier + 1;
    const canNext = passed && !practice && tierUnlocked(save, level.id, nextTier);
    const lines: string[] = [];
    if (res.blocks > 0) lines.push(`+${res.blocks} × ${oreName(res.ore)}`);
    if (res.newTier) lines.push(`Nowy stopień: <b>${tier.name}</b> zaliczony!`);
    if (opt.tier >= MISTRZ && passed && !practice) lines.push('Ten poziom umiesz na pamięć 👑');
    if (res.review === 'passed') lines.push('Powtórka zaliczona — następna za kilka dni.');
    if (res.review === 'failed') lines.push('Powtórka nie wyszła — zalicz Mistrza jeszcze raz.');
    if (res.dayJustPassed) lines.push('🔥 Dzień zaliczony!');
    if (!passed && res.newBest) lines.push(`Nowy rekord: ${Math.round((reached / tier.runLength) * 100)}%`);
    panel.innerHTML = `
      <div class="result ${passed ? 'won' : 'lost'}">
        <div class="result-title">${passed ? (practice ? 'Trening skończony!' : 'Zaliczone!') : `Rozbicie na ${reached}/${tier.runLength}`}</div>
        ${lines.map((l) => `<div class="result-line">${l}</div>`).join('')}
        <div class="row">
          ${canNext ? `<button class="big-btn" data-act="next" data-key="Enter">Dalej: ${TIERS[nextTier].name}</button>` : ''}
          <button class="big-btn ${canNext ? 'ghost' : ''}" data-act="again" ${canNext ? '' : 'data-key="Enter"'}>Jeszcze raz</button>
          <button class="big-btn ghost" data-act="map">Mapa</button>
        </div>
      </div>`;
    panel.querySelector('[data-act=again]')!.addEventListener('click', () => {
      cleanup();
      // The fact that caused the crash comes back near the start of the next run.
      pendingFirst = lastMissed;
      startRun(root, opt);
    });
    panel.querySelector('[data-act=map]')!.addEventListener('click', () => {
      cleanup();
      opt.onExit();
    });
    panel.querySelector('[data-act=next]')?.addEventListener('click', () => {
      cleanup();
      opt.onNextTier(nextTier);
    });
  }

  const first = pendingFirst;
  pendingFirst = undefined;
  ready(first);
}

let pendingFirst: string | undefined;
