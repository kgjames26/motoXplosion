import { Rng } from './core/math';
import type { Difficulty } from './modes';
import type { RunResult } from './game';
import type { Profile } from './profile';
import type { RegionId } from './world/regions';

/**
 * v2.97 — Défi du jour: one circuit drawn from the date (the same for every player on a given
 * day), with one simple goal on top. Success pays coins and experience, once per day, and a
 * streak of days in a row pays more (×1.5 from 3 days, a big gift every 7th day).
 * The run itself saves nothing on the circuit (no medal, no unlock): a world still locked can be
 * tried through the challenge without opening it.
 */
export type DailyMode = 'trial' | 'enduro' | 'course';
export type DailyGoal = 'finish' | 'nofall' | 'falls2' | 'silver' | 'gold' | 'win' | 'podium' | 'top5';

export interface Daily {
  day: string;
  region: RegionId;
  mode: DailyMode;
  circuit: number;
  difficulty: Difficulty;
  goal: DailyGoal;
  reward: number;
}

export const DAILY_XP = 500;
export const STREAK_GIFT = 2000;

export const GOAL_TEXT: Record<DailyGoal, string> = {
  finish: 'Termine le circuit',
  nofall: 'Termine sans chute',
  falls2: 'Termine avec 2 chutes maximum',
  silver: 'Décroche la médaille d’argent ou d’or',
  gold: 'Décroche la médaille d’or',
  win: 'Gagne la course',
  podium: 'Finis sur le podium',
  top5: 'Finis dans les 5 premiers',
};

/** Local date as YYYY-MM-DD (the day changes at midnight on the phone). */
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function yesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
}

export function dailyOf(day = dayKey()): Daily {
  let h = 2166136261;
  for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const r = new Rng(h);
  r.next();
  const region = r.pick(['alpes', 'foret', 'canyon', 'desert', 'sf'] as RegionId[]);
  const mode = r.pick(['trial', 'enduro', 'course'] as DailyMode[]);
  const circuit = r.int(3, 16);
  const difficulty = r.weighted(['facile', 'normal', 'difficile'] as Difficulty[], [6, 3, 1]);
  const goal = r.pick<DailyGoal>(mode === 'course' ? ['win', 'podium', 'podium', 'top5'] : mode === 'trial' ? ['nofall', 'falls2', 'silver', 'finish'] : ['nofall', 'silver', 'gold', 'falls2']);
  const hard = goal === 'gold' || goal === 'win' || goal === 'nofall';
  const reward = Math.round((300 + circuit * 15 + (hard ? 150 : 0)) * [1, 1.2, 1.4][['facile', 'normal', 'difficile'].indexOf(difficulty)] / 10) * 10;
  return { day, region, mode, circuit, difficulty, goal, reward };
}

export function goalMet(d: Daily, r: RunResult): boolean {
  if (r.reason !== 'finish') return false;
  const falls = r.falls ?? 0;
  const medal = r.medal ?? 0;
  const place = r.place ?? 9;
  switch (d.goal) {
    case 'finish': return true;
    case 'nofall': return falls === 0;
    case 'falls2': return falls <= 2;
    case 'silver': return medal >= 2;
    case 'gold': return medal >= 3;
    case 'win': return place === 1;
    case 'podium': return place <= 3;
    case 'top5': return place <= 5;
  }
}

export const doneToday = (p: Profile) => p.daily?.last === dayKey();
/** The streak still alive (done yesterday or today), 0 when a day was missed. */
export function streakNow(p: Profile): number {
  const s = p.daily;
  if (!s) return 0;
  return s.last === dayKey() || s.last === yesterday() ? s.streak : 0;
}

/** Bank a success: returns the coin lines to add to the run, nothing when already done today. */
export function claimDaily(p: Profile, d: Daily): { lines: { label: string; coins: number }[]; streak: number; gift: boolean } | null {
  if (doneToday(p)) return null;
  const streak = streakNow(p) + 1;
  p.daily = { last: d.day, streak, xp: (p.daily?.xp ?? 0) + DAILY_XP };
  const lines = [{ label: 'Défi du jour réussi', coins: d.reward }];
  if (streak >= 3) lines.push({ label: `Série de ${streak} jours (+50 %)`, coins: Math.round(d.reward / 2) });
  const gift = streak % 7 === 0;
  if (gift) lines.push({ label: `Cadeau des ${streak} jours d’affilée`, coins: STREAK_GIFT });
  return { lines, streak, gift };
}
