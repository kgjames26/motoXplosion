import type { Profile } from './profile';
import COLS from './collectors.json';

/**
 * v2.86: the rider's level, shown as a ring on the home screen. Nothing new is saved: the
 * experience comes from what the player has already done — every coin ever earned (all modes),
 * a bonus per medal won on the circuits and per salto landed — so older saves start at the level
 * they deserve. Each level needs more experience than the one before.
 * 20 levels, one holographic collector sticker per level (src/collectors.json; the
 * pictures swap as the phone tilts, see holo.ts).
 */
export const MAX_LEVEL = 20;
/** one holographic collector per level: level 1's is owned from the start, the 20th at level 20 */
const MEDAL_XP = [0, 150, 250, 400]; // by best medal of a circuit: none, bronze, silver, gold
const FLIP_XP = 80; // each salto landed (on top of its coins)
const COIN_XP = 0.4; // per coin earned

export interface Collector {
  id: number;
  name: string;
  bio: string;
  /** level that gives it */
  level: number;
  frames: string[];
  steps: string[];
  thumb: string;
}

export const COLLECTORS: Collector[] = (COLS as { name: string; bio: string; frames: number[][]; steps: string[] }[]).map((c, i) => ({
  id: i,
  name: c.name,
  bio: c.bio,
  level: Math.min(MAX_LEVEL, i + 1),
  frames: c.frames.map((_, f) => `/res/stickers/c${i}-${f}.webp`),
  steps: c.steps,
  thumb: `/res/stickers/tc${i}.webp`,
}));

export function xpOf(p: Profile): number {
  // v2.89: coins count for 40 % (whole rides pay a lot): the level now follows real progress
  let xp = Math.max(0, p.totalEarned || 0) * COIN_XP;
  for (const r of Object.values(p.circuits ?? {})) xp += MEDAL_XP[r?.medal ?? 0] ?? 0;
  xp += (p.flips ?? 0) * FLIP_XP;
  xp += p.daily?.xp ?? 0; // v2.97 défi du jour
  return Math.floor(xp);
}

/** Experience needed to reach `level` (level 1 = 0). Level 2 = 880, 5 ≈ 6 900, 10 ≈ 28 000, 20 ≈ 112 000. */
export function xpFor(level: number): number {
  const n = Math.max(0, level - 1);
  return 600 * n + 280 * n * n;
}

export interface LevelInfo {
  level: number;
  xp: number;
  /** experience inside the current level, and needed for the next one */
  into: number;
  span: number;
  /** 0..1 */
  frac: number;
  title: string;
}

/** a new title every 5 levels */
const TITLES: [number, string][] = [
  [20, 'Légende'],
  [15, 'Champion'],
  [10, 'Expert'],
  [5, 'Confirmé'],
  [1, 'Débutant'],
];

export function levelTitle(level: number): string {
  return TITLES.find(([l]) => level >= l)![1];
}

export function levelOf(xp: number): LevelInfo {
  let level = 1;
  while (level < MAX_LEVEL && xpFor(level + 1) <= xp) level++;
  const a = xpFor(level);
  const b = xpFor(level + 1);
  if (level >= MAX_LEVEL) return { level, xp, into: 0, span: 0, frac: 1, title: levelTitle(level) };
  return { level, xp, into: xp - a, span: b - a, frac: (xp - a) / (b - a), title: levelTitle(level) };
}

export const collectorOwned = (c: Collector, level: number): boolean => level >= c.level;
