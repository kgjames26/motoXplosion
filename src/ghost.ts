/**
 * v2.93 — Ghost of the best run (enduro circuits, motocross time attack, solo only).
 *
 * While the player rides, the bike's pose is sampled 10 times a second. At the finish, if the time
 * beats the stored ghost of that circuit, the run becomes the new ghost. Next time, a see-through
 * rider replays it: no physics, no collisions, it only shows where the best run was at the same
 * second of the clock.
 *
 * Storage: localStorage, delta-encoded integers (≈ 30 KB for a 2-minute run), at most MAX ghosts
 * (the least recently ridden circuits are dropped first).
 */
import type { Bike } from './physics/bike';

const STEP = 0.1; // s between two samples
const MAX = 40;
const PREFIX = 'mx.ghost.';
const INDEX = 'mx.ghosts';
/** Fields per frame: x, y (cm), angle (mrad), lean (mrad), rear/front suspension (mm),
 * rear/front compression (%), flags (grounded + 2 × crashed), lateral offset (cm), lateral lean (mrad). */
const F = 11;
const SCALE = [100, 100, 1000, 1000, 1000, 1000, 100, 100, 1, 100, 1000];

export interface GhostData {
  v: 1;
  /** Time shown to the player at the finish (s): the ghost is replaced only by a faster run. */
  time: number;
  /** Bike model id, so the ghost rides the same bike. */
  bike: string;
  /** Delta-encoded frames, one every STEP seconds from GO. */
  d: string;
  /** Date saved (ms). */
  at: number;
}

export interface GhostPose {
  x: number;
  y: number;
  a: number;
  ln: number;
  rs: number;
  fs: number;
  rc: number;
  fc: number;
  g: boolean;
  cr: boolean;
  mxN: number;
  mxLean: number;
}

export class GhostRecorder {
  private rows: number[][] = [];
  private next = 0;

  /** Called every frame with the circuit clock; keeps one sample per STEP. */
  sample(t: number, b: Bike, mxN: number, mxLean: number, crashed: boolean): void {
    if (t < this.next) return;
    const v = [b.x, b.y, b.angle, b.lean, b.rear.s, b.front.s, b.rear.compression, b.front.compression, (b.grounded ? 1 : 0) + (crashed ? 2 : 0), mxN, mxLean];
    const row = v.map((x, i) => Math.round(x * SCALE[i]));
    // one row per STEP of the clock, even after a slow frame: row n is always the pose at n × STEP
    while (t >= this.next) {
      this.rows.push(row);
      this.next = this.rows.length * STEP;
    }
  }

  toData(time: number, bike: string): GhostData {
    const out: number[] = [];
    let prev = new Array(F).fill(0);
    for (const r of this.rows) {
      for (let i = 0; i < F; i++) out.push(r[i] - prev[i]);
      prev = r;
    }
    return { v: 1, time, bike, d: out.join(','), at: Date.now() };
  }

  get length(): number {
    return this.rows.length;
  }
}

export class GhostPlayer {
  readonly time: number;
  readonly bike: string;
  private rows: number[][] = [];

  constructor(data: GhostData) {
    this.time = data.time;
    this.bike = data.bike;
    const n = data.d.split(',').map(Number);
    let prev = new Array(F).fill(0);
    for (let k = 0; k + F <= n.length; k += F) {
      const r = prev.map((p, i) => p + n[k + i]);
      this.rows.push(r);
      prev = r;
    }
  }

  get duration(): number {
    return Math.max(0, this.rows.length - 1) * STEP;
  }

  get valid(): boolean {
    return this.rows.length > 10;
  }

  /** Pose at time t (s from GO), interpolated between the two nearest samples. */
  poseAt(t: number): GhostPose {
    const f = Math.max(0, Math.min(this.rows.length - 1.001, t / STEP));
    const i = Math.floor(f);
    const k = f - i;
    const a = this.rows[i];
    const b = this.rows[Math.min(i + 1, this.rows.length - 1)];
    const lerp = (j: number) => (a[j] + (b[j] - a[j]) * k) / SCALE[j];
    // angles: shortest way between the two samples (a flip crosses ±π)
    let da = (b[2] - a[2]) / 1000;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    const flags = (k < 0.5 ? a : b)[8];
    return {
      x: lerp(0),
      y: lerp(1),
      a: a[2] / 1000 + da * k,
      ln: lerp(3),
      rs: lerp(4),
      fs: lerp(5),
      rc: lerp(6),
      fc: lerp(7),
      g: (flags & 1) === 1,
      cr: (flags & 2) === 2,
      mxN: lerp(9),
      mxLean: lerp(10),
    };
  }
}

// ---------------------------------------------------------------- storage

function index(): string[] {
  try {
    const l = JSON.parse(localStorage.getItem(INDEX) ?? '[]');
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}

function touch(key: string): void {
  const l = index().filter((k) => k !== key);
  l.unshift(key);
  while (l.length > MAX) {
    const old = l.pop()!;
    try {
      localStorage.removeItem(PREFIX + old);
    } catch {
      /* ignore */
    }
  }
  try {
    localStorage.setItem(INDEX, JSON.stringify(l));
  } catch {
    /* ignore */
  }
}

export function loadGhost(key: string): GhostData | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const g = JSON.parse(raw) as GhostData;
    if (g?.v !== 1 || typeof g.d !== 'string' || !Number.isFinite(g.time)) return null;
    touch(key);
    return g;
  } catch {
    return null;
  }
}

/** Saves the run if it beats the stored ghost. Returns true when it became the new ghost. */
export function offerGhost(key: string, data: GhostData): boolean {
  const old = loadGhost(key);
  if (old && old.time <= data.time) return false;
  for (let tries = 0; tries < 3; tries++) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(data));
      touch(key);
      return true;
    } catch {
      // storage full: drop the oldest ghost and try again
      const l = index();
      const victim = l.filter((k) => k !== key).pop();
      if (!victim) return false;
      localStorage.removeItem(PREFIX + victim);
      localStorage.setItem(INDEX, JSON.stringify(l.filter((k) => k !== victim)));
    }
  }
  return false;
}
