// Original procedural music and sound effects (WebAudio): no recorded or third-party audio.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function setMuted(m: boolean): void {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}

/** Must be called from a user gesture (a tap) before any sound plays. */
export function unlockAudio(): void {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  }
  // iOS: 'interrupted' after a call or the app going to the background; resume on the next tap.
  if (ctx.state !== 'running') void ctx.resume();
}

// iOS 17+: play as media, so the ring/silent switch does not mute the game.
const nav = navigator as Navigator & { audioSession?: { type: string } };
if (nav.audioSession) {
  try {
    nav.audioSession.type = 'playback';
  } catch {
    /* older browsers */
  }
}

// Coming back to the game: wake the audio up again.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ctx && ctx.state !== 'running') void ctx.resume();
});

function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, slideTo?: number): void {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(master);
  o.start(start);
  o.stop(start + dur + 0.02);
}

function noise(start: number, dur: number, vol: number, highpass = 0): void {
  if (!ctx || !master) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = vol;
  let node: AudioNode = src;
  if (highpass) {
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = highpass;
    node = src.connect(f);
  }
  node.connect(g).connect(master);
  src.start(start);
}

export const sfx = {
  jump(): void {
    if (!ctx) return;
    tone(440, ctx.currentTime, 0.12, 'square', 0.15, 880);
  },
  crash(): void {
    if (!ctx) return;
    noise(ctx.currentTime, 0.45, 0.5);
    tone(160, ctx.currentTime, 0.4, 'sawtooth', 0.25, 40);
  },
  win(): void {
    if (!ctx) return;
    const t = ctx.currentTime;
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.09, 0.25, 'square', 0.12));
  },
  tap(): void {
    if (!ctx) return;
    tone(1200, ctx.currentTime, 0.04, 'triangle', 0.08);
  },
};

// ---------- the beat ----------

const SCALE = [0, 3, 5, 7, 10]; // minor pentatonic, our own patterns
let timer = 0;
let nextTime = 0;
let step = 0;
let bpm = 120;
let rootHz = 110;

export function startBeat(tempo: number, seed: number): void {
  stopBeat();
  if (!ctx) return;
  bpm = tempo;
  rootHz = 98 * Math.pow(2, (seed % 5) / 12);
  step = 0;
  nextTime = ctx.currentTime + 0.05;
  timer = window.setInterval(schedule, 25);
}

export function stopBeat(): void {
  if (timer) window.clearInterval(timer);
  timer = 0;
}

/** Fraction of the current beat (0..1), for visuals that pulse with the music. */
export function beatPhase(): number {
  if (!ctx || !timer) return 0;
  const spb = 60 / bpm;
  return 1 - ((nextTime - ctx.currentTime) % spb) / spb;
}

function schedule(): void {
  if (!ctx) return;
  const sixteenth = 60 / bpm / 4;
  while (nextTime < ctx.currentTime + 0.12) {
    const s = step % 16;
    if (s % 4 === 0) {
      tone(120, nextTime, 0.18, 'sine', 0.6, 40); // kick
    }
    if (s % 4 === 2) noise(nextTime, 0.05, 0.12, 6000); // hat
    if (s === 4 || s === 12) noise(nextTime, 0.12, 0.18, 1500); // snare
    if (s % 2 === 0) {
      const bar = Math.floor(step / 16) % 4;
      const deg = [0, 0, 3, 2][bar];
      const note = SCALE[(deg + (s % 8 === 6 ? 2 : 0)) % SCALE.length];
      tone(rootHz * Math.pow(2, note / 12), nextTime, sixteenth * 1.6, 'sawtooth', 0.07);
    }
    if (s % 4 === 3 && Math.floor(step / 16) % 2 === 1) {
      const note = SCALE[(step * 7) % SCALE.length] + 24;
      tone(rootHz * Math.pow(2, note / 12), nextTime, sixteenth, 'square', 0.035);
    }
    nextTime += sixteenth;
    step++;
  }
}
