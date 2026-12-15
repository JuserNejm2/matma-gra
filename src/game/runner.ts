// The run, drawn on a canvas: a neon cube runs to the beat, every obstacle is one question.
// The distance to the obstacle is the time left to answer (PLAN.md §3.1). Our own art, drawn in code.

import type { Skin } from '../config';
import { beatPhase } from './audio';

type Kind = 'spike' | 'double' | 'block' | 'saw';

interface Obstacle { kind: Kind; spawn: number; timeMs: number; label: string; cleared: boolean }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string }

export class Runner {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private scroll = 0;
  private obstacle: Obstacle | null = null;
  private clearing: { start: number; fromX: number } | null = null;
  private jump: { start: number; dur: number } | null = null;
  private particles: Particle[] = [];
  private shake = 0;
  private flash = 0;
  private dead = false;
  private won = false;
  private progress = 0;
  private speed = 0.25; // px per ms, ground scroll
  private resizeObs: ResizeObserver;

  constructor(private canvas: HTMLCanvasElement, private skin: Skin, private color: string) {
    this.ctx = canvas.getContext('2d')!;
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(canvas);
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
  }

  setProgress(p: number): void {
    this.progress = p;
  }

  /** A new obstacle that reaches the cube after timeMs. */
  spawn(timeMs: number, label: string): void {
    const kinds: Kind[] = ['spike', 'double', 'block', 'saw'];
    this.obstacle = { kind: kinds[Math.floor(Math.random() * kinds.length)], spawn: performance.now(), timeMs, label, cleared: false };
    this.clearing = null;
    this.dead = false;
    this.speed = this.spawnDist() / timeMs;
  }

  /** Correct answer: the obstacle rushes in and the cube jumps over it. */
  clear(): void {
    if (!this.obstacle) return;
    this.clearing = { start: performance.now(), fromX: this.obstacleX(performance.now()) };
    this.jump = { start: performance.now() + 60, dur: 420 };
    this.obstacle.cleared = true;
  }

  crash(): void {
    this.dead = true;
    this.shake = 14;
    this.flash = 1;
    const { x, y, s } = this.cube(performance.now());
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.15 + Math.random() * 0.45;
      this.particles.push({ x: x + s / 2, y: y + s / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.2, life: 0, max: 700 + Math.random() * 500, size: 3 + Math.random() * s * 0.25, color: i % 3 ? this.skin.fill : '#ffffff' });
    }
  }

  win(): void {
    this.won = true;
    this.obstacle = null;
    for (let i = 0; i < 80; i++) {
      const colors = ['#f472b6', '#22d3ee', '#facc15', '#4ade80', '#a78bfa'];
      this.particles.push({ x: Math.random() * this.w, y: -10, vx: (Math.random() - 0.5) * 0.2, vy: 0.1 + Math.random() * 0.3, life: 0, max: 2500, size: 4 + Math.random() * 6, color: colors[i % colors.length] });
    }
  }

  revive(): void {
    this.dead = false;
    this.won = false;
    this.obstacle = null;
    this.particles = [];
  }

  // ---------- geometry ----------

  private resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = r.width;
    this.h = r.height;
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
  }

  private ground(): number { return this.h * 0.74; }
  private size(): number { return Math.max(22, Math.min(this.h * 0.14, 44)); }
  private cubeX(): number { return this.w * 0.2; }
  private spawnDist(): number { return this.w * 0.72; }

  private obstacleX(now: number): number {
    const o = this.obstacle!;
    const target = this.cubeX() + this.size() * 0.5;
    if (this.clearing) {
      const t = Math.min(1, (now - this.clearing.start) / 380);
      // Rushes to the cube and on past it.
      return this.clearing.fromX + (target - this.size() * 3 - this.clearing.fromX) * easeIn(t);
    }
    const t = Math.min(1, (now - o.spawn) / o.timeMs);
    return target + this.spawnDist() * (1 - t);
  }

  private cube(now: number): { x: number; y: number; s: number; rot: number } {
    const s = this.size();
    let y = this.ground() - s;
    let rot = 0;
    if (this.jump) {
      const t = (now - this.jump.start) / this.jump.dur;
      if (t >= 1) this.jump = null;
      else if (t > 0) {
        y -= Math.sin(t * Math.PI) * s * 2.3;
        rot = t * Math.PI / 2;
      }
    }
    return { x: this.cubeX(), y, s, rot };
  }

  // ---------- drawing ----------

  private frame = (now: number): void => {
    const dt = Math.min(50, now - this.last);
    this.last = now;
    if (!this.dead) this.scroll += dt * (this.won ? 0.15 : this.speed);
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sx = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    this.shake = Math.max(0, this.shake - dt * 0.04);
    c.save();
    c.translate(sx, sy);
    this.drawBackground(c);
    this.drawGround(c);
    if (this.obstacle) this.drawObstacle(c, now);
    if (!this.dead) this.drawCube(c, now);
    this.drawParticles(c, dt);
    c.restore();
    this.drawProgress(c);
    if (this.flash > 0) {
      c.fillStyle = `rgba(255,80,80,${this.flash * 0.35})`;
      c.fillRect(0, 0, this.w, this.h);
      this.flash = Math.max(0, this.flash - dt * 0.003);
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private drawBackground(c: CanvasRenderingContext2D): void {
    const pulse = 1 - beatPhase();
    const g = c.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, '#0b0820');
    g.addColorStop(1, mix('#1a0b3d', this.color, 0.18 + pulse * 0.08));
    c.fillStyle = g;
    c.fillRect(-20, -20, this.w + 40, this.h + 40);
    // Far layer: big faint squares.
    c.strokeStyle = hexA(this.color, 0.07 + pulse * 0.05);
    c.lineWidth = 2;
    const big = 90;
    const off1 = (this.scroll * 0.2) % big;
    for (let x = -off1; x < this.w + big; x += big) {
      for (let y = 10; y < this.ground() - 20; y += big) c.strokeRect(x + 8, y, big - 30, big - 30);
    }
    // Near layer: vertical lines.
    c.strokeStyle = hexA(this.color, 0.12);
    c.lineWidth = 1;
    const step = 46;
    const off2 = (this.scroll * 0.5) % step;
    for (let x = -off2; x < this.w; x += step) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, this.ground());
      c.stroke();
    }
  }

  private drawGround(c: CanvasRenderingContext2D): void {
    const gy = this.ground();
    c.fillStyle = '#0a0618';
    c.fillRect(-20, gy, this.w + 40, this.h - gy + 20);
    const tile = 40;
    const off = this.scroll % tile;
    c.strokeStyle = hexA(this.color, 0.25);
    c.lineWidth = 1;
    for (let x = -off; x < this.w + tile; x += tile) c.strokeRect(x, gy + 4, tile, tile);
    c.save();
    c.shadowColor = this.color;
    c.shadowBlur = 16;
    c.strokeStyle = this.color;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, gy);
    c.lineTo(this.w, gy);
    c.stroke();
    c.restore();
  }

  private drawCube(c: CanvasRenderingContext2D, now: number): void {
    const { x, y, s, rot } = this.cube(now);
    c.save();
    c.translate(x + s / 2, y + s / 2);
    c.rotate(rot);
    c.shadowColor = this.skin.glow;
    c.shadowBlur = 22;
    c.fillStyle = this.skin.fill;
    c.fillRect(-s / 2, -s / 2, s, s);
    c.shadowBlur = 0;
    c.fillStyle = this.skin.inner;
    c.fillRect(-s * 0.3, -s * 0.3, s * 0.6, s * 0.6);
    c.fillStyle = this.skin.fill;
    c.fillRect(-s * 0.16, -s * 0.16, s * 0.32, s * 0.32);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2;
    c.strokeRect(-s / 2 + 1, -s / 2 + 1, s - 2, s - 2);
    c.restore();
    // Trail.
    if (Math.random() < 0.6 && !this.won) {
      this.particles.push({ x: x, y: y + s * (0.3 + Math.random() * 0.6), vx: -0.12 - Math.random() * 0.1, vy: 0, life: 0, max: 300, size: 3 + Math.random() * 4, color: this.skin.glow });
    }
  }

  private drawObstacle(c: CanvasRenderingContext2D, now: number): void {
    const o = this.obstacle!;
    const x = this.obstacleX(now);
    if (x < -80) return;
    const s = this.size();
    const gy = this.ground();
    const danger = o.cleared ? 0 : Math.min(1, (now - o.spawn) / o.timeMs);
    const col = mix(this.color, '#ff3b5c', danger);
    c.save();
    c.shadowColor = col;
    c.shadowBlur = 18;
    c.fillStyle = '#120a26';
    c.strokeStyle = col;
    c.lineWidth = 3;
    const spike = (cx: number, w: number, hgt: number) => {
      c.beginPath();
      c.moveTo(cx - w / 2, gy);
      c.lineTo(cx, gy - hgt);
      c.lineTo(cx + w / 2, gy);
      c.closePath();
      c.fill();
      c.stroke();
    };
    if (o.kind === 'spike') spike(x, s, s * 1.1);
    if (o.kind === 'double') {
      spike(x - s * 0.5, s, s * 1.1);
      spike(x + s * 0.5, s, s * 1.1);
    }
    if (o.kind === 'block') {
      c.fillRect(x - s / 2, gy - s, s, s);
      c.strokeRect(x - s / 2, gy - s, s, s);
      spike(x, s * 0.8, s * 1.8);
    }
    if (o.kind === 'saw') {
      const r = s * 0.7;
      const cy = gy - r * 0.6;
      c.translate(x, cy);
      c.rotate(now / 120);
      c.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rr = i % 2 ? r : r * 0.72;
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
    c.restore();
    // The question floats above the obstacle like a sign.
    if (!o.cleared) {
      c.save();
      c.font = `800 ${Math.round(s * 0.62)}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.fillStyle = '#ffffff';
      c.shadowColor = col;
      c.shadowBlur = 12;
      // Keep the sign inside the canvas while the obstacle is still at the right edge.
      const half = c.measureText(o.label).width / 2 + 8;
      c.fillText(o.label, Math.min(Math.max(x, half), this.w - half), gy - s * 2.4);
      c.restore();
    }
  }

  private drawParticles(c: CanvasRenderingContext2D, dt: number): void {
    this.particles = this.particles.filter((p) => (p.life += dt) < p.max);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.0006 * dt;
      c.globalAlpha = 1 - p.life / p.max;
      c.fillStyle = p.color;
      c.fillRect(p.x, p.y, p.size, p.size);
    }
    c.globalAlpha = 1;
  }

  private drawProgress(c: CanvasRenderingContext2D): void {
    const pad = 14;
    const w = this.w - pad * 2;
    c.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(c, pad, 10, w, 10, 5);
    c.fill();
    c.save();
    c.shadowColor = this.color;
    c.shadowBlur = 10;
    c.fillStyle = this.color;
    roundRect(c, pad, 10, Math.max(10, w * this.progress), 10, 5);
    c.fill();
    c.restore();
    c.font = '700 12px system-ui, sans-serif';
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.fillText(`${Math.round(this.progress * 100)}%`, this.w / 2, 36);
  }
}

function easeIn(t: number): number { return t * t; }

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hexA(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  const m = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `rgb(${m[0]},${m[1]},${m[2]})`;
}
