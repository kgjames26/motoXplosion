import { KMH } from './units';
import './style.css';
import { firstLaunch, initI18n, lang, LANGS, openLangPicker, tf, tr } from './i18n';

// v2.95: the page is translated as it is drawn (French when no other language is chosen)
void initI18n();
if (firstLaunch()) setTimeout(() => openLangPicker(true), 300);
import { Audio } from './audio/audio';
import { loadAssets } from './assets';
import { Game } from './game';
import { GLRenderer } from './gl/glRenderer';
import { loadSettings, saveSettings, Layout, Quality, KEY_ACTIONS, DEFAULT_KEYS, keyLabel } from './settings';
import type { KeyAction } from './settings';
import { Controls } from './ui/controls';
import { Hud } from './ui/hud';
import { bootDone, bootFail, bootProgress, preloadImage } from './ui/boot';
import { Garage } from './ui/garage';
import { MultiUI } from './ui/multiplayer';
import { REGION_ORDER, REGIONS, RegionId } from './world/regions';
import { bikeById, BIKES, MULTI_BIKE, rockClimb } from './bikes';
import { Difficulty, DIFFICULTIES, MODES, ModeId } from './modes';
import { bestKey, loadProfile, saveProfile } from './profile';
import { outfitById, OUTFITS } from './outfits';
import { MAX_LEVEL, PARTS, upgradedSpec } from './upgrades';
import { rockCapacity } from './climb';
import { DIFF_ORDER, diffIndex, tyreBonus, TYRES, Weather, WEATHER_ICONS, WEATHER_NAMES } from './weather';
import { CRUISE_CONTROL } from './upgrades';
import { CARDS, cardFor, cardOwned, ownedIds, STEP, type Card } from './album';
import { AlbumBook } from './albumBook';
import { COLLECTORS, collectorOwned, levelOf, xpOf, type Collector } from './level';
import { openCollector } from './holo';
import { openSticker } from './stickerView';
import { revealStickers } from './gift';
import { claimDaily, dailyOf, doneToday, GOAL_TEXT, goalMet, streakNow, type Daily } from './daily';
import {
  CIRCUITS,
  CircuitMode,
  circuitKey,
  circuitLength,
  CircuitRecord,
  circuitRaceLevel,
  fuitePlan,
  trialRockRange,
  fmtTime,
  isCircuitMode,
  MEDAL_BONUS,
  MEDAL_COLORS,
  MEDAL_NAMES,
  parTimes,
  trialZones,
} from './circuits';

/**
 * Entry point: wires the game loop, renderer, HUD, controls, screens, settings, audio and PWA.
 */
const $ = (id: string) => document.getElementById(id)!;
bootProgress(0.3, 'Préparation du jeu');

const settings = loadSettings();
settings.layout = 'gauche'; // v2.31: no left-handed layout any more
const profile = loadProfile();
// the home screen opens on a circuit mode (cruising has its own big button)
/** Modes with no world to pick and no circuit list: they start at once from their own button. */
const isSolo = (m: ModeId): boolean => m === 'cruising' || m === 'envol' || m === 'fuite';
/** Fuite (v2.70) has its own single mountain: its levels are saved under the 'alpes' key. */
const regionOf = (m: ModeId = profile.mode): RegionId => (m === 'fuite' ? 'alpes' : settings.region);
if (isSolo(profile.mode)) profile.mode = 'enduro';
if (profile.mxKind === 'tricks') profile.mxKind = 'time'; // the Figures event is gone from the cross world
let lastCircuitMode: ModeId = profile.mode;
settings.region = 'alpes';
const saveP = () => saveProfile(profile);

/**
 * v2.85: the cruising ride in progress is written down every few seconds (and when the game goes to
 * the background). If the phone closes the game, the next launch banks what the ride had earned.
 * It is wiped as soon as the ride is banked normally, so nothing is ever paid twice.
 */
// ---------------------------------------------------------------- rider level (v2.86)
const levelNow = () => levelOf(xpOf(profile));
const LEVEL_SEEN_KEY = 'mx.level.seen';
/** The ring at the top right of the home screen. */
function refreshLevel(pop = false): void {
  const L = levelNow();
  $('lvl-num').textContent = String(L.level);
  $('lvl-title').textContent = L.title;
  $('lvl-fill').setAttribute('stroke-dashoffset', String(122.5 * (1 - L.frac)));
  const ring = $('title-level');
  ring.title = L.span ? `Niveau ${L.level} · ${L.into.toLocaleString('fr-FR')} / ${L.span.toLocaleString('fr-FR')} XP` : `Niveau ${L.level} · niveau maximum`;
  if (pop) {
    ring.classList.remove('up');
    void ring.offsetWidth;
    ring.classList.add('up');
  }
}
/** A collector as a sticker for the gift box (vol 0 = collector). */
const collectorGift = (c: Collector): Card => ({ id: 1000 + c.id, name: c.name, vol: 0, bio: c.bio, tier: 3, img: c.frames[1] ?? c.frames[0], thumb: c.thumb, req: { mode: 'trial', region: 'alpes', n: c.level } });
/** The collectors of the levels reached since last time: one gift each. */
function revealCollectors(delay: number): void {
  const L = levelNow().level;
  let seen = 0;
  try {
    seen = Number(localStorage.getItem(LEVEL_SEEN_KEY) ?? 0) || 0;
    // v2.89: the experience scale changed: a level shown before but not reached now is given again later
    if (seen > L) seen = L;
    localStorage.setItem(LEVEL_SEEN_KEY, String(Math.max(seen, L)));
  } catch {
    return;
  }
  const won = COLLECTORS.filter((c) => c.level > seen && c.level <= L);
  if (!won.length) return;
  setTimeout(() => {
    refreshLevel(true);
    revealStickers(won.map(collectorGift), cardWhere, audio);
  }, delay);
}

const PENDING_KEY = 'mx.cruise.pending';
let pendingT = 0;
function writePending(): void {
  if (mp.inStage) return;
  const so = game.cruiseSoFar();
  if (!so || (so.total <= 0 && so.score <= 0)) return;
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ ...so, region: game.region }));
  } catch {
    /* storage unavailable */
  }
}
function clearPending(): void {
  pendingT = 0;
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    /* storage unavailable */
  }
}
/** Next launch: bank a ride the phone cut short. */
function bankPending(): void {
  let p: { total?: number; score?: number; region?: RegionId } | null = null;
  try {
    p = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null');
  } catch {
    p = null;
  }
  clearPending();
  if (!p) return;
  const total = Math.max(0, Math.floor(Number(p.total) || 0));
  const score = Math.max(0, Math.floor(Number(p.score) || 0));
  if (score > 0 && p.region) {
    const key = bestKey('cruising', p.region);
    if (score > (profile.best[key] ?? 0)) profile.best[key] = score;
  }
  if (total <= 0) {
    saveP();
    return;
  }
  profile.coins += total;
  profile.totalEarned += total;
  saveP();
  refreshTitle();
  setTimeout(() => toast(`💰 Ta dernière balade a été interrompue : ses ${total.toLocaleString('fr-FR')} pièces ont été gardées !`), 1500);
}
import { MX_CIRCUITS } from './mx/track';
const renderer = new GLRenderer($('app'), settings.quality);
/** Circuit currently picked for the selected mode and world. */
const circuitOf = (mode: ModeId = profile.mode) => profile.circuitSel[`${mode}:${regionOf(mode)}`] ?? 1;
/** The motocross track is its own world with its own three events. */
/** The motocross circuit of the selected world (1..5): each world has its own. */
const mxCircuitOf = () => Math.max(1, MX_CIRCUITS.findIndex((c) => c.id === settings.region) + 1);
const onCross = () => profile.crossSel && !isSolo(profile.mode);
/** v2.97 Défi du jour: its tile is the selection on the home screen (not saved), and the run it started. */
let dailySel = false;
let dailyRun: Daily | null = null;
const MX_EVENTS: { id: 'time' | 'tricks' | 'race'; name: string; icon: string; desc: string }[] = [
  { id: 'time', name: 'Time attack', icon: '<svg viewBox="0 0 48 36" aria-hidden="true"><circle cx="24" cy="20" r="12"/><path d="M24 20v-7M24 20l5 3M20 4h8M24 4v4"/></svg>', desc: 'Un seul tour, départ arrêté : bats ton propre chrono. Or, argent ou bronze selon le temps.' },
  { id: 'race', name: 'Course', icon: '<svg viewBox="0 0 48 36" aria-hidden="true"><path d="M10 32V4M10 6h26l-5 7 5 7H10"/><path d="M18 6v14M26 6v14M10 13h24"/></svg>', desc: 'Deux tours contre 7 pilotes qui freinent, se penchent et prennent la corde. Monte sur le podium.' },
];
const runOpts = () => ({ mx: onCross() ? profile.mxKind : null, region: isSolo(profile.mode) ? ('alpes' as RegionId) : onCross() ? ('cross' as RegionId) : settings.region, mode: onCross() ? (profile.mxKind === 'race' ? ('course' as ModeId) : ('enduro' as ModeId)) : profile.mode, model: bikeById(profile.bike), spec: upgradedSpec(bikeById(profile.bike), profile.upgrades[profile.bike]), tyres: profile.tyres, difficulty: onCross() || profile.mode === 'fuite' ? ('facile' as Difficulty) : profile.difficulty, circuit: onCross() ? mxCircuitOf() : circuitOf(), mxCircuit: onCross() ? mxCircuitOf() - 1 : 0, cruiseControl: profile.gear.includes('cruise') });
const dailyOpts = (d: Daily) => ({ ...runOpts(), mx: null, region: d.region, mode: d.mode as ModeId, difficulty: d.difficulty, circuit: d.circuit, mxCircuit: 0 });
const outfit = () => outfitById(profile.outfit);
const game = new Game({ ...runOpts(), mode: 'cruising', difficulty: 'facile', calm: true });
renderer.setPlayerModel(game.model, outfit());
const garage = new Garage(profile, saveP);
const controls = new Controls();
controls.bindings = settings.keys;
const hud = new Hud();
const audio = new Audio();
audio.setVolumes(settings.music, settings.sfx);

type ScreenName = 'title' | 'pause' | 'over' | 'settings' | 'garage' | 'circuits' | 'multi' | 'champ' | 'mpwait' | 'stats' | 'sleep' | 'album' | 'envol' | 'none';
const screens: Record<Exclude<ScreenName, 'none'>, HTMLElement> = {
  title: $('screen-title'),
  circuits: $('screen-circuits'),
  multi: $('screen-multi'),
  champ: $('screen-champ'),
  mpwait: $('screen-mpwait'),
  pause: $('screen-pause'),
  over: $('screen-over'),
  settings: $('screen-settings'),
  garage: $('screen-garage'),
  stats: $('screen-stats'),
  sleep: $('screen-sleep'),
  album: $('screen-album'),
  envol: $('screen-envol'),
};
let garageReturn: ScreenName = 'title';
const hudEl = $('hud');
const controlsEl = $('controls');
let settingsReturn: ScreenName = 'title';

function show(which: ScreenName): void {
  for (const [k, el] of Object.entries(screens)) el.classList.toggle('hidden', k !== which);
  const inRun = which === 'none' || which === 'pause' || (which === 'settings' && settingsReturn === 'pause');
  hudEl.classList.toggle('hidden', !inRun);
  controlsEl.classList.toggle('hidden', which !== 'none');
  // music: menu track on menus, game track while riding (quieter when paused)
  if (which === 'none') audio.music('game', 1);
  else if (which === 'pause' || (which === 'settings' && settingsReturn === 'pause')) audio.music('game', 0.45);
  else audio.music('menu', 1);
  // pause: every sound stops; any other screen: sound on
  if (which === 'pause' || (which === 'settings' && settingsReturn === 'pause')) audio.pauseAll();
  else audio.resumeAll();
  if (which === 'garage') garage.open();
  else garage.close();
}

const MODE_ICONS: Record<ModeId, string> = {
  cruising: '<svg viewBox="0 0 48 36" aria-hidden="true"><path d="M2 32 L15 14 L22 22 L32 8 L46 32Z"/><circle cx="39" cy="8" r="4"/><path d="M16 32 L24 24 L30 32" /></svg>',
  trial: '<svg viewBox="0 0 48 36" aria-hidden="true"><path d="M3 33h11V21h18v12h13"/><circle cx="13" cy="15" r="4.5"/><circle cx="30" cy="9" r="4.5"/><path d="M13 15 L21 8 L30 9"/></svg>',
  enduro: '<svg viewBox="0 0 48 36" aria-hidden="true"><path d="M2 34 C12 12 19 9 24 9 C30 9 37 14 46 34Z"/><path d="M24 9V2 l8 2.6 -8 2.6"/><path d="M10 29 l3 -3 M36 27 l3 3"/></svg>',
  envol: '<svg viewBox="0 0 48 36" aria-hidden="true"><path d="M2 8c8 0 14 6 20 14l5 6"/><path d="M27 28l4-3 6-1"/><path d="M30 12c4-3 9-3 13 0"/><circle cx="37" cy="17" r="2"/></svg>',
  fuite: '<svg viewBox="0 0 48 36" aria-hidden="true"><circle cx="12" cy="14" r="9"/><path d="M6 12l4 2 3-4M10 20l4-1"/><path d="M2 34l44-12"/><path d="M30 30l4-5 4 3"/></svg>',
  course: '<svg viewBox="0 0 48 36" aria-hidden="true"><path d="M9 35V3"/><path d="M9 4h30v17H9z"/><path d="M9 4h7.5v4.25H9zm15 0h7.5v4.25H24zM16.5 8.25H24v4.25h-7.5zm15 0H39v4.25h-7.5zM9 12.5h7.5v4.25H9zm15 0h7.5v4.25H24zM16.5 16.75H24V21h-7.5zm15 0H39V21h-7.5z" fill="currentColor" stroke="none"/></svg>',
};
const WORLD_ICONS: Record<RegionId, string> = {
  alpes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 20l7-12 4 6 3-4 6 10z"/><path d="M7.5 10.5L9 8l1.6 2.6"/></svg>',
  foret: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3l5 8H3zM8 9l6 9H2zM8 18v3M17 7l4 7h-8zM17 14v6"/></svg>',
  canyon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 20V9h6v4h3V6h6v8h5v6z"/></svg>',
  desert: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="17" cy="6" r="2.5"/><path d="M2 19c4-5 8-5 12-1 3-3 5-3 8-1"/><path d="M7 19v-7M5 14v-2h2M9 15v-2H7"/></svg>',
  sf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 18h20M5 18V8M17 18V8M5 9c3 4 9 4 12 0M2 14l3-5M22 14l-3-5"/></svg>',
  cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 19c2 0 3-6 5-6s3 6 5 6 3-9 5-9 3 9 5 9"/><path d="M12 3v5M12 3l4 1.5L12 6"/></svg>',
};

const MODE_SHORT: Record<ModeId, string> = {
  cruising: 'Balade',
  trial: 'Obstacles',
  enduro: 'Collines',
  course: '8 pilotes',
  envol: 'Record de saut',
  fuite: 'Éboulement',
};

// ---------------------------------------------------------------- progression (v2.60)
/**
 * Developer mode (password in the settings): every world, circuit, difficulty and the cross
 * circuits open, every bike, outfit, tyre and gadget owned. The profile from before is kept
 * aside and comes back when the mode is switched off.
 */
const DEV_KEY = 'mx.dev';
const DEV_BACKUP = 'mx.profile.beforeDev';
const DEV_PASSWORD = 'ludogo';
let devMode = ((): boolean => {
  try {
    return localStorage.getItem(DEV_KEY) === '1';
  } catch {
    return false;
  }
})();

const rec = (mode: CircuitMode, n: number, d: Difficulty, region: RegionId = regionOf(mode)): CircuitRecord | undefined => profile.circuits[circuitKey(mode, region, n, d)];
const doneAny = (mode: CircuitMode, n: number, region: RegionId = regionOf(mode)) => DIFF_ORDER.some((d) => rec(mode, n, d, region)?.done);
const unlocked = (mode: CircuitMode, n: number) => devMode || n === 1 || doneAny(mode, n - 1);
/** Each difficulty (= weather) of a circuit opens once the previous one is finished. */
const diffUnlocked = (mode: CircuitMode, n: number, d: Difficulty) => {
  const i = diffIndex(d);
  if (mode === 'fuite') return i === 0;
  return devMode || i === 0 || !!rec(mode, n, DIFF_ORDER[i - 1])?.done;
};
/**
 * v2.63 — Worlds open one after the other: finish WORLD_UNLOCK circuits (trial, enduro or course,
 * any difficulty) in the previous one. The first world is always open.
 */
const WORLD_UNLOCK = 10;
/**
 * The Circuit 3D (motocross tracks): finish CROSS_UNLOCK circuits in the whole universe (v2.64). Cruising needs no unlock (it crosses
 * every world and the 3D track already).
 */
const WORLDS: RegionId[] = REGION_ORDER.filter((x) => x !== 'cross');
/** Circuits finished in a world, every circuit mode together (any difficulty). */
function worldDone(region: RegionId): number {
  let n = 0;
  for (const mode of ['trial', 'enduro', 'course'] as CircuitMode[]) for (let i = 1; i <= CIRCUITS; i++) if (doneAny(mode, i, region)) n++;
  return n;
}
/** Players of older versions keep what they already played: a world (or the 3D circuit) with a finished circuit stays open. */
const playedIn = (region: RegionId) => Object.entries(profile.circuits).some(([k, v]) => v.done && k.split(':')[1] === region);
const prevWorld = (region: RegionId): RegionId | null => WORLDS[WORLDS.indexOf(region) - 1] ?? null;
function worldOpen(region: RegionId): boolean {
  const prev = prevWorld(region);
  return devMode || !prev || playedIn(region) || (worldOpen(prev) && worldDone(prev) >= WORLD_UNLOCK);
}
/** v2.64 — The Circuit 3D opens once CROSS_UNLOCK circuits are finished in the whole universe (all worlds together). */
const CROSS_UNLOCK = 15;
const universeDone = () => WORLDS.reduce((n, w) => n + worldDone(w), 0);
/** The Circuit 3D is one for every world (each world has its own track once it is open). */
const crossOpen = () => devMode || playedIn('cross') || universeDone() >= CROSS_UNLOCK;
/** Lock label: progress toward the next unlock (x/10). */
const lockProgress = (prev: RegionId) => `🔒 ${Math.min(worldDone(prev), WORLD_UNLOCK)}/${WORLD_UNLOCK}`;
/** Short message near the bottom of the screen (locked world, developer mode…). */
let toastTimer = 0;
function toast(html: string): void {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.getElementById('app')!.appendChild(el);
  }
  el.innerHTML = html;
  el.classList.add('on');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el!.classList.remove('on'), 3200);
}
const cruiseLevel = () => profile.cruiseUnlock[settings.region] ?? 0;
/** Medal counts for a mode in the current world (every difficulty) and circuits done. */
function medalCounts(mode: CircuitMode): { done: number; gold: number; silver: number; bronze: number } {
  const c = { done: 0, gold: 0, silver: 0, bronze: 0 };
  for (let n = 1; n <= CIRCUITS; n++) {
    if (doneAny(mode, n)) c.done++;
    for (const d of DIFF_ORDER) {
      const r = rec(mode, n, d);
      if (r?.medal === 3) c.gold++;
      else if (r?.medal === 2) c.silver++;
      else if (r?.medal === 1) c.bronze++;
    }
  }
  return c;
}
/** Difficulty buttons with their weather icon (locked ones greyed). */
function diffButtons(isOpen: (d: Difficulty) => boolean): string {
  return DIFF_ORDER.map((d, i) => `<button class="diff wx${i}${profile.difficulty === d ? ' selected' : ''}" data-diff="${d}"${isOpen(d) ? '' : ' disabled'}>${WEATHER_ICONS[i]}<span>${DIFFICULTIES[i].name}</span><small>${WEATHER_NAMES[i]}</small></button>`).join('');
}
const medalIco = (m: number) => `<i class="medal-ico" style="--m:${MEDAL_COLORS[m] || '#666'}"></i>`;

function updateBest(): void {
  const mode = profile.mode;
  const dt = $('mode-daily');
  const today = doneToday(profile);
  dt.classList.toggle('done', today);
  dt.querySelector('.medals')!.innerHTML = today ? '<span>Réussi</span>' : `<i class="coin-ico"></i>${dailyOf().reward}`;
  if (dailySel) {
    const st = streakNow(profile);
    $('best-title').textContent = st ? `${st} 🔥` : '—';
    $('best-title').parentElement!.firstChild!.textContent = 'SÉRIE ';
  } else if (onCross()) {
    const k = profile.mxKind;
    const r = profile.circuits[circuitKey(k === 'race' ? 'course' : 'enduro', 'cross', mxCircuitOf(), 'facile')];
    const txt = k === 'time' ? (r?.time !== undefined ? fmtTime(r.time) : '—') : k === 'tricks' ? (profile.best.mxtricks ? `${profile.best.mxtricks} saltos` : '—') : r?.place ? `${r.place}${r.place === 1 ? 're' : 'e'} place` : '—';
    $('best-title').innerHTML = `${r?.medal ? medalIco(r.medal) + ' ' : ''}${txt}`;
    $('best-title').parentElement!.firstChild!.textContent = 'RECORD ';
  } else if (isCircuitMode(mode)) {
    const c = medalCounts(mode);
    $('best-title').innerHTML = `${c.done}/${CIRCUITS} · ${medalIco(3)} ${c.gold}`;
    $('best-title').parentElement!.firstChild!.textContent = 'CIRCUITS ';
  } else {
    const v = Math.max(0, ...REGION_ORDER.map((r) => profile.best[bestKey(mode, r)] ?? 0));
    $('best-title').textContent = v ? `${v.toLocaleString('fr-FR')} m` : '—';
    $('best-title').parentElement!.firstChild!.textContent = 'RECORD ';
  }
  const cd = $('cruise-diffs');
  // cruising: no weather to choose any more (it changes by itself during the ride)
  cd.classList.add('hidden');
  if (false as boolean) {
    if (diffIndex(profile.difficulty) > cruiseLevel()) profile.difficulty = DIFF_ORDER[cruiseLevel()];
    cd.innerHTML = diffButtons((d) => diffIndex(d) <= cruiseLevel());
  }
  $('title-coins').textContent = profile.coins.toLocaleString('fr-FR');
  $('title-pseudo').textContent = settings.pseudo.trim();
  for (const el of $('modes').querySelectorAll<HTMLElement>('.mode-card')) {
    const m = el.dataset.mode as ModeId;
    const box = el.querySelector('.medals')!;
    if (isCircuitMode(m)) {
      const c = medalCounts(m);
      box.innerHTML = `${medalIco(c.gold ? 3 : c.silver ? 2 : c.done ? 1 : 0)}${c.done}/${CIRCUITS}`;
    }
  }
  const xm = $('mode-cross').querySelector('.medals');
  if (xm) xm.textContent = crossOpen() ? '' : `🔒 ${Math.min(universeDone(), CROSS_UNLOCK)}/${CROSS_UNLOCK}`;
}

function refreshTitle(): void {
  refreshLevel();
  if (isSolo(profile.mode)) profile.mode = lastCircuitMode; // back on the home screen
  if (!worldOpen(settings.region)) settings.region = 'alpes';
  if (profile.crossSel && !crossOpen()) profile.crossSel = false;
  // locks on the world strip and on the cross card
  for (const el of $('regions').querySelectorAll<HTMLElement>('.world-card')) {
    const id = el.dataset.region as RegionId;
    const open = worldOpen(id);
    el.classList.toggle('locked', !open);
    const prev = prevWorld(id);
    const lk = el.querySelector('.w-lock')!;
    lk.textContent = open || !prev ? '' : worldOpen(prev) ? lockProgress(prev) : '🔒';
    el.title = open || !prev ? REGIONS[id].subtitle : `Termine ${WORLD_UNLOCK} niveaux à ${REGIONS[prev].name} pour débloquer ${REGIONS[id].name}`;
  }
  const xc = $('mode-cross');
  xc.classList.toggle('locked', !crossOpen());
  xc.title = crossOpen() ? 'Circuit 3D' : `Termine ${CROSS_UNLOCK} niveaux dans l'univers pour débloquer le Circuit 3D`;
  const cross = onCross();
  // the motocross circuit of the world is one more mode, the last of the strip
  for (const el of $('modes').querySelectorAll<HTMLElement>('.mode-card[data-mode]')) el.classList.toggle('selected', !dailySel && !cross && el.dataset.mode === profile.mode);
  $('mode-cross').classList.toggle('selected', !dailySel && cross);
  $('mode-daily').classList.toggle('selected', dailySel);
  const m = MODES.find((x) => x.id === profile.mode)!;
  // cruising crosses every world: no world is picked (a tap on one goes to its circuits)
  for (const el of $('regions').querySelectorAll<HTMLElement>('.world-card')) el.classList.toggle('selected', !dailySel && !isSolo(profile.mode) && el.dataset.region === settings.region);
  $('world-all').classList.toggle('hidden', m.id !== 'cruising');
  if (dailySel) {
    const d = dailyOf();
    $('mode-desc').innerHTML = `<span class="dl-where"><b>${REGIONS[d.region].name}</b> · <span>${MODES.find((x) => x.id === d.mode)!.name}</span> ${d.circuit} · <span>${WEATHER_NAMES[diffIndex(d.difficulty)]}</span></span><span class="dl-goal">${GOAL_TEXT[d.goal]}</span>`;
  } else $('mode-desc').textContent = cross ? `${MX_CIRCUITS[mxCircuitOf() - 1].name} · ${MX_EVENTS.find((e) => e.id === profile.mxKind)!.desc}` : m.description;
  buildMxCircuits(cross && !dailySel);
  updateBest();
}

/** Sub-menu of the cross mode: time attack or race (the medal of this world's circuit shown on it). */
function buildMxCircuits(show: boolean): void {
  const box = $('mx-circuits');
  box.classList.toggle('hidden', !show);
  if (!show) return;
  box.innerHTML = MX_EVENTS.map((e) => {
    const r = profile.circuits[circuitKey(e.id === 'race' ? 'course' : 'enduro', 'cross', mxCircuitOf(), 'facile')];
    return `<button class="mxc${profile.mxKind === e.id ? ' selected' : ''}" data-k="${e.id}"><span class="mxc-ico">${e.icon}</span><b>${e.name}</b>${r?.medal ? `<i class="medal-ico" style="--m:${MEDAL_COLORS[r.medal] || '#666'}"></i>` : ''}</button>`;
  }).join('');
  for (const el of box.querySelectorAll<HTMLElement>('.mxc'))
    el.addEventListener('click', () => {
      profile.mxKind = el.dataset.k as 'time' | 'race';
      saveP();
      refreshTitle();
    });
}

function buildModes(): void {
  $('modes').innerHTML =
    MODES.filter((m) => !isSolo(m.id)).map((m) => `<button class="mode-card" data-mode="${m.id}">${MODE_ICONS[m.id]}<b>${m.name}</b><small>${MODE_SHORT[m.id]}</small><span class="medals"></span></button>`).join('') +
    `<button class="mode-card" id="mode-cross"><svg viewBox="0 0 48 36" aria-hidden="true"><path d="M4 30c6 0 8-12 14-12s6 8 12 8 6-14 14-14"/><path d="M4 33h40"/></svg><b>Circuit 3D</b><small>Style MXGP</small><span class="medals"></span></button>` +
    `<button class="mode-card daily" id="mode-daily"><svg viewBox="0 0 48 36" aria-hidden="true"><rect x="9" y="6" width="30" height="27" rx="4"/><path d="M9 14h30M17 3v6M31 3v6"/><path d="M18 23l4 4 8-8"/></svg><b>Défi du jour</b><small></small><span class="medals"></span><i class="daily-dot"></i></button>`;
  $('mode-daily').addEventListener('click', () => {
    dailySel = true;
    refreshTitle();
  });
  $('mode-cross').addEventListener('click', () => {
    if (!crossOpen()) {
      toast(`🔒 Circuit 3D : termine ${CROSS_UNLOCK} niveaux dans l'univers (${Math.min(universeDone(), CROSS_UNLOCK)}/${CROSS_UNLOCK}).`);
      return;
    }
    profile.crossSel = true;
    dailySel = false;
    if (isSolo(profile.mode)) profile.mode = 'enduro';
    saveP();
    refreshTitle();
    closePickers();
  });
  for (const el of $('modes').querySelectorAll('.mode-card[data-mode]'))
    el.addEventListener('click', () => {
      profile.mode = (el as HTMLElement).dataset.mode as ModeId;
      profile.crossSel = false;
      dailySel = false;
      lastCircuitMode = profile.mode;
      saveP();
      refreshTitle();
      closePickers();
    });
  for (const id of ['circ-diffs', 'cruise-diffs'])
    $(id).addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLButtonElement>('.diff');
      if (!el || el.disabled) return;
      profile.difficulty = el.dataset.diff as Difficulty;
      saveP();
      if (id === 'circ-diffs') renderCircuits();
      else updateBest();
    });
}

// ---------------------------------------------------------------- mode / world pickers

/** The home screen only shows the chosen mode and world as words; a tap opens the choice. */
function closePickers(): void {
  /* v2.25: modes and worlds are always on the home screen, nothing to close */
}

// ---------------------------------------------------------------- circuits screen

function openCircuits(): void {
  const mode = profile.mode as CircuitMode;
  // pick the selected circuit, or the first one not finished yet
  let n = circuitOf();
  if (!unlocked(mode, n)) n = 1;
  profile.circuitSel[`${mode}:${regionOf(mode)}`] = n;
  renderCircuits();
  show('circuits');
}

function renderCircuits(): void {
  const mode = profile.mode as CircuitMode;
  const sel = circuitOf();
  // keep the chosen difficulty only if it is open on this circuit
  if (mode !== 'fuite') while (!diffUnlocked(mode, sel, profile.difficulty)) profile.difficulty = DIFF_ORDER[diffIndex(profile.difficulty) - 1];
  const dsel: Difficulty = mode === 'fuite' ? 'facile' : profile.difficulty;
  const di = diffIndex(dsel);
  $('circ-mode').textContent = MODES.find((m) => m.id === mode)!.name;
  $('circ-world').textContent = mode === 'fuite' ? 'La Montagne' : REGIONS[settings.region].name;
  const c = medalCounts(mode);
  $('circ-medals').innerHTML = `<span>${medalIco(3)} ${c.gold}</span><span>${medalIco(2)} ${c.silver}</span><span>${medalIco(1)} ${c.bronze}</span>`;
  let next = 0;
  for (let n = 1; n <= CIRCUITS && !next; n++) if (!doneAny(mode, n)) next = n;
  const tiles: string[] = [];
  for (let n = 1; n <= CIRCUITS; n++) {
    const open = unlocked(mode, n);
    const r = rec(mode, n, dsel);
    const best = Math.max(0, ...DIFF_ORDER.map((d) => rec(mode, n, d)?.medal ?? 0));
    const sub = r?.done ? (mode === 'course' ? `${r.place}${r.place === 1 ? 'er' : 'e'}` : fmtTime(r.time ?? 0)) : '';
    const pips = DIFF_ORDER.map((d, i) => `<i class="pip wx${i}${rec(mode, n, d)?.done ? ' on' : ''}"></i>`).join('');
    const cls = ['circ-tile', open ? '' : 'locked', n === sel ? 'selected' : '', n === next && open ? 'next' : ''].join(' ');
    tiles.push(`<button class="${cls}" data-n="${n}"${open ? '' : ' disabled'}>${best ? medalIco(best) : ''}<b>${n}</b>${sub ? `<small>${sub}</small>` : ''}<span class="pips">${pips}</span></button>`);    // v2.83: each line of 5 levels ends with the sticker it gives (grey until won)
    const stk = n % STEP === 0 ? cardFor(mode, regionOf(mode), n) : undefined;
    if (stk) {
      const has = stickerOwned(stk);
      tiles.push(`<button class="circ-stk ${has ? 'has' : 'locked'}" data-id="${stk.id}" aria-label="${stk.name}"><img src="${stk.thumb}" alt="" draggable="false"><small>${has ? stk.name : `Niveau ${n}`}</small></button>`);
    }
  }
  $('circ-grid').innerHTML = tiles.join('');
  // details of the selected circuit
  $('circ-num').textContent = `Circuit ${sel}`;
  const km = (circuitLength(mode, sel) / 1000).toFixed(1).replace('.', ',');
  let meta = '';
  if (mode === 'trial') {
    const hi = trialRockRange(sel, di)[1];
    const spec = upgradedSpec(bikeById(profile.bike), profile.upgrades[profile.bike]);
    const cap = rockCapacity({ ...spec, grip: spec.grip * tyreBonus(profile.tyres, di as Weather) }, di as Weather);
    const need = BIKES.find((b) => rockClimb(b.id, di) >= hi - 0.05);
    meta = `${trialZones(sel)} zones · rochers jusqu’à ${hi.toFixed(1).replace('.', ',')} m · chute = +15 s`;
    if (cap < hi - 0.05) meta += ` <b class="warn">⚠ ${bikeById(profile.bike).name} trop faible : il faut ${need ? need.name : 'une meilleure moto'}</b>`;
  } else if (mode === 'fuite') meta = `${km} km · éboulement à ${Math.round(fuitePlan(sel).v * 3.6)} km/h${fuitePlan(sel).surges.length ? ' · accélérations' : ''}`;
  else if (mode === 'enduro') meta = `${km} km · grosses collines`;
  else meta = `${km} km · pilotes niveau ${circuitRaceLevel(sel)}`;
  $('circ-meta').innerHTML = meta;
  $('circ-diffs').classList.toggle('hidden', mode === 'fuite');
  $('circ-diffs').innerHTML = diffButtons((d) => diffUnlocked(mode, sel, d));
  const r = rec(mode, sel, dsel);
  const got = r?.medal ?? 0;
  if (mode === 'course') {
    $('circ-goals').innerHTML = [3, 2, 1].map((m) => `<li class="${got >= m ? 'got' : ''}">${medalIco(m)} ${m === 3 ? '1re place' : m === 2 ? '2e place' : '3e place'}</li>`).join('');
    $('circ-best').textContent = r?.place ? `Meilleure place : ${r.place}${r.place === 1 ? 're' : 'e'}` : '';
  } else {
    const p = parTimes(mode, sel, di);
    $('circ-goals').innerHTML = [
      `<li class="${got >= 3 ? 'got' : ''}">${medalIco(3)} moins de ${fmtTime(p.gold)}</li>`,
      `<li class="${got >= 2 ? 'got' : ''}">${medalIco(2)} moins de ${fmtTime(p.silver)}</li>`,
      `<li class="${got >= 1 ? 'got' : ''}">${medalIco(1)} ${mode === 'fuite' ? 'échapper à l’éboulement' : 'arriver au bout'}</li>`,
    ].join('');
    $('circ-best').textContent = r?.time ? `Record : ${fmtTime(r.time)}` : '';
  }
  ($('btn-circ-go') as HTMLButtonElement).disabled = !unlocked(mode, sel);
}

$('circ-grid').addEventListener('click', (e) => {
  const sk = (e.target as HTMLElement).closest<HTMLElement>('.circ-stk');
  if (sk) {
    const c = CARDS[Number(sk.dataset.id)];
    if (stickerOwned(c)) openSticker(c, cardWhere(c));
    else toast(`🎁 « ${c.name} » : termine le niveau ${c.req.n} (médaille de bronze) pour gagner cet autocollant.`);
    return;
  }
  const el = (e.target as HTMLElement).closest<HTMLElement>('.circ-tile');
  if (!el || el.classList.contains('locked')) return;
  const n = Number(el.dataset.n);
  const key = `${profile.mode}:${regionOf()}`;
  if (profile.circuitSel[key] === n) {
    start();
    return;
  }
  profile.circuitSel[key] = n;
  saveP();
  renderCircuits();
});

// ---------------------------------------------------------------- regions (levels)

function buildRegions(): void {
  const box = $('regions');
  box.innerHTML = '';
  for (const id of REGION_ORDER.filter((x) => x !== 'cross')) {
    const r = REGIONS[id];
    const b = document.createElement('button');
    b.className = 'world-card' + (id === settings.region ? ' selected' : '');
    b.dataset.region = id;
    const thumb =
      id === 'sf'
        ? 'linear-gradient(180deg,#3a7ad8 0%,#ffd2a8 42%,#8a96aa 43%,#6a7488 58%,#3a6a9a 59%,#2a4a6a 100%)'
        : id === 'desert'
        ? 'linear-gradient(180deg,#5d9be6 0%,#fbe3b8 48%,#f6d39a 49%,#e8b676 70%,#cf9152 100%)'
        : id === 'canyon'
          ? 'linear-gradient(180deg,#5aa2f0 0%,#ffd9a8 45%,#d9824a 46%,#a8552f 75%,#7a3b22 100%)'
          : `url(/res/backdrop-alps-forest.webp)`;
    const photo = id === 'alpes' || id === 'foret';
    void thumb;
    void photo;
    b.innerHTML = `<i class="w-ico">${WORLD_ICONS[id]}</i><span>${r.name}</span><small class="w-lock"></small>`;
    b.title = r.subtitle;
    b.addEventListener('click', () => {
      if (!worldOpen(id)) {
        const prev = prevWorld(id)!;
        toast(`🔒 ${r.name} : termine ${WORLD_UNLOCK} niveaux à ${REGIONS[prev].name} (${Math.min(worldOpen(prev) ? worldDone(prev) : 0, WORLD_UNLOCK)}/${WORLD_UNLOCK}).`);
        return;
      }
      settings.region = id as RegionId;
      dailySel = false;
      // worlds are for the circuits: leaving cruising when one is picked
      if (isSolo(profile.mode)) profile.mode = 'enduro';
      saveP();
      refreshTitle();
      saveSettings(settings);
      for (const el of box.querySelectorAll('.world-card')) el.classList.toggle('selected', (el as HTMLElement).dataset.region === id);
      updateBest();
    });
    box.appendChild(b);
  }
}

// ---------------------------------------------------------------- settings screen

function applyQuality(q: Quality): void {
  for (const b of $('set-quality').querySelectorAll('.layout-opt')) b.classList.toggle('selected', (b as HTMLElement).dataset.quality === q);
}

function applyLayout(l: Layout): void {
  controlsEl.classList.remove('layout-gauche', 'layout-centre', 'layout-inverse');
  controlsEl.classList.add('layout-' + l);
}

/** Keyboard binding buttons: tap one, then press the key to give it. */
function buildKeys(waiting?: KeyAction): void {
  const box = $('set-keys');
  box.innerHTML = KEY_ACTIONS.map((a) => `<span>${a.label}</span><button class="key-btn${waiting === a.id ? ' wait' : ''}" data-a="${a.id}">${waiting === a.id ? 'Appuie sur une touche…' : keyLabel(settings.keys[a.id])}</button>`).join('');
  for (const b of box.querySelectorAll<HTMLButtonElement>('.key-btn'))
    b.addEventListener('click', () => {
      const id = b.dataset.a as KeyAction;
      buildKeys(id);
      controls.capture = (key) => {
        if (key !== 'escape') {
          // a key already used by another action is swapped
          const other = KEY_ACTIONS.find((x) => x.id !== id && settings.keys[x.id] === key);
          if (other) settings.keys[other.id] = settings.keys[id];
          settings.keys[id] = key;
          saveSettings(settings);
        }
        buildKeys();
      };
    });
}

/** Fold / unfold the keyboard configuration (a waiting key capture is dropped when it folds). */
function setKeysOpen(open: boolean): void {
  const panel = $('keys-panel');
  panel.classList.toggle('open', open);
  $('keys-fold').classList.toggle('open', open);
  $('keys-toggle').setAttribute('aria-expanded', String(open));
  if (!open) {
    controls.capture = null;
    buildKeys();
  } else {
    window.setTimeout(() => $('keys-fold').scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 340);
  }
}

function openSettings(from: ScreenName): void {
  setKeysOpen(false);
  buildKeys();
  settingsReturn = from;
  const m = $('set-music') as HTMLInputElement;
  const s = $('set-sfx') as HTMLInputElement;
  m.value = String(Math.round(settings.music * 100));
  s.value = String(Math.round(settings.sfx * 100));
  $('set-music-v').textContent = m.value;
  $('set-sfx-v').textContent = s.value;
  ($('set-vibration') as HTMLInputElement).checked = settings.vibration;
  ($('set-pseudo') as HTMLInputElement).value = settings.pseudo;
  applyLayout(settings.layout);
  applyQuality(settings.quality);
  syncTimerUI();
  syncDevUI();
  show('settings');
}

// ---------------------------------------------------------------- developer mode (v2.60)
function syncDevUI(): void {
  $('dev-off').classList.toggle('hidden', devMode);
  $('dev-on').classList.toggle('hidden', !devMode);
  ($('dev-pass') as HTMLInputElement).value = '';
}
function devOn(): void {
  const input = $('dev-pass') as HTMLInputElement;
  if (input.value.trim().toLowerCase() !== DEV_PASSWORD) {
    input.value = '';
    toast('Mot de passe incorrect');
    return;
  }
  try {
    localStorage.setItem(DEV_BACKUP, JSON.stringify(profile));
    localStorage.setItem(DEV_KEY, '1');
  } catch {
    /* storage unavailable: the mode lasts until the game is closed */
  }
  devMode = true;
  for (const b of BIKES) if (!profile.owned.includes(b.id)) profile.owned.push(b.id);
  for (const o of OUTFITS) if (!profile.outfits.includes(o.id)) profile.outfits.push(o.id);
  for (const t of TYRES) if (!profile.tyres.includes(t.id)) profile.tyres.push(t.id);
  if (!profile.gear.includes(CRUISE_CONTROL.id)) profile.gear.push(CRUISE_CONTROL.id);
  profile.coins = Math.max(profile.coins, 999999);
  saveP();
  syncDevUI();
  refreshTitle();
  toast('🛠️ Mode développeur : mondes, circuits, météos, motos et tenues débloqués');
}
function devOff(): void {
  devMode = false;
  try {
    localStorage.removeItem(DEV_KEY);
    const raw = localStorage.getItem(DEV_BACKUP);
    if (raw) {
      // the game from before the developer mode comes back
      localStorage.setItem('mx.profile.v1', raw);
      localStorage.removeItem(DEV_BACKUP);
      const back = loadProfile();
      for (const k of Object.keys(profile)) delete (profile as unknown as Record<string, unknown>)[k];
      Object.assign(profile, back);
    }
  } catch {
    /* storage unavailable */
  }
  if (!profile.owned.includes(profile.bike)) profile.bike = 'explorer';
  if (!profile.outfits.includes(profile.outfit)) profile.outfit = 'moto';
  saveP();
  syncDevUI();
  refreshTitle();
  renderer.setPlayerModel(bikeById(profile.bike), outfit());
  toast('Mode développeur désactivé : ta partie d’avant est revenue');
}
$('dev-go').addEventListener('click', devOn);
$('dev-pass').addEventListener('keydown', (e) => {
  if ((e as KeyboardEvent).key === 'Enter') devOn();
});
$('dev-stop').addEventListener('click', devOff);

function bindSettings(): void {
  $('keys-toggle').addEventListener('click', () => setKeysOpen(!$('keys-panel').classList.contains('open')));
  $('keys-reset').addEventListener('click', () => {
    Object.assign(settings.keys, DEFAULT_KEYS);
    saveSettings(settings);
    buildKeys();
  });
  const m = $('set-music') as HTMLInputElement;
  const s = $('set-sfx') as HTMLInputElement;
  const onVol = () => {
    settings.music = Number(m.value) / 100;
    settings.sfx = Number(s.value) / 100;
    $('set-music-v').textContent = m.value;
    $('set-sfx-v').textContent = s.value;
    audio.setVolumes(settings.music, settings.sfx);
    saveSettings(settings);
  };
  m.addEventListener('input', onVol);
  s.addEventListener('input', onVol);
  for (const b of $('set-quality').querySelectorAll('.layout-opt')) {
    b.addEventListener('click', () => {
      settings.quality = (b as HTMLElement).dataset.quality as Quality;
      applyQuality(settings.quality);
      renderer.setQuality(settings.quality);
      saveSettings(settings);
    });
  }
  ($('set-pseudo') as HTMLInputElement).addEventListener('input', (e) => {
    settings.pseudo = (e.target as HTMLInputElement).value.slice(0, 14);
    saveSettings(settings);
    mp.multi?.updateProfile(settings.pseudo.trim() || 'Pilote', MULTI_BIKE.id, profile.outfit);
    updateBest();
  });
  for (const b of $('set-fps').querySelectorAll('.layout-opt')) {
    b.addEventListener('click', () => {
      const v = (b as HTMLElement).dataset.fps;
      settings.fps = v === '60' || v === '30' ? v : 'auto';
      saveSettings(settings);
      showFps();
    });
  }
  showFps();
  // the row is always called LANGUAGE (whatever the language); the button shows the language in use
  $('set-lang').textContent = LANGS.find((l) => l.id === lang)?.name ?? lang;
  $('set-lang').addEventListener('click', () => openLangPicker(false));
  ($('set-vibration') as HTMLInputElement).addEventListener('change', (e) => {
    settings.vibration = (e.target as HTMLInputElement).checked;
    saveSettings(settings);
  });
  $('btn-settings-back').addEventListener('click', () => show(settingsReturn === 'sleep' && !asleep() ? 'title' : settingsReturn));
  $('btn-settings-title').addEventListener('click', () => {
    audio.unlock();
    openSettings('title');
  });
  $('btn-settings-pause').addEventListener('click', () => openSettings('pause'));
}

// ---------------------------------------------------------------- flow

/** Fullscreen + landscape lock where the platform allows it (Android, installed PWA). */
type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
const fsSupported = () => !!(document.documentElement.requestFullscreen || (document.documentElement as FsEl).webkitRequestFullscreen);
const isFullscreen = () => !!(document.fullscreenElement || (document as FsDoc).webkitFullscreenElement);

/**
 * v2.59: running inside the Play Store app (TWA) or as an installed PWA. The app is already
 * fullscreen (manifest "display": "fullscreen"), so the fullscreen buttons are hidden and the
 * Fullscreen API is never called there, to avoid conflicts. Checked once at start-up, before any
 * requestFullscreen (which would also make "display-mode: fullscreen" match in a plain browser tab).
 */
const IN_APP = ((): boolean => {
  try {
    if (document.referrer.startsWith('android-app://')) {
      sessionStorage.setItem('mx-in-app', '1');
      return true;
    }
    if (sessionStorage.getItem('mx-in-app') === '1') return true;
  } catch {
    /* storage unavailable */
  }
  return ['fullscreen', 'standalone'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
})();
document.documentElement.classList.toggle('in-app', IN_APP);

async function enterFullscreen(): Promise<void> {
  const el = document.documentElement as FsEl;
  if (IN_APP || isFullscreen()) return;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
    else await el.webkitRequestFullscreen?.();
  } catch {
    /* refused (no user gesture, or not allowed) */
  }
}

async function toggleFullscreen(): Promise<void> {
  if (IN_APP) return;
  if (isFullscreen()) {
    const d = document as FsDoc;
    try {
      if (document.exitFullscreen) await document.exitFullscreen();
      else await d.webkitExitFullscreen?.();
    } catch {
      /* ignore */
    }
  } else await immersive();
}

/** Fullscreen class on <html>: out of fullscreen the buttons keep a small margin from the edges. */
function syncFullscreen(): void {
  const fs = IN_APP || isFullscreen();
  document.documentElement.classList.toggle('fs', fs);
  document.documentElement.classList.toggle('no-fs-api', !fsSupported());
  for (const b of document.querySelectorAll('.fs-btn, .fs-toggle')) b.classList.toggle('active', fs);
  const l = document.getElementById('fs-label');
  if (l) l.textContent = fs ? 'QUITTER' : 'ACTIVER';
  renderer.resize();
}
document.addEventListener('fullscreenchange', syncFullscreen);
document.addEventListener('webkitfullscreenchange', syncFullscreen);

async function immersive(): Promise<void> {
  if (IN_APP) return; // the app is already fullscreen and in landscape (Android manifest)
  try {
    await enterFullscreen();
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o.lock?.('landscape');
  } catch {
    /* not supported: the "turn your phone" screen covers portrait */
  }
}

/**
 * v2.87: back from another app, Android may leave the status bar (a dark band at the top) or drop
 * the browser's fullscreen. Fullscreen can only be asked for on a tap, so the first tap after the
 * return brings it back. In the Play Store app this happens only when the page really lost height.
 */
let fsBeforeHide = false;
const viewportShrunk = () => innerHeight < Math.min(screen.width, screen.height) - 4;
function restoreFullscreen(): void {
  if (IN_APP) {
    if (isFullscreen() || !viewportShrunk()) return;
    const el = document.documentElement as FsEl;
    try {
      const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.();
      void p?.catch(() => {});
    } catch {
      /* refused */
    }
  } else if (!isFullscreen()) void immersive();
  setTimeout(() => renderer.resize(), 400);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    fsBeforeHide = IN_APP || isFullscreen();
    return;
  }
  setTimeout(() => renderer.resize(), 300);
  if (fsBeforeHide) addEventListener('pointerdown', restoreFullscreen, { once: true, capture: true });
});

/** Haptic feedback (Android; iOS browsers do not expose vibration). */
let lastBuzz = 0;
function vibrate(p: number | number[], minGap = 0): void {
  if (!settings.vibration || !navigator.vibrate) return;
  const now = performance.now();
  if (now - lastBuzz < minGap) return;
  lastBuzz = now;
  navigator.vibrate(p);
}

function start(): void {
  if (asleep()) return show('sleep');
  audio.unlock();
  void immersive();
  controls.reset();
  const model = bikeById(profile.bike);
  renderer.setPlayerModel(model, outfit());
  audio.setElectric(!!model.electric);
  game.pseudo = settings.pseudo.trim();
  clearPending();
  dailyRun = dailySel && !isSolo(profile.mode) ? dailyOf() : null;
  game.newRun(dailyRun ? dailyOpts(dailyRun) : runOpts());
  renderer.render(game, 0, true);
  show('none');
}

/** JOUER: cruising starts at once, circuit modes open the circuit picker. */
// ---------------------------------------------------------------- statistics (v2.25)

function fmtDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}

/** "Mon parcours": time played, coins, and a clear view of what is left to do. */
function renderStats(): void {
  const card = (v: string, label: string) => `<div class="st-card panel"><b>${v}</b><span>${label}</span></div>`;
  const best = Math.max(0, ...REGION_ORDER.map((r) => profile.best[bestKey('cruising', r)] ?? 0));
  $('stats-cards').innerHTML =
    card(fmtDuration(profile.playTime), 'de jeu') +
    card(`<i class="coin-ico"></i>${profile.totalEarned.toLocaleString('fr-FR')}`, 'pièces récoltées') +
    card(`${(profile.totalDist / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`, 'parcourus') +
    card(best ? `${best.toLocaleString('fr-FR')} m` : '—', 'record en cruising');
  const row = (label: string, done: number, total: number, extra = '') =>
    `<div class="st-row${done >= total ? ' full' : ''}"><span>${label}</span><i><u style="width:${Math.min(100, (done / total) * 100)}%"></u></i><b>${done}/${total}</b>${extra}</div>`;
  let html = '<h3>Ce qu’il reste à accomplir</h3>';
  for (const mode of ['trial', 'enduro', 'course'] as CircuitMode[]) {
    let done = 0;
    let gold = 0;
    const per: string[] = [];
    for (const r of REGION_ORDER) {
      let d = 0;
      for (let n = 1; n <= CIRCUITS; n++) {
        const recs = DIFF_ORDER.map((df) => profile.circuits[circuitKey(mode, r, n, df)]);
        if (recs.some((x) => x?.done)) d++;
        if (recs.some((x) => x?.medal === 3)) gold++;
      }
      done += d;
      per.push(`<em class="${d >= CIRCUITS ? 'ok' : ''}">${REGIONS[r].name} ${d}/${CIRCUITS}</em>`);
    }
    const total = CIRCUITS * REGION_ORDER.length;
    html += row(MODES.find((m) => m.id === mode)!.name, done, total, `<small>${medalIco(3)} ${gold}/${total} en or</small>`) + `<div class="st-worlds">${per.join('')}</div>`;
  }
  html += row('Motos', profile.owned.length, BIKES.length);
  html += row('Tenues', profile.outfits.length, OUTFITS.length);
  const parts = Object.values(profile.upgrades).reduce((a, lv) => a + Object.values(lv).reduce((x, y) => x + y, 0), 0);
  html += row('Pièces montées', parts, BIKES.length * PARTS.length * MAX_LEVEL);
  html += row('Pneus et régulateur', profile.tyres.length + profile.gear.length, 4);
  $('stats-todo').innerHTML = html;
}
$('title-wallet').addEventListener('click', () => {
  renderStats();
  show('stats');
});
$('stats-back').addEventListener('click', () => show('title'));

// ---------------------------------------------------------------- parental timer (v2.25)

/** Time is up: the current run may be finished, then the rider sleeps. */
const asleep = () => settings.timerMin > 0 && settings.timerUsed >= settings.timerMin * 60;
let timerSave = 0;
let timerClock = performance.now();
let timerWarned = false;
function tickTimers(dt: number): void {
  if (game.state === 'playing') {
    profile.playTime += dt;
    if (game.mode !== 'cruising' || true) profile.totalDist += Math.max(0, game.bike.vx) * dt;
  }
  const el = $('kid-timer');
  if (settings.timerMin <= 0) {
    el.classList.add('hidden');
    return;
  }
  // real time (the game step is capped when the frame rate drops)
  const nowT = performance.now();
  const real = Math.min(1, Math.max(0, (nowT - timerClock) / 1000));
  timerClock = nowT;
  if (document.visibilityState === 'visible' && !asleep()) settings.timerUsed += real;
  timerSave += real;
  if (timerSave > 10) {
    timerSave = 0;
    saveSettings(settings);
    saveP();
  }
  const left = Math.max(0, settings.timerMin * 60 - settings.timerUsed);
  el.classList.remove('hidden');
  el.classList.toggle('soon', left < 120);
  el.classList.toggle('done', left <= 0);
  $('kid-timer-v').textContent = left <= 0 ? 'zzz' : String(Math.ceil(left / 60));
  if (left <= 0 && !timerWarned) {
    timerWarned = true;
    saveSettings(settings);
    // not in a run: straight to bed; in a run: it may be finished first
    if (game.state !== 'playing' && game.state !== 'paused' && !mp.active) show('sleep');
  }
  if (left > 0) timerWarned = false;
}
function syncTimerUI(): void {
  for (const b of $('set-timer').querySelectorAll<HTMLButtonElement>('.layout-opt')) {
    b.classList.toggle('selected', Number(b.dataset.min) === settings.timerMin);
    // once a timer runs, only the long press below can change it
    b.disabled = settings.timerMin > 0;
  }
  $('timer-reset').classList.toggle('hidden', settings.timerMin <= 0);
}
for (const b of $('set-timer').querySelectorAll<HTMLButtonElement>('.layout-opt'))
  b.addEventListener('click', () => {
    if (settings.timerMin > 0) return;
    settings.timerMin = Number(b.dataset.min);
    settings.timerUsed = 0;
    saveSettings(settings);
    syncTimerUI();
  });
{
  // parents: keep the button pressed 3 s to switch the timer off (then set a new one)
  const btn = $('timer-reset');
  let t0 = 0;
  let raf = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    t0 = 0;
    $('timer-reset-fill').style.width = '0%';
  };
  const step = () => {
    const k = (performance.now() - t0) / 3000;
    $('timer-reset-fill').style.width = `${Math.min(100, k * 100)}%`;
    if (k >= 1) {
      stop();
      settings.timerMin = 0;
      settings.timerUsed = 0;
      saveSettings(settings);
      syncTimerUI();
      return;
    }
    raf = requestAnimationFrame(step);
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    t0 = performance.now();
    raf = requestAnimationFrame(step);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
}
$('sleep-settings').addEventListener('click', () => openSettings('sleep'));

function play(): void {
  if (asleep()) return show('sleep');
  if (dailySel) return start();
  if (onCross() && !crossOpen()) return refreshTitle();
  if (onCross()) return start();
  if (isCircuitMode(profile.mode)) openCircuits();
  else start();
}

function pause(): void {
  if (game.state !== 'playing') return;
  game.state = 'paused';
  controls.reset();
  // a championship stage cannot be restarted alone
  $('btn-restart').classList.toggle('hidden', mp.inStage);
  // cruising: stop the ride and see what it brought in
  $('btn-stop').classList.toggle('hidden', game.mode !== 'cruising' || mp.inStage);
  show('pause');
}

function resume(): void {
  if (game.state !== 'paused') return;
  audio.unlock();
  game.state = 'playing';
  show('none');
}

function home(): void {
  // multiplayer stage: leaving the run ends it for me (the others go on)
  if (mp.inStage) {
    if (game.state === 'paused' || game.state === 'playing') {
      game.state = 'playing';
      game.quit();
    }
    return;
  }
  // quitting a run from the pause menu keeps its record and its coins
  if (game.state === 'paused' || game.state === 'playing') {
    game.quit();
    finishRun(false);
  }
  game.newRun({ ...runOpts(), mode: 'cruising', difficulty: 'facile', calm: true });
  game.state = 'title';
  audio.setElectric(!!game.model.electric);
  refreshTitle();
  renderer.render(game, 0, true);
  show('title');
  flashSplash();
}

const OVER_TITLES: Record<string, string> = {
  fuel: "PANNE D'ESSENCE !",
  stamina: 'PILOTE ÉPUISÉ !',
  time: 'TEMPS ÉCOULÉ !',
  quit: 'PARTIE ARRÊTÉE',
  stop: 'BELLE BALADE !',
};

/** Bank the run: coins, records, circuit medals. Shows the results when asked. */
function finishRun(display: boolean): void {
  clearPending();
  const r = game.result;
  if (!r) return;
  const mode = game.mode;
  let bestText = '';
  let unlockMsg = '';
  // what was locked before this run, to announce what it opens
  const worldsBefore = WORLDS.filter((w) => worldOpen(w));
  const crossBefore = !r.mx && isCircuitMode(mode) ? crossOpen() : true;
  const stickersBefore = ownedIds(profile.circuits);
  const levelBefore = levelNow().level;
  profile.flips = (profile.flips ?? 0) + game.mxFlips; // v2.86: saltos count for the rider level
  // v2.97: the défi du jour saves nothing on its circuit, it pays once a day when its goal is met
  const daily = dailyRun && mode === dailyRun.mode && game.region === dailyRun.region && r.circuit === dailyRun.circuit ? dailyRun : null;
  if (daily) {
    if (!goalMet(daily, r)) unlockMsg = `📅 ${tf('Défi raté : {}', GOAL_TEXT[daily.goal])}`;
    else {
      const won = claimDaily(profile, daily);
      if (!won) unlockMsg = `📅 ${tr('Défi déjà réussi aujourd’hui, reviens demain !')}`;
      else {
        for (const l of won.lines) {
          r.lines.push(l);
          r.total += l.coins;
        }
        unlockMsg = `📅 ${tr('Défi du jour réussi !')}<br>🔥 ${tf('Série : {}', won.streak)}`;
      }
    }
  } else if (isCircuitMode(mode) && r.circuit) {
    const key = circuitKey(mode, game.region, r.circuit, game.difficulty);
    const old = profile.circuits[key] ?? { medal: 0, done: false };
    if (r.reason === 'finish') {
      const di = diffIndex(game.difficulty);
      if (!old.done && di < 2 && !r.mx && mode !== 'fuite') unlockMsg = `${WEATHER_ICONS[di + 1]} ${DIFFICULTIES[di + 1].name} débloqué sur ce circuit : météo ${WEATHER_NAMES[di + 1].toLowerCase()} !`;
      const nr: CircuitRecord = { ...old, done: true };
      if (r.mx === 'tricks') {
        r.time = undefined;
        if ((r.tricks ?? 0) > (profile.best.mxtricks ?? 0)) {
          r.newRecord = (profile.best.mxtricks ?? 0) > 0;
          profile.best.mxtricks = r.tricks ?? 0;
        }
      }
      if (r.time !== undefined && (old.time === undefined || r.time < old.time)) {
        r.newRecord = old.time !== undefined;
        nr.time = r.time;
      }
      if (r.place !== undefined && (old.place === undefined || r.place < old.place)) nr.place = r.place;
      const medal = r.medal ?? 0;
      if (medal > old.medal) {
        const bonus = MEDAL_BONUS[medal] - MEDAL_BONUS[old.medal];
        r.lines.push({ label: `Médaille ${MEDAL_NAMES[medal]} (nouvelle)`, coins: bonus });
        r.total += bonus;
        nr.medal = medal;
      }
      profile.circuits[key] = nr;
      // the next circuit becomes the selection
      if (r.circuit < CIRCUITS && !r.mx) profile.circuitSel[`${mode}:${game.region}`] = r.circuit + 1;
    }
    const cur = profile.circuits[key];
    bestText = r.mx === 'tricks' ? `Record : ${profile.best.mxtricks ?? 0} saltos` : cur?.time !== undefined ? `Record : ${fmtTime(cur.time)}` : cur?.place ? `Meilleure place : ${cur.place}${cur.place === 1 ? 're' : 'e'}` : '';
  } else {
    const key = bestKey(mode, game.region);
    const di = diffIndex(game.difficulty);
    if (false as boolean) {
      profile.cruiseUnlock[game.region] = di + 1;
      unlockMsg = `${WEATHER_ICONS[di + 1]} ${DIFFICULTIES[di + 1].name} débloqué : météo ${WEATHER_NAMES[di + 1].toLowerCase()} !`;
    }
    if (r.score > (profile.best[key] ?? 0)) {
      r.newRecord = (profile.best[key] ?? 0) > 0;
      profile.best[key] = r.score;
    }
    bestText = 'Record : ' + (profile.best[key] ?? 0).toLocaleString('fr-FR') + ' m';
  }
  // v2.77 Envol: the personal top 5 (date, bike, length) and where this jump lands in it
  let envolYou = -1;
  let envolOut: number | undefined;
  if (mode === 'envol' && r.reason === 'finish' && r.score > 0) {
    const me = { d: r.score, date: new Date().toISOString(), bike: profile.bike };
    const top = [...(profile.envolTop ?? []), me].sort((a, b) => b.d - a.d);
    const idx = top.indexOf(me);
    profile.envolTop = top.slice(0, 5);
    if (idx < 5) envolYou = idx;
    else envolOut = r.score;
  }
  profile.coins += r.total;
  profile.totalEarned += r.total;
  if (!devMode) {
    const news = WORLDS.filter((w) => worldOpen(w) && !worldsBefore.includes(w));
    if (news.length) unlockMsg += (unlockMsg ? '<br>' : '') + `🌍 Nouveau monde débloqué : ${news.map((w) => REGIONS[w].name).join(', ')} !`;
    if (!crossBefore && crossOpen()) unlockMsg += (unlockMsg ? '<br>' : '') + `🏁 Circuit 3D débloqué !`;
  }
  const lvl = levelNow();
  if (lvl.level > levelBefore) unlockMsg += (unlockMsg ? '<br>' : '') + `⭐ Niveau ${lvl.level} atteint : ${lvl.title} !`;
  saveP();
  // v2.82: a sticker just won → the gift to tap open, over whatever screen comes next
  const won = CARDS.filter((c) => !stickersBefore.has(c.id) && cardOwned(c, profile.circuits));
  if (won.length) setTimeout(() => revealStickers(won, cardWhere, audio), display ? 900 : 300);
  revealCollectors(display ? 1000 : 400); // v2.86: a level reached → its holographic collector
  if (!display) return;
  let title = OVER_TITLES[mode === 'cruising' && r.reason === 'quit' ? 'stop' : r.reason] ?? 'FIN';
  if (r.reason === 'finish') {
    if (mode === 'course') title = r.place === 1 ? 'VICTOIRE !' : r.place! <= 3 ? 'PODIUM !' : `${r.place}e PLACE`;
    else title = r.medal === 3 ? "MÉDAILLE D'OR !" : r.medal === 2 ? "MÉDAILLE D'ARGENT !" : 'ARRIVÉE !';
  }
  if (mode === 'envol') title = r.reason === 'finish' ? 'SAUT RÉUSSI !' : 'SAUT ANNULÉ';
  if (mode === 'fuite') title = r.reason === 'finish' ? (r.medal === 3 ? "ÉVADÉ · MÉDAILLE D'OR !" : r.medal === 2 ? "ÉVADÉ · MÉDAILLE D'ARGENT !" : 'ÉVADÉ !') : 'ÉCRASÉ PAR L’ÉBOULEMENT';
  $('over-title').textContent = title;
  $('over-score-label').textContent = mode === 'envol' ? 'Saut' : r.mx ? `Circuit 3D ·${MX_EVENTS.find((e) => e.id === r.mx)!.name}` : mode === 'course' ? 'Classement' : isCircuitMode(mode) ? (r.circuit ? `Circuit ${r.circuit} · Temps` : 'Temps') : 'Distance';
  $('over-score').textContent = r.scoreLabel;
  $('over-best').textContent = bestText;
  $('over-record').classList.toggle('hidden', !r.newRecord);
  const om = $('over-medal');
  om.classList.toggle('hidden', !r.medal && !unlockMsg);
  om.innerHTML = (r.medal ? `<span>${medalIco(r.medal)} Médaille ${MEDAL_NAMES[r.medal]}</span>` : '') + (unlockMsg ? `<span class="unlock">${unlockMsg}</span>` : '');
  const oe = $('over-envol');
  oe.classList.toggle('hidden', mode !== 'envol');
  if (mode === 'envol') $('over-envol-top').innerHTML = envolRows(envolYou, envolOut);
  const st = $('over-standings');
  st.classList.toggle('hidden', !r.standings);
  st.innerHTML = (r.standings ?? []).map((s) => `<li class="${s.you ? 'you' : ''}">${s.name}${s.you ? '' : `<small>Niv.${s.level}</small>`}</li>`).join('');
  $('over-lines').innerHTML = r.lines.map((l) => `<li><span>${l.label}</span><b>+${l.coins}</b></li>`).join('') || '<li><span>Rien cette fois</span><b>0</b></li>';
  $('over-total').textContent = `+${r.total}`;
  $('over-wallet').textContent = profile.coins.toLocaleString('fr-FR');
  const canNext = !daily && !r.mx && isCircuitMode(mode) && r.reason === 'finish' && !!r.circuit && r.circuit < CIRCUITS;
  // same level again, under another weather (the ones already open)
  const ow = $('over-weather');
  const others = !daily && !r.mx && mode !== 'fuite' && isCircuitMode(mode) && r.reason === 'finish' && r.circuit ? DIFF_ORDER.filter((d) => d !== game.difficulty && diffUnlocked(mode, r.circuit!, d)) : [];
  ow.classList.toggle('hidden', !others.length);
  ow.innerHTML = others.map((d) => `<button class="btn-secondary wx-retry" data-d="${d}">${WEATHER_ICONS[diffIndex(d)]} REJOUER · ${WEATHER_NAMES[diffIndex(d)].toUpperCase()}</button>`).join('');
  $('btn-next').classList.toggle('hidden', !canNext);
  show('over');
}

function openGarage(from: ScreenName): void {
  garageReturn = from;
  audio.unlock();
  show('garage');
}
garage.onChange = () => {
  updateBest();
  mp.multi?.updateProfile(settings.pseudo.trim() || 'Pilote', MULTI_BIKE.id, profile.outfit);
  if (game.state === 'title') {
    renderer.setPlayerModel(bikeById(profile.bike), outfit());
    game.newRun({ ...runOpts(), mode: 'cruising', difficulty: 'facile', calm: true });
    game.state = 'title';
    audio.setElectric(!!game.model.electric);
  }
};

$('btn-play').addEventListener('click', play);
/** Cruising: a big button on the home screen, it starts the ride at once. */
$('btn-cruising').addEventListener('click', () => {
  profile.mode = 'cruising';
  saveP();
  start();
});
/** Envol (v2.68): the record jump, one tap from the home screen as well. */
// v2.77: the personal top 5 is shown first, then PARTIR
/** Rows of the top-5 table; `you` = index of this run's jump (or -1), `out` = this jump when outside the top 5. */
function envolRows(you = -1, out?: number): string {
  const top = profile.envolTop ?? [];
  const fmtD = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' });
  const rows: string[] = [];
  for (let i = 0; i < 5; i++) {
    const j = top[i];
    rows.push(j ? `<tr class="${i === you ? 'you' : ''}"><td class="rk">${i + 1}</td><td class="len">${j.d} m</td><td>${bikeById(j.bike).name}</td><td class="date">${fmtD(j.date)}</td></tr>` : `<tr class="empty"><td class="rk">${i + 1}</td><td class="len">—</td><td></td><td></td></tr>`);
  }
  if (out !== undefined) rows.push(`<tr class="out"><td class="rk">·</td><td class="len">${out} m</td><td colspan="2">ce saut (hors du top 5)</td></tr>`);
  return rows.join('');
}
function openEnvol(): void {
  profile.mode = 'envol';
  profile.crossSel = false;
  saveP();
  $('envol-top').innerHTML = envolRows();
  show('envol');
}
$('btn-envol').addEventListener('click', openEnvol);
$('btn-envol-go').addEventListener('click', () => {
  profile.mode = 'envol';
  start();
});
$('btn-envol-back').addEventListener('click', () => {
  refreshTitle();
  show('title');
});
// ---------------------------------------------------------------- album (v2.70, livre v2.83)
const cardWhere = (c: Card): string => {
  const r = c.req;
  if (!c.vol) return `Niveau ${r.n} du pilote`; // v2.86 collector
  if (r.mode === 'fuite') return `Fuite · niveau ${r.n}`;
  return `${MODES.find((x) => x.id === r.mode)!.name} · ${REGIONS[r.region].name} · niv. ${r.n}`;
};
const stickerOwned = (c: Card): boolean => cardOwned(c, profile.circuits);
const albumBook = new AlbumBook($('album-book'), $('album-dots'), {
  owned: stickerOwned,
  where: (c) => (c.req.mode === 'fuite' ? tf('niv. {}', c.req.n) : `${tr(MODES.find((x) => x.id === c.req.mode)!.name)} ${c.req.n}`),
  label: (c) => (c.req.mode === 'fuite' ? tr('Fuite · La Montagne') : `${tr(REGIONS[c.req.region].name)} · ${tr(MODES.find((x) => x.id === c.req.mode)!.name)}`),
  tap: (c, owned) => (owned ? openSticker(c, cardWhere(c)) : goToSticker(c)),
  colOwned: (c) => collectorOwned(c, levelNow().level),
  colTap: (c, owned) => openCollector(c, owned, `Niveau ${c.level} du pilote`),
  colInfo: () => {
    const L = levelNow();
    return L.span ? `Niveau <b>${L.level}</b> · ${L.title} — encore <b>${(L.span - L.into).toLocaleString('fr-FR')} XP</b> pour le niveau ${L.level + 1}<br><small>XP : pièces gagnées, médailles et saltos</small>` : `Niveau <b>${L.level}</b> · ${L.title} — collection complète !`;
  },
});
$('title-level').addEventListener('click', () => {
  openAlbum();
  albumBook.goToCollectors();
});
function openAlbum(): void {
  const lv = levelNow().level;
  $('album-count').textContent = `${CARDS.filter(stickerOwned).length}/${CARDS.length} autocollants · ${COLLECTORS.filter((c) => collectorOwned(c, lv)).length}/${COLLECTORS.length} collectors`;
  albumBook.render();
  show('album');
}
$('btn-album').addEventListener('click', openAlbum);
$('btn-album-back').addEventListener('click', () => {
  refreshTitle();
  show('title');
});
$('album-prev').addEventListener('click', () => albumBook.prev());
$('album-next').addEventListener('click', () => albumBook.next());
/** A missing sticker leads straight to the level that gives it. */
function goToSticker(c: Card): void {
  const r = c.req;
  profile.crossSel = false;
  if (r.mode !== 'fuite') {
    if (!worldOpen(r.region)) {
      toast(`🔒 ${REGIONS[r.region].name} : termine ${WORLD_UNLOCK} niveaux dans le monde précédent.`);
      return;
    }
    settings.region = r.region;
    saveSettings(settings);
  }
  profile.mode = r.mode;
  let n = r.n;
  for (let k = 1; k < r.n; k++)
    if (!doneAny(r.mode, k)) {
      n = k; // the level is not open yet: go to the first one left to finish
      break;
    }
  profile.circuitSel[`${r.mode}:${regionOf(r.mode)}`] = n;
  saveP();
  openCircuits();
}

/** v2.81: Multijoueur in the left column, under Cruising, Envol and Fuite. */
$('btn-multi').addEventListener('click', () => {
  closePickers();
  mp.open();
});
/** Fuite (v2.70): the rock chase, under Envol on the home screen. */
$('btn-fuite').addEventListener('click', () => {
  profile.mode = 'fuite';
  profile.crossSel = false;
  saveP();
  openCircuits(); // its 30 levels, like the circuit modes
});
$('btn-fs-title').addEventListener('click', () => void toggleFullscreen());
$('btn-fs-settings').addEventListener('click', () => void toggleFullscreen());
$('btn-fs-pause').addEventListener('click', () => void toggleFullscreen());
syncFullscreen();
$('btn-circ-go').addEventListener('click', start);
$('btn-circuits-back').addEventListener('click', () => {
  refreshTitle();
  show('title');
});
$('btn-again').addEventListener('click', () => {
  // replay the same circuit (finishing moved the selection to the next one)
  if (game.circuit && !dailyRun) profile.circuitSel[`${game.mode}:${game.region}`] = game.circuit;
  start();
});
$('over-weather').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-d]');
  if (!b) return;
  profile.difficulty = b.dataset.d as Difficulty;
  if (game.circuit) profile.circuitSel[`${game.mode}:${game.region}`] = game.circuit;
  saveP();
  start();
});
$('btn-next').addEventListener('click', () => {
  profile.circuitSel[`${game.mode}:${game.region}`] = Math.min(CIRCUITS, game.circuit + 1);
  start();
});
$('btn-restart').addEventListener('click', () => {
  if (game.circuit && !dailyRun) profile.circuitSel[`${game.mode}:${game.region}`] = game.circuit;
  start();
});
$('btn-resume').addEventListener('click', resume);
$('btn-stop').addEventListener('click', () => {
  // ends the ride: the usual results screen with distance, bonus and coins
  if (game.state !== 'paused') return;
  game.state = 'playing';
  game.quit();
});
$('btn-home').addEventListener('click', home);
$('btn-home2').addEventListener('click', home);
$('btn-pause').addEventListener('click', pause);
$('btn-garage').addEventListener('click', () => openGarage('title'));
$('btn-garage2').addEventListener('click', () => {
  home();
  openGarage('title');
});
$('btn-garage-back').addEventListener('click', () => {
  refreshTitle();
  show(garageReturn);
});
controls.onPause = () => (game.state === 'paused' ? resume() : pause());
controls.onCruise = () => game.toggleCruise();
$('ctl-cruise').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  game.toggleCruise();
});
let cruiseShown = '';
/** Cruise control button: only in cruising when bought; shows the speed it holds. */
function syncCruise(): void {
  const b = $('ctl-cruise');
  const k = game.hasCruise ? (game.cruiseTarget > 0 ? 'on' + Math.round(game.cruiseTarget * KMH) : 'off') : 'none';
  if (k === cruiseShown) return;
  cruiseShown = k;
  b.classList.toggle('hidden', k === 'none');
  b.classList.toggle('on', game.cruiseTarget > 0);
  $('ctl-cruise-v').textContent = game.cruiseTarget > 0 ? `${Math.round(game.cruiseTarget * KMH)}` : 'CRUISE';
}
document.addEventListener('visibilitychange', () => {
  audio.background(document.hidden); // v2.90: no sound while the game is minimised
  if (document.hidden) {
    writePending();
    pause();
  }
});
window.addEventListener('pagehide', writePending);
window.addEventListener('resize', () => renderer.resize());
window.addEventListener('orientationchange', () => setTimeout(() => renderer.resize(), 200));
// Landscape only: turning the phone to portrait pauses the run (the rotate screen covers it).
matchMedia('(orientation: portrait)').addEventListener('change', (e) => {
  if (e.matches && matchMedia('(pointer: coarse)').matches) pause();
});
// Block the iOS context menu / double-tap zoom on long presses.
document.addEventListener('contextmenu', (e) => e.preventDefault());
// Music starts as soon as the game opens; browsers that block autoplay start it on the first
// touch or key press anywhere.
audio.unlock();
for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, () => audio.unlock(), { passive: true });
for (const id of ['version', 'splash-version', 'set-version']) $(id).textContent = 'v' + __APP_VERSION__;

buildModes();
buildRegions();
bindSettings();
refreshTitle();
applyLayout(settings.layout);
const loadingEl = $('loading');
// The launch screen waits behind the loading screen (index.html) until the images and the poster are in.
const assetsReady = loadAssets((done, total) => bootProgress(0.3 + 0.55 * (done / total), 'Chargement des textures'))
  .then((a) => {
    renderer.setAssets(a);
    loadingEl.classList.add('hidden');
  })
  .catch((e) => {
    console.error(e);
    loadingEl.textContent = 'Erreur de chargement';
    bootFail('Connexion trop faible ou coupée');
    throw e;
  });
const posterReady = preloadImage('/res/splash.webp').then(() => bootProgress(0.92, 'Dernières retouches'));
show('title');
renderer.render(game, 0, true);

// ---------------------------------------------------------------- multiplayer

const mp = new MultiUI({
  game,
  show: (s) => show(s),
  pseudo: () => settings.pseudo.trim() || 'Pilote ' + (1 + Math.floor(Math.random() * 99)),
  bike: () => MULTI_BIKE.id,
  outfit: () => profile.outfit,
  startStage: (stage, elapsed) => {
    audio.unlock();
    controls.reset();
    // everybody rides the same multiplayer bike (no upgrades, no tyres), in his own outfit
    const model = MULTI_BIKE;
    renderer.setPlayerModel(model, outfit());
    audio.setElectric(false);
    game.pseudo = settings.pseudo.trim();
    const mxI = MX_CIRCUITS.findIndex((c) => c.id === stage.region);
    if (stage.cross && mxI >= 0) game.newRun({ region: 'cross', mode: 'course', mx: 'race', mxCircuit: mxI, model, spec: model.spec, tyres: [], difficulty: stage.difficulty, circuit: mxI + 1, multi: true });
    else game.newRun({ region: stage.region, mode: stage.mode, model, spec: model.spec, tyres: [], difficulty: stage.difficulty, circuit: stage.circuit, multi: true });
    if (elapsed > 0) game.countdown = Math.max(0, game.countdown - elapsed / 1000);
    renderer.render(game, 0, true);
    show('none');
  },
  backToTitle: () => {
    game.newRun({ ...runOpts(), mode: 'cruising', difficulty: 'facile', calm: true });
    game.state = 'title';
    refreshTitle();
    renderer.render(game, 0, true);
    show('title');
  },
  // every world's motocross circuit is open (no lock yet): the host can offer it
  crossOpen: () => true,
  bank: () => finishRun(false),
});

// ---------------------------------------------------------------- launch screen

/**
 * Launch screen: the poster fades in from black with a slow zoom, the rider rumbles, dust
 * flies off the rear wheel and a light sweeps the logo; JOUER / options. Returning to the menu
 * from a run shows it again for 1.5 s, without buttons, with a fade from and to black.
 */
const splash = $('splash');
const splashBlack = $('splash-black');
const fxCanvas = $('splash-fx') as HTMLCanvasElement;
let fxRunning = false;
let splashTimer = 0;

function black(on: boolean, ms: number): void {
  splashBlack.style.transition = `opacity ${ms}ms ease`;
  splashBlack.classList.toggle('out', !on);
}

function runDust(): void {
  if (fxRunning) return;
  fxRunning = true;
  const g = fxCanvas.getContext('2d')!;
  const parts: { x: number; y: number; vx: number; vy: number; r: number; life: number }[] = [];
  let last = performance.now();
  const tick = (now: number) => {
    if (splash.classList.contains('hidden')) {
      fxRunning = false;
      return;
    }
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    const W = (fxCanvas.width = fxCanvas.clientWidth);
    const H = (fxCanvas.height = fxCanvas.clientHeight);
    // rear wheel of the painted bike
    for (let k = 0; k < 3; k++)
      parts.push({ x: 0.11 * W, y: 0.86 * H, vx: -(0.05 + Math.random() * 0.12) * W, vy: -(0.02 + Math.random() * 0.08) * H, r: 0.006 * W, life: 1 });
    g.clearRect(0, 0, W, H);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt * 0.8;
      if (p.life <= 0) {
        parts.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.01 * H * dt;
      p.r += 0.012 * W * dt;
      g.fillStyle = `rgba(214,170,120,${0.32 * p.life})`;
      g.beginPath();
      g.arc(p.x, p.y, Math.max(0.5, p.r), 0, Math.PI * 2);
      g.fill();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function startSplash(): void {
  splash.classList.remove('hidden', 'flash');
  black(true, 0);
  requestAnimationFrame(() => requestAnimationFrame(() => black(false, 900)));
  runDust();
}

/** Fade to black, hide the poster, fade the menu in. */
function leaveSplash(then?: () => void): void {
  clearTimeout(splashTimer);
  black(true, 380);
  splashTimer = window.setTimeout(() => {
    splash.classList.add('gone');
    then?.();
    black(false, 380);
    splashTimer = window.setTimeout(() => splash.classList.add('hidden'), 400);
  }, 400);
}

/** Back from a run: the poster for 1.5 s, no buttons, black in and out. */
function flashSplash(): void {
  clearTimeout(splashTimer);
  splash.classList.remove('hidden', 'gone');
  splash.classList.add('flash');
  // restart the zoom so it moves while shown
  const art = splash.querySelector('.splash-art') as HTMLElement;
  art.style.animation = 'none';
  void art.offsetWidth;
  art.style.animation = '';
  black(true, 0);
  runDust();
  requestAnimationFrame(() => requestAnimationFrame(() => black(false, 300)));
  splashTimer = window.setTimeout(() => leaveSplash(), 1200);
}

// fullscreen as soon as possible: browsers only allow it on a touch, so the first touch on the
// launch screen (anywhere) switches it on
splash.addEventListener('pointerdown', () => void immersive(), { once: true });
// v2.25: a tap anywhere on the poster is the JOUER button
splash.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('#splash-settings')) return;
  audio.unlock();
  void immersive();
  leaveSplash();
});
$('splash-settings').addEventListener('click', () => {
  audio.unlock();
  leaveSplash(() => openSettings('title'));
});
// the poster starts (fade from black) as the loading screen leaves
Promise.all([assetsReady, posterReady])
  .then(() => bootDone())
  .then(() => startSplash())
  .catch(() => {});

// ---------------------------------------------------------------- loop
let last = performance.now();
let prevNow = last;
// v2.102: frames capped at 60 per second, or 30 on a weaker device ('auto'), or as the player chose
const FPS_WEAK_KEY = 'mx.fps.weak';
let fpsWeak = (() => {
  try {
    const st = localStorage.getItem(FPS_WEAK_KEY);
    if (st !== null) return st === '1';
  } catch {
    /* ignore */
  }
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  return (navigator.hardwareConcurrency || 8) <= 4 && mem <= 3;
})();
let lastDraw = 0;
let slowRide = 0;
let rideTime = 0;
function fpsCap(): number {
  if (settings.fps === '60') return 60;
  if (settings.fps === '30') return 30;
  return fpsWeak ? 30 : 60;
}
function showFps(): void {
  for (const o of $('set-fps').querySelectorAll('.layout-opt')) o.classList.toggle('selected', (o as HTMLElement).dataset.fps === settings.fps);
}
/** Auto: a device that cannot hold 60 even at the lowest resolution rides at a steady 30 from then on. */
function watchFps(frameDt: number): void {
  if (settings.fps !== 'auto' || fpsWeak) return;
  rideTime += frameDt;
  if (frameDt > 1 / 42) slowRide += frameDt;
  if (rideTime < 12) return;
  if (slowRide / rideTime > 0.5) {
    fpsWeak = true;
    try {
      localStorage.setItem(FPS_WEAK_KEY, '1');
    } catch {
      /* ignore */
    }
  }
  rideTime = slowRide = 0;
}

function frame(now: number): void {
  const cap = fpsCap();
  if (now - lastDraw < 1000 / cap - 2) {
    requestAnimationFrame(frame);
    return;
  }
  lastDraw = now;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  controls.update(dt);
  game.input.throttle = controls.throttle;
  game.input.brake = controls.brake;
  game.input.balance = controls.balance;
  game.steer = controls.steer;
  controls.setStickMode(game.mxT >= 0.5 && game.state !== 'title');
  game.update(dt);
  tickTimers(dt);
  // v2.85: the cruising ride written down every 4 s
  if (game.mode === 'cruising' && game.state === 'playing' && (pendingT += dt) > 4) {
    pendingT = 0;
    writePending();
  }
  const ev = game.consumeEvents();
  syncCruise();
  if (ev.cruise !== undefined) vibrate(ev.cruise ? [20, 30, 40] : 30);
  const inGame = game.state === 'playing' || game.state === 'over';
  if (ev.pickup) {
    audio.pickup(ev.pickup);
    vibrate(18);
  }
  if (ev.coin) {
    audio.coin();
    vibrate(8, 60);
  }
  if (ev.stunt) vibrate([12, 30, 12]);
  if (ev.landing) {
    audio.landing(ev.landing);
    // landing thump proportional to the impact (only while really playing)
    if (inGame && ev.landing > 2.5) vibrate(Math.round(Math.min(70, 8 + ev.landing * 5)));
  }
  if (ev.bottom && inGame) vibrate(25, 150);
  if (ev.bump && game.state === 'playing') {
    audio.landing(Math.min(4, ev.bump * 1.6));
    vibrate(Math.round(Math.min(45, 12 + ev.bump * 12)), 90);
  }
  if (ev.weak) vibrate([40, 60, 40]);
  if (ev.crash) {
    audio.crash();
    vibrate([90, 40, 140]);
  }
  if (ev.fault) vibrate([30, 30, 30]);
  if (ev.section === 'clean') {
    audio.checkpoint();
    vibrate([15, 25, 15, 25, 40]);
  }
  if (ev.countdown !== undefined) {
    audio.countdown(ev.countdown);
    vibrate(ev.countdown > 0 ? 25 : 80);
  }
  if (ev.finish) {
    audio.checkpoint();
    vibrate(ev.finish <= 3 ? [40, 40, 40, 40, 120] : 60);
  }
  if (ev.checkpoint) {
    audio.checkpoint();
    vibrate([20, 30, 20]);
  }
  if (ev.over) {
    audio.over();
    if (mp.inStage) mp.localOver();
    else finishRun(true);
  }
  mp.frame(dt);
  if (game.state === 'playing') {
    const sky = game.world.weatherAt(game.bike.x);
    audio.rain(sky.rain + sky.snow * 0.12);
  } else audio.rain(0);
  // engine: heard only while riding (silent on the home screen and every menu)
  const running = game.state === 'playing' && (!game.usesEnergy || game.fuel > 0);
  audio.engine(game.bike.rpm, running ? game.input.throttle : 0, game.state === 'playing' ? game.bike.speed : 0, running);
  if (game.state !== 'paused') renderer.render(game, dt);
  if (game.state === 'playing') {
    renderer.adapt((now - prevNow) / 1000, cap);
    watchFps((now - prevNow) / 1000);
  }
  prevNow = now;
  if (game.state === 'playing') hud.update(game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// v2.85: a cruising ride the phone cut short is banked now
bankPending();
refreshLevel();
revealCollectors(2200); // v2.86: the collectors of the levels already reached (first launch: a few gifts)

// ---------------------------------------------------------------- PWA
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// Debug handle (dev server only) for automated visual checks.
if (import.meta.env.DEV) (window as unknown as { __mx: unknown }).__mx = { game, renderer, audio, profile, mp };
