import { KMH } from './units';
import { aiInput, createOpponents, Opponent } from './ai';
import { GhostPlayer, GhostRecorder, loadGhost, offerGhost } from './ghost';
import type { PlayerState } from './net/multi';
import { bikeById, BikeModel, BIKES } from './bikes';
import { clamp, GRAVITY_SCALE, Rng, wrapAngle } from './core/math';
import { ENVOL_TRACK } from './world/generator';
import { CircuitMode, fuitePlan, FUITE_VIEW, FUITE_WAYPOINT, RockPlan, circuitGrade, circuitLength, circuitRaceLevel, circuitSeed, isCircuitMode, Medal, medalForPlace, medalForTime, trialZones } from './circuits';
import { Difficulty, ModeId, raceLength } from './modes';
import { rockCapacity } from './climb';
import { diffIndex, tyreBonus, Weather, weatherFor } from './weather';
import { Bike, BikeInput } from './physics/bike';
import { glisseStep, type GlisseState } from './physics/glisse';
import type { BikeSpec } from './bikes';
import { Particles, smokeRate } from './render/particles';
import type { RegionId } from './world/regions';
import { Biome, Surface, SURFACES } from './world/types';
import { World } from './world/world';
import { MX_CRUISE_LOOP, MX_ENTRY, MX_HALF_WIDTH, MX_LEN, MX_RUNOFF, mxCircuit, mxPose, setMxCircuit, type MxPose } from './mx/track';

/**
 * v2.53 — handling of the 3D circuit. "Ancienne" keeps the v2.50 model in Game.mxLateralLegacy.
 * "Nouveau gameplay" is the tyre and roll model in physics/glisse.ts. Nothing else reads it.
 */
export let USE_NEW_MX_PHYSICS = true; // "nouveau gameplay" is the default
export function setMxPhysics(on: boolean): void {
  USE_NEW_MX_PHYSICS = on;
}
export const MX_WHEELBASE = 1.48;

/** v2.26 motocross events: one lap against the clock, flips on half a lap, 2-lap race. */
export type MxKind = 'time' | 'tricks' | 'race';
/** Time attack medals (s): gold, silver, bronze. */
export const MX_TIMES = [80, 92, 110];
/** Trick contest medals (flips): gold, silver, bronze. */
export const MX_TRICKS = [6, 4, 2];

export type GameState = 'title' | 'playing' | 'paused' | 'over';
export type OverReason = 'fuel' | 'stamina' | 'time' | 'lives' | 'finish' | 'quit';

/** Rider thrown off during a crash (simple ballistic ragdoll for the visuals). */
export interface Ragdoll {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  omega: number;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface GameEvents {
  /** Cruise control switched on (true) or off (false). */
  cruise?: boolean;
  pickup?: 'fuel' | 'water';
  coin?: number;
  landing?: number;
  bottom?: boolean;
  crash?: boolean;
  over?: boolean;
  checkpoint?: boolean;
  fault?: number;
  section?: 'start' | 'clean' | 'faults';
  countdown?: number;
  finish?: number;
  stunt?: boolean;
  weak?: boolean;
  /** Suspension hit speed on an obstacle (m/s). */
  bump?: number;
}

/** End-of-run summary (coins earned and why). */
export interface RunResult {
  reason: OverReason;
  lines: { label: string; coins: number }[];
  total: number;
  /** Mode score (distance, sections, place...). */
  score: number;
  scoreLabel: string;
  newRecord: boolean;
  /** Course: final standings. */
  standings?: { name: string; level: number; you: boolean }[];
  place?: number;
  /** Circuits: chrono (penalties included) and medal. */
  time?: number;
  medal?: Medal;
  circuit?: number;
  /** v2.26 motocross event and trick score. */
  mx?: MxKind;
  tricks?: number;
  /** v2.97: falls during the run (défi du jour). */
  falls?: number;
}

export interface RunOptions {
  region: RegionId;
  mode: ModeId;
  model: BikeModel;
  difficulty: Difficulty;
  /** Circuit number (1..25) for trial / enduro / course. */
  circuit: number;
  /** Player bike specs with the garage upgrades (defaults to the stock model). */
  spec?: BikeSpec;
  /** Tyre sets owned (one per weather, mounted automatically). */
  tyres?: string[];
  /** Multiplayer stage: no AI riders, start countdown in every race mode. */
  multi?: boolean;
  /** Home screen demo ride: calm, dry weather. */
  calm?: boolean;
  /** Cruise control bought in the garage (cruising only). */
  cruiseControl?: boolean;
  /** v2.26: event on the motocross track (region 'cross'). */
  mx?: MxKind | null;
  /** Which motocross circuit (0..4). */
  mxCircuit?: number;
}

const PHYSICS_DT = 1 / 300;
export const CHECKPOINT_EVERY = 500;
const PRIZES = [80, 55, 40, 30, 22, 16, 12, 8];
/** Trial: seconds added for each fall. */
export const TRIAL_PENALTY = 25;
/** Cruising: the distance bonus multiplier grows by this much each km (a fall costs one step). */
export const CRUISE_STEP = 0.3; // per 500 m (= +0.6 per km); v2.67: was 0.25
export const CRUISE_MAX = 12; // v2.67: was 8
/** v2.67: lump-sum bonuses (distance in m, coins) paid once per ride when a long distance is reached without quitting. */
export const CRUISE_MILESTONES: [number, number][] = [[1000, 150], [2000, 400], [5000, 1500], [10000, 5000], [15000, 9000], [20000, 15000]];
/** A fall now costs this many bonus steps (was 1). */
const CRUISE_FALL_STEPS = 2;
/** Cruising pays more (v2.14): coins and stunts, and distance. */
// v2.21: doubled again — cruising is where the money is made
const CRUISE_PAY = 3.6; // v2.25: +20 %
const CRUISE_DIST_PAY = 4.32;

/**
 * Game rules for every mode: energies, pickups and coins, crashes and respawns, trial sections,
 * enduro clock, race opponents and standings, payout. Rendering and UI read this state;
 * nothing here touches the DOM.
 */
export class Game {
  state: GameState = 'title';
  region: RegionId = 'alpes';
  mode: ModeId = 'cruising';
  model: BikeModel = BIKES[0];
  difficulty: Difficulty = 'normal';
  raceLevel = 1;
  circuit = 0;
  weather: Weather = 0;
  spec: BikeSpec = BIKES[0].spec;
  tyres: string[] = [];
  /** Player name (settings). */
  pseudo = '';
  /** Multiplayer stage in progress. */
  multi = false;
  /** Grip bonus of the tyres mounted for this weather (1 = none). */
  tyreK = 1;
  /** Circuit chrono (s), started at GO, stopped at the finish. */
  clock = 0;
  /** Trial: seconds of fall penalties. */
  penalty = 0;
  falls = 0;
  // cruising "long ride" bonus
  cruiseLevel = 0;
  cruiseCoins = 0;
  /** Lump-sum milestone bonuses earned this ride (coins, paid as is). */
  cruiseBonusCoins = 0;
  private cruiseMilestone = 0;
  // ---- Envol (v2.68): run-up, kicker, record jump
  envolState: 'run' | 'flight' | 'landed' | 'done' | 'fail' = 'run';
  /** Metres from the kicker's lip to the first wheel on the ground (live during the flight). */
  envolDist = 0;
  /** Speed (km/h) at the lip. */
  envolSpeed = 0;
  private envolT = 0;
  private envolFx = 0;
  private envolHumpN = 0;
  /** Bumped by every new run, so a delayed end never ends the next run (v2.73). */
  private runId = 0;
  /** Fuite (v2.70): the scripted rock chasing the rider (x of its centre, radius, current speed). */
  rockX = -1e9;
  rockV = 0;
  /** The stones of the slide (see RockPlan.rocks). */
  rocks: { off: number; r: number; ph: number }[] = [];
  /** 0 = none, 1 = a surge has been announced, 2 = surge under way. */
  rockSurge = 0;
  rockCaught = false;
  /** Fuite: 1 → 0 while a new slide falls into place (drawn coming down from above). */
  rockDrop = 0;
  private rockWave = 0;
  private rockT = 0;
  private rockPlan: RockPlan | null = null;
  private rockWarned = new Set<number>();
  private cruiseLastDist = 0;
  world!: World;
  bike = new Bike();
  particles = new Particles();
  input: BikeInput = { throttle: 0, brake: 0, balance: 0 };
  fuel = 100;
  stamina = 100;
  time = 0;
  startX = 5;
  overReason: OverReason = 'fuel';
  ragdoll: Ragdoll | null = null;
  crashTimer = 0;
  popups: Popup[] = [];
  /** Camera shake intensity, decays over time. */
  shake = 0;
  lastCheckpoint = 0;
  // economy
  coinsRun = 0;
  stuntCoins = 0;
  // trial
  section = 0;
  zones = 0;
  inSection = false;
  sectionsCleared = 0;
  private sectionStartX = 0;
  private zoneRetries = 0;
  private weakWarned = false;
  // enduro
  checkpoints = 0;
  // course
  opponents: Opponent[] = [];
  raceLen = 0;
  finishX = 0;
  countdown = 0;
  finished = false;
  place = 0;
  private finishOrder: string[] = [];
  private finishDelay = 0;

  result: RunResult | null = null;
  private acc = 0;
  private stuckTimer = 0;
  private brakeHold = 0;
  private bumpCool = 0;
  private progressX = 0;
  private progressTimer = 0;
  private outTimer = 0;
  private dustAcc = 0;
  private lastAir = 0;
  /** v2.17 tricks: wheelie time (and grace gap), rotation in the air, coins, finish in a wheelie. */
  wheelieT = 0;
  private wheelieGap = 0;
  private airSpin = 0;
  private groundT = 0;
  trickCoins = 0;
  private finishWheelie = false;
  private finishSeen = false;
  private events: GameEvents = {};
  // ---- v2.26 motocross track (ridden in 3D)
  mxKind: MxKind | null = null;
  /** v2.93: ghost of the best run on this circuit (enduro, motocross time attack, solo). */
  ghost: GhostPlayer | null = null;
  private ghostRec: GhostRecorder | null = null;
  private ghostKey = '';
  /** v2.93: the run that just ended became the new ghost. */
  ghostBeaten = false;
  /** Motocross circuit being ridden (0 = Grande Forêt; cruising always rides 0). */
  mxCircuit = 0;
  /** Stick left / right (-1..1, + = right). */
  steer = 0;
  /** Lateral state of the player on the track: offset from the centre line (m, + = right),
   * heading relative to the track (rad), lean (rad, + = right), sliding (0..1). */
  mxN = 0;
  mxPsi = 0;
  mxLean = 0;
  mxSlide = 0;
  /** Circuit mode: how far each wheel is past its grip (0..1): the front pushes wide, the rear steps out. */
  mxSlideF = 0;
  /** Extra heading of the body while drifting (rad, visual). */
  mxDrift = 0;
  /** Nouvelle glisse: body heading (rel. track), yaw rate, lateral speed, rear spin. */
  mxBody = 0;
  mxR = 0;
  mxW = 0;
  mxSpin = 0;
  mxFyR = 0;
  /** Roll rate of the new model (rad/s). Ancienne glisse does not read it. */
  private mxPhiDot = 0;
  private mxNewOn = false;
  mxSlideR = 0;
  /** Handlebar angle on the 3D track (rad): wide when slow, almost straight when fast. */
  mxBar = 0;
  // smoothed tyre loads (N) and drive/brake forces (N) of the front and rear wheels
  private mxNf = 0;
  private mxNr = 0;
  private mxTf = 0;
  private mxTr = 0;
  /** Cornering grip (g) the tyres had at the last step: full stick lays the bike over to about this. */
  private mxMu = 0.65;
  // last spot on the track, and how long the bike has been off it
  private mxLastX = 0;
  private mxLastN = 0;
  private mxOff = 0;
  /** Seconds since the start of a motocross race (the grid is lowered at 0). */
  mxStartT = 0;
  /** 0 = side view (2.5D), 1 = third-person 3D; in between: the camera swings round. */
  mxT = 0;
  /** The bike steers itself (entering / leaving the track in cruising). */
  mxAuto = false;
  mxFlips = 0;
  mxFails = 0;
  /** Cruise control: owned, target speed (m/s, 0 = off) and its integrated throttle. */
  hasCruise = false;
  private ownsCruise = false;
  cruiseTarget = 0;
  private cruiseI = 0;

  constructor(opts: RunOptions) {
    this.newRun(opts);
    this.state = 'title';
  }

  get distance(): number {
    return Math.max(0, this.bike.x - this.startX);
  }

  newRun(opts: Partial<RunOptions> = {}): void {
    this.region = opts.region ?? this.region;
    this.mode = opts.mode ?? this.mode;
    this.model = opts.model ?? this.model;
    this.difficulty = opts.difficulty ?? this.difficulty;
    this.circuit = isCircuitMode(this.mode) ? Math.max(1, opts.circuit ?? this.circuit) : 0;
    const cm = this.mode as CircuitMode;
    this.raceLevel = this.circuit ? circuitRaceLevel(this.circuit) : 1;
    this.mxKind = this.region === 'cross' && this.mode !== 'cruising' ? (opts.mx ?? this.mxKind ?? 'time') : null;
    if (this.mxKind === 'race') this.raceLevel = 5;
    this.mxCircuit = this.mxKind ? Math.max(0, Math.min(4, opts.mxCircuit ?? this.mxCircuit)) : 0;
    setMxCircuit(this.mxCircuit);
    const seed = this.circuit ? circuitSeed(cm, this.region, this.circuit) : (Math.random() * 2 ** 31) | 0;
    this.weather = weatherFor(this.difficulty);
    this.world = new World(seed, this.region, this.mode, this.raceLevel, this.circuit, this.mode === 'cruising' ? 0 : this.weather);
    // cruising: no weather to choose, it changes by itself along the ride
    this.world.dynamic = (this.mode === 'cruising' || this.mode === 'fuite') && !opts.calm && !this.multi; // v2.73: Fuite = snow at the summit only
    if (this.mode === 'cruising') this.weather = 0;
    if (opts.tyres) this.tyres = opts.tyres;
    this.world.tyres = this.world.dynamic ? this.tyres : [];
    this.zoneRetries = 0;
    this.weakWarned = false;
    if (opts.cruiseControl !== undefined) this.ownsCruise = opts.cruiseControl;
    this.hasCruise = this.mode === 'cruising' && this.ownsCruise && !opts.calm && !this.multi;
    this.cruiseTarget = 0;
    this.cruiseI = 0;
    this.world.ensure(220);
    if (opts.spec || opts.model) this.spec = opts.spec ?? this.model.spec;
    if (opts.tyres) this.tyres = opts.tyres;
    this.tyreK = this.world.dynamic ? 1 : tyreBonus(this.tyres, this.weather);
    this.bike = new Bike({ ...this.spec, grip: this.spec.grip * this.tyreK });
    this.bike.reset(this.world, this.startX);
    this.particles.clear();
    this.fuel = 100;
    this.stamina = 100;
    this.time = 0;
    this.ragdoll = null;
    this.crashTimer = 0;
    this.popups = [];
    this.stuckTimer = 0;
    this.progressX = 0;
    this.progressTimer = 0;
    this.outTimer = 0;
    this.lastCheckpoint = 0;
    this.acc = 0;
    this.coinsRun = 0;
    this.stuntCoins = 0;
    this.trickCoins = 0;
    this.wheelieT = 0;
    this.wheelieGap = 0;
    this.airSpin = 0;
    this.finishWheelie = false;
    this.finishSeen = false;
    this.section = 0;
    this.zones = this.mode === 'trial' ? trialZones(this.circuit) : 0;
    this.inSection = false;
    this.sectionsCleared = 0;
    this.sectionStartX = this.startX;
    this.checkpoints = 0;
    this.clock = 0;
    this.penalty = 0;
    this.falls = 0;
    this.cruiseLevel = 0;
    this.world.cruiseAssist = 0;
    this.cruiseCoins = 0;
    this.cruiseBonusCoins = 0;
    this.cruiseMilestone = 0;
    this.envolState = 'run';
    this.envolDist = 0;
    this.envolSpeed = 0;
    this.envolT = 0;
    this.envolFx = 0;
    this.envolHumpN = 0;
    this.runId++;
    this.rockPlan = this.mode === 'fuite' ? fuitePlan(this.circuit) : null;
    this.rockX = this.rockPlan ? this.startX - this.rockPlan.gap0 : -1e9;
    this.rocks = this.rockPlan ? this.rockPlan.rocks : [];
    this.rockV = 0;
    this.rockT = 0;
    this.rockSurge = 0;
    this.rockCaught = false;
    this.rockDrop = 0;
    this.rockWave = 0;
    this.rockWarned.clear();
    if (this.rockPlan) {
      // the waypoints, shown along the track like the enduro control points
      for (let k = 1; this.startX + k * FUITE_WAYPOINT < this.world.finishX - 60; k++) this.world.marks.push({ x0: this.startX + k * FUITE_WAYPOINT, x1: this.startX + k * FUITE_WAYPOINT + 2, kind: 'checkpoint', n: k });
    }
    this.cruiseLastDist = 0;
    this.finished = false;
    this.finishOrder = [];
    this.finishDelay = 0;
    this.place = 0;
    this.result = null;
    this.raceLen = this.circuit && this.mode !== 'trial' ? circuitLength(cm, this.circuit) : raceLength(this.raceLevel);
    if (this.mxKind) {
      // one lap (time attack), half a lap (tricks) or two laps (race)
      this.raceLen = this.mxKind === 'tricks' ? MX_LEN / 2 : this.mxKind === 'race' ? MX_LEN * 2 : MX_LEN;
      this.world.finishX = this.startX + this.raceLen;
    }
    this.finishX = this.startX + this.raceLen;
    this.mxN = this.mxPsi = this.mxLean = this.mxSlide = this.mxBar = this.mxSlideF = this.mxSlideR = this.mxBody = this.mxW = this.mxR = this.mxSpin = this.mxFyR = 0;
    this.mxPhiDot = 0;
    this.mxOff = 0;
    this.mxLastX = this.bike.x;
    this.mxLastN = 0;
    this.mxFlips = this.mxFails = 0;
    this.mxAuto = false;
    this.mxT = this.world.mxAt(this.bike.x) ? 1 : 0;
    this.steer = 0;
    this.multi = !!opts.multi;
    this.opponents = this.mode === 'course' && !this.multi ? createOpponents(this.world, this.startX, this.difficulty, this.raceLevel, seed ^ 0x5bd1e995, this.circuit) : [];
    this.countdown = this.mode === 'course' || (this.multi && this.mode !== 'cruising') ? 3.2 : 0;
    // motocross grid: riders spread across the track
    this.mxStartT = 0;
    this.bike.fatalScale = this.mode === 'cruising' ? 0.7 : 1; // cruising: 30 % fewer falls
    if (this.mxKind === 'race') {
      // one row behind the gate: the 8 riders side by side, the player in the 4th slot
      const slotN = (k: number) => (k - 3.5) * 1.2;
      this.mxN = this.mxLastN = slotN(3);
      this.opponents.forEach((o, i) => (o.mxN = o.mxLane = slotN([0, 1, 2, 4, 5, 6, 7][i % 7])));
    } else if (this.mxKind) this.opponents.forEach((o, i) => (o.mxN = ((i % 4) - 1.5) * 1.5));
    this.setupGhost();
    this.state = 'playing';
  }

  /** v2.93: enduro circuits and the motocross time attack, solo: record this run, replay the best one. */
  private setupGhost(): void {
    this.ghost = null;
    this.ghostRec = null;
    this.ghostBeaten = false;
    const ok = !this.multi && ((this.mode === 'enduro' && !this.mxKind) || this.mxKind === 'time') && this.circuit > 0;
    if (!ok) return;
    this.ghostKey = this.mxKind ? `mx:${this.mxCircuit}:${this.difficulty}` : `enduro:${this.region}:${this.circuit}:${this.difficulty}`;
    this.ghostRec = new GhostRecorder();
    const data = loadGhost(this.ghostKey);
    if (!data) return;
    const g = new GhostPlayer(data);
    if (!g.valid) return;
    this.ghost = g;
    const model = bikeById(g.bike);
    const bike = new Bike(model.spec);
    bike.reset(this.world, this.startX);
    bike.invulnerable = true;
    this.opponents.push({
      name: 'Fantôme',
      level: 0,
      model,
      bike,
      look: { jersey: '#bfe8ff', accent: '#e8f7ff', helmet: '#ffffff', number: '★' },
      lane: 0.45,
      finished: false,
      finishTime: 0,
      crashTimer: 0,
      ai: { rng: new Rng(7), noise: 0, delayed: 0, hesitate: 0, stuck: 0, lastX: 0 },
      remote: true,
      netId: 'ghost',
      ghost: true,
      mxN: 0,
      mxLean: 0,
    });
    this.stepGhost(0);
  }

  /** The ghost rider takes the recorded pose for the current clock. */
  private stepGhost(dt: number): void {
    const o = this.ghost && this.opponents.find((q) => q.ghost);
    if (!o || !this.ghost) return;
    const p = this.ghost.poseAt(this.clock);
    const b = o.bike;
    if (dt > 0) {
      b.vx = (p.x - b.x) / dt;
      b.vy = (p.y - b.y) / dt;
      const roll = (p.x - b.x) / b.rear.radius;
      b.rear.angle += roll;
      b.front.angle += roll;
    }
    b.x = p.x;
    b.y = p.y;
    b.angle = p.a;
    b.lean = p.ln;
    b.rear.s = p.rs;
    b.front.s = p.fs;
    b.rear.compression = p.rc;
    b.front.compression = p.fc;
    b.grounded = p.g;
    b.rear.contact = b.front.contact = p.g;
    b.updateWheelPositions();
    o.mxN = p.mxN;
    o.mxLean = p.mxLean;
    o.crashTimer = p.cr ? 1 : 0;
    o.finished = this.clock >= this.ghost.duration;
  }

  /** At the finish line: the run becomes the ghost if it beats the stored one. */
  private saveGhost(): void {
    if (!this.ghostRec || this.ghostRec.length < 10) return;
    this.ghostRec.sample(this.clock + 1e-6, this.bike, this.mxN, this.mxLean, false);
    this.ghostBeaten = offerGhost(this.ghostKey, this.ghostRec.toData(this.chrono, this.model.id));
    this.ghostRec = null;
  }

  consumeEvents(): GameEvents {
    const e = this.events;
    this.events = {};
    return e;
  }

  /** Ends the run now (player quits from the pause menu): records and coins are kept. */
  quit(): void {
    if (this.state === 'playing' || this.state === 'paused') this.endRun('quit');
  }

  update(dt: number): void {
    dt = Math.min(dt, 1 / 20);
    if (this.state === 'title') {
      this.attract(dt);
      return;
    }
    if (this.state !== 'playing') return;
    this.time += dt;
    const bike = this.bike;
    const d = clamp(this.distance / 6000, 0, 1);

    // ---- race start countdown: everybody waits on the line
    if (this.countdown > 0) {
      const before = Math.ceil(this.countdown - 0.2);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown - 0.2);
      if (after !== before) {
        this.events.countdown = Math.max(0, after);
        this.popup(bike.x + 3, bike.y + 2.5, after > 0 ? String(after) : 'GO !', after > 0 ? '#ffffff' : '#7dff7a');
      }
      this.stepPhysics(dt, { throttle: 0, brake: 1, balance: 0 }, false);
      this.updateFx(dt);
      return;
    }

    // ---- motocross race start: nobody can fall in the first seconds, riders may touch
    if (this.mxKind === 'race') {
      this.mxStartT += dt;
      const grace = this.mxStartT < 6;
      this.bike.invulnerable = grace;
      for (const o of this.opponents) o.bike.invulnerable = grace;
    }

    // ---- input after constraints
    const inp: BikeInput = { ...this.input };
    if (this.mxAuto && this.crashTimer <= 0) {
      // entering / leaving the motocross track: the bike rides by itself for a moment
      const err = wrapAngle(bike.angle - (bike.grounded ? this.world.slopeAt(bike.x) : this.world.slopeAt(bike.x + Math.max(1, bike.vx * 0.4))));
      inp.throttle = bike.grounded ? clamp((13 - bike.speed) * 0.4 + 0.3, 0, 1) : 0.15;
      inp.brake = 0;
      inp.balance = clamp(err * 2.5 + bike.omega * 0.35, -1, 1);
    }
    if (this.usesEnergy && this.fuel <= 0) inp.throttle = 0;
    // Envol: in flight the bike is gently pulled in line with the landing slope, so a good jump
    // does not end in a fall for lack of fine pitch control (the player's input still counts)
    if (this.mode === 'envol' && this.envolState === 'flight' && !bike.grounded && this.crashTimer <= 0) {
      const err = wrapAngle(bike.angle - this.world.slopeAt(bike.x + Math.max(1, bike.vx * 0.4)));
      const assist = clamp(err * 2.2 + bike.omega * 0.35, -1, 1);
      inp.balance = clamp(inp.balance * 0.5 + assist * 0.8, -1, 1);
    }
    if (this.crashTimer > 0 || this.finished) {
      inp.throttle = this.finished ? 0.15 : 0;
      inp.balance = 0;
      inp.brake = this.finished ? 0.3 : inp.brake;
    }
    // cruise control: holds the speed set by the player; braking or a fall switches it off,
    // more throttle than the regulator gives still speeds up
    if (this.cruiseTarget > 0) {
      if (this.crashTimer > 0 || inp.brake > 0.3 || this.state !== 'playing') this.cruiseOff();
      else if (bike.grounded) {
        const err = this.cruiseTarget - bike.forwardSpeed;
        this.cruiseI = Math.max(0, Math.min(1, this.cruiseI + err * 0.25 * dt));
        inp.throttle = Math.max(inp.throttle, Math.max(0, Math.min(1, this.cruiseI + err * 0.35)));
      } else inp.throttle = Math.max(inp.throttle, 0.2);
    }
    // brake held for 1 s at a standstill: the bike starts rolling backwards (up to 5 km/h)
    if (inp.brake > 0.5 && inp.throttle < 0.05 && bike.forwardSpeed < 0.35 && bike.grounded && this.crashTimer <= 0) this.brakeHold += dt;
    else if (inp.brake < 0.3 || inp.throttle >= 0.05) this.brakeHold = 0;
    if (this.brakeHold > 1) {
      inp.reverse = Math.min(1, (this.brakeHold - 1) / 0.15);
      inp.brake = 0;
    }
    this.stepPhysics(dt, inp, true);
    if (this.mxKind === 'race') this.mxContacts(dt);
    this.mxStep(dt, inp);
    this.world.ensure(bike.x + 140);
    this.world.trim(Math.min(bike.x, this.trailingX()) - 120);

    // ---- energies (cruising, enduro); the desert makes the rider thirsty
    if (this.usesEnergy) {
      const cons = this.spec.consumption;
      this.fuel -= (0.4 + inp.throttle * 1.25) * (1 + d * 0.5) * cons * dt;
      const roughness = Math.abs(bike.rear.sv) + Math.abs(bike.front.sv);
      const heat = this.world.biomeAt(bike.x) === Biome.Desert ? 1.45 : 1;
      const enduro = this.mode === 'enduro' ? 1.15 : 1;
      this.stamina -= heat * enduro * (0.4 + Math.abs(inp.balance) * 0.2 + Math.min(roughness, 3) * 0.1) * (1 + d * 0.6) * dt;
      this.pickups();
    }
    this.collectCoins();
    if (this.circuit && !this.finished) this.clock += dt;
    if (this.ghostRec && !this.finished) this.ghostRec.sample(this.clock, this.bike, this.mxN, this.mxLean, this.crashTimer > 0);
    this.stepGhost(dt);

    // ---- mode rules
    if (this.mode === 'cruising') {
      // the long-ride bonus: distance pays more and more as the kilometres add up
      const dd = this.distance - this.cruiseLastDist;
      if (dd > 0) {
        this.cruiseCoins += (dd / 20) * this.cruiseMult;
        this.cruiseLastDist = this.distance;
      }
      // v2.67: milestone bonuses, a big announced payout at the long distances
      while (this.cruiseMilestone < CRUISE_MILESTONES.length && this.distance >= CRUISE_MILESTONES[this.cruiseMilestone][0]) {
        const [km, gain] = CRUISE_MILESTONES[this.cruiseMilestone++];
        this.cruiseBonusCoins += gain;
        this.popup(bike.x + 2, bike.y + 4, `${km / 1000} km !  BONUS +${gain}`, '#ffe27a');
        this.events.checkpoint = true;
      }
      const cp = Math.floor(this.distance / CHECKPOINT_EVERY);
      if (cp > this.lastCheckpoint) {
        this.lastCheckpoint = cp;
        this.world.cruiseAssist = Math.max(0, this.world.cruiseAssist - 0.2); // clean 500 m: back toward normal
        if (this.cruiseMult < CRUISE_MAX) this.cruiseLevel++;
        this.popup(bike.x + 2, bike.y + 2.5, `${cp * CHECKPOINT_EVERY} m !  BONUS ×${fmtMult(this.cruiseMult)}`, '#ffd23f');
        this.events.checkpoint = true;
      }
    } else if (this.mode === 'fuite') this.fuiteRules(dt);
    else if (this.mode === 'envol') this.envolRules(dt);
    else if (this.mode === 'enduro') this.enduroRules(dt);
    else if (this.mode === 'trial') this.trialRules(dt);
    else if (this.mode === 'course') this.raceRules(dt);

    this.trackWheelie(dt);
    // ---- landings, stunts & crashes
    const ev = bike.consumeEvents();
    // rotation in the air (kept a moment after touchdown: the landing event can come late)
    if (!bike.grounded) {
      this.airSpin += bike.omega * dt;
      this.groundT = 0;
    } else if ((this.groundT += dt) > 0.25) this.airSpin = 0;
    if (ev.landing > 0) {
      if (this.crashTimer <= 0 && !ev.crashed) this.landFlip();
      this.airSpin = 0;
    }
    if (ev.landing > 0 && this.crashTimer <= 0) {
      // ev.landing = speed into the ground (m/s). Up to ~8.5 m/s the suspension absorbs it;
      // beyond, the rider takes the hit. Landing crooked makes it worse.
      const hard = ev.landing;
      const misalign = ev.landingAngle;
      const loss = clamp((hard - 8.5) * 1.5 + Math.max(0, misalign - 0.6) * 8, 0, 14);
      // v2.21 cruising: a landing far too hard (flat from high up) or badly crooked is a fall
      if (this.mode === 'cruising' && (hard > 17.2 || (misalign > 1.37 && hard > 7.2)) && !ev.crashed) {
        this.crash();
      }
      // v2.86 course: a landing far too hard (overshooting a big table at full throttle) costs speed
      if (this.mode === 'course' && hard > 10 && !ev.crashed) {
        const keep = clamp(1 - (hard - 10) * 0.06, 0.5, 1);
        bike.vx *= keep;
        bike.vy *= keep;
      }
      if (loss > 1) {
        if (this.usesEnergy) this.stamina -= loss;
        this.shake = Math.min(1, this.shake + loss / 15);
        this.popup(bike.x, bike.y + 1.8, loss > 10 ? 'AÏE !' : 'OUF', loss > 10 ? '#ff6b5a' : '#ffd8a0');
      } else if (hard > 3) {
        this.shake = Math.min(1, this.shake + 0.12);
      }
      // v2.18: a perfect landing after a long jump (1.5 s or more in the air) pays a little bonus
      if (loss <= 1 && this.lastAir >= 1.5 && misalign < 0.12 && this.tricksOn && !ev.crashed) this.trick(8, 'RÉCEPTION PARFAITE');
      // stunt coins: big air and clean landings (not in trial)
      if (this.mode !== 'trial' && loss <= 1) {
        if (this.lastAir > 1.1) this.stunt(3, 'BIG AIR');
        else if (this.lastAir > 0.55 && misalign < 0.12) this.stunt(2, 'PARFAIT');
      }
      this.events.landing = hard;
      this.landingDust(Math.min(1, hard / 7));
    }
    if (bike.rear.bottomed > 1.2 || bike.front.bottomed > 1.2) this.events.bottom = true;
    // hitting an obstacle (rock, wood, furniture): a thump felt in the hands and the camera
    this.bumpCool -= dt;
    if (bike.grounded && this.bumpCool <= 0 && this.crashTimer <= 0) {
      let hit = 0;
      for (const wh of [bike.front, bike.rear]) if (wh.contact && (wh.surface === Surface.Rock || wh.surface === Surface.Wood)) hit = Math.max(hit, -wh.sv);
      const threshold = this.mode === 'trial' ? 0.7 : 1.4;
      if (hit > threshold) {
        this.events.bump = hit;
        this.shake = Math.min(1, this.shake + Math.min(0.35, hit * 0.12));
        this.bumpCool = 0.18;
      }
    }
    if (!bike.grounded) this.lastAir = bike.airTime;
    if (ev.crashed && this.crashTimer <= 0) this.crash();

    if (this.crashTimer > 0) {
      this.crashTimer -= dt;
      this.updateRagdoll(dt);
      if (this.crashTimer <= 0) this.respawn(this.mode === 'trial' ? this.sectionStartX : bike.x + 1);
    } else if (!this.finished) this.rescueIfStuck(dt);

    // ---- end conditions
    if (this.usesEnergy) {
      this.fuel = Math.max(0, this.fuel);
      this.stamina = Math.max(0, this.stamina);
      if (this.fuel <= 0 || this.stamina <= 0) {
        this.outTimer += dt;
        const limit = this.stamina <= 0 ? 1.2 : 3.5;
        if (this.outTimer > limit || (this.fuel <= 0 && bike.speed < 0.8 && this.outTimer > 0.8)) this.endRun(this.stamina <= 0 ? 'stamina' : 'fuel');
      }
    }
    this.updateFx(dt);
  }

  /** Fuel and water: no longer used in any mode (v2.10). */
  get usesEnergy(): boolean {
    return false;
  }

  /** Weather under the wheels at x (snow cover first, then wet ground). */
  groundWeather(x: number): Weather {
    if (!this.world.dynamic) return this.weather;
    const w = this.world.weatherAt(x);
    return w.snowGround > 0.4 ? 2 : w.wet > 0.4 ? 1 : 0;
  }

  /** Weather in the sky right now (cruising: changes along the ride). */
  get weatherNow(): Weather {
    return this.world.dynamic ? this.world.weatherAt(this.bike.x).kind : this.weather;
  }

  /** Cruising distance multiplier (×1 → ×8, +0.5 per kilometre). */
  /** Cruise control button: set the current speed, or switch it off. */
  toggleCruise(): void {
    if (!this.hasCruise || this.state !== 'playing') return;
    if (this.cruiseTarget > 0) return this.cruiseOff();
    const v = this.bike.forwardSpeed;
    if (v < 2.5 || this.crashTimer > 0) return;
    this.cruiseTarget = v;
    // start from the throttle that holds about this speed on the flat
    this.cruiseI = Math.min(0.7, 0.15 + (v / Math.max(10, this.spec.maxSpeed)) * 0.5);
    this.events.cruise = true;
  }

  cruiseOff(): void {
    if (this.cruiseTarget <= 0) return;
    this.cruiseTarget = 0;
    this.events.cruise = false;
  }

  get cruiseMult(): number {
    return Math.min(CRUISE_MAX, 1 + this.cruiseLevel * CRUISE_STEP);
  }

  /** Circuit time shown to the player (trial penalties included). */
  get chrono(): number {
    return this.clock + this.penalty;
  }

  /** Circuits: 0..1 progress to the finish line. */
  get progress(): number {
    if (this.mode === 'trial') {
      const f = this.world.finishX;
      const within = this.inSection ? 0.5 : 0;
      return isFinite(f) ? clamp((this.bike.x - this.startX) / (f - this.startX), 0, 1) : clamp((this.sectionsCleared + within) / this.zones, 0, 0.97);
    }
    return clamp((this.bike.x - this.startX) / this.raceLen, 0, 1);
  }

  /**
   * Trial: after a few failed tries in a zone, tell the player when the rock ahead is higher
   * than what this bike can climb (a better bike from the garage is needed).
   */
  private zoneRetry(): void {
    if (this.mode !== 'trial' || !this.inSection) return;
    this.zoneRetries++;
    if (this.zoneRetries < 3 || this.weakWarned) return;
    const cap = rockCapacity({ ...this.spec, grip: this.spec.grip * this.tyreK }, this.weather);
    let tallest = 0;
    for (const p of this.world.props) {
      if (p.depth !== 0 || !p.asset?.startsWith('tr.rock.') || Math.abs(p.x - this.bike.x) > 8) continue;
      tallest = Math.max(tallest, Number(p.asset.split('.')[4]));
    }
    const h = 0.5 + (2 * tallest) / 24;
    if (tallest && h > cap + 0.05) {
      this.weakWarned = true;
      this.popup(this.bike.x + 1, this.bike.y + 3, 'ROCHER TROP HAUT POUR CETTE MOTO !', '#ff9a5a');
      this.popup(this.bike.x + 1, this.bike.y + 2.2, 'IL FAUT UNE MEILLEURE MOTO (GARAGE)', '#ffd23f');
      this.events.weak = true;
    }
  }

  /** Circuits: reached the finish line (player only). */
  private checkFinish(): void {
    if (this.finished || this.bike.x < this.world.finishX) return;
    this.finished = true;
    const t = this.chrono;
    this.saveGhost();
    this.popup(this.bike.x + 2, this.bike.y + 3, `ARRIVÉE !  ${fmtClock(t)}`, '#ffd23f');
    if (this.ghostBeaten && this.ghost) this.popup(this.bike.x + 2, this.bike.y + 2.2, 'FANTÔME BATTU !', '#bfe8ff');
    this.events.finish = 1;
    this.endLater('finish', 1800);
  }

  // ---------------------------------------------------------------- modes

  /**
   * Envol: ride the hill and its humps, take off at the kicker, land. The jump is measured from the
   * lip to the first wheel back on the ground and only counts if the rider does not fall.
   */
  private envolRules(dt: number): void {
    const bike = this.bike;
    const lip = this.world.envolLipX;
    if (this.envolState === 'run') {
      if (lip <= 0) return;
      const hs = this.world.envolHumps;
      if (this.envolHumpN < hs.length && bike.x >= hs[this.envolHumpN]) {
        this.envolHumpN++;
        this.popup(bike.x + 2, bike.y + 2.4, `BUTTE ${this.envolHumpN}/${hs.length} · ${Math.round(bike.speed * 3.6)} km/h`, '#7dff7a');
      }
      if (bike.x >= lip - 0.5 && !bike.grounded && this.crashTimer <= 0) {
        this.envolState = 'flight';
        bike.gravityScale = GRAVITY_SCALE * ENVOL_TRACK.glide; // v2.74: a gliding flight, like ski jumping
        this.envolSpeed = Math.round(bike.speed * 3.6);
        this.popup(bike.x, bike.y + 2.6, `${this.envolSpeed} km/h`, '#ffd23f');
      } else if (bike.x > lip + 30) {
        // rolled down the landing slope without ever leaving the ground: no jump
        this.envolFail('PAS ASSEZ DE VITESSE');
      }
    } else if (this.envolState === 'flight') {
      this.envolDist = Math.max(0, bike.x - lip);
      if (bike.grounded) {
        bike.gravityScale = GRAVITY_SCALE;
        this.envolState = 'landed';
        this.envolT = 0;
      }
    } else if (this.envolState === 'landed') {
      // still rolling: a fall in this second cancels the jump (see crash)
      this.envolT += dt;
      if (this.envolT > 1.4) {
        this.envolState = 'done';
        this.finished = true;
        this.bike.invulnerable = true; // the celebration is never ruined by a late fall
        this.envolT = 0;
        this.popup(bike.x + 2, bike.y + 3.2, `${Math.round(this.envolDist)} m !`, '#ffd23f');
        this.events.finish = 1;
      }
    } else if (this.envolState === 'done') {
      // fireworks, then the result
      this.envolT += dt;
      this.envolFx -= dt;
      if (this.envolFx <= 0) {
        this.envolFx = 0.14;
        const cols: number[][] = [[255, 90, 70], [255, 210, 60], [90, 200, 255], [140, 255, 120], [255, 120, 220]];
        this.sparkle(bike.x + (Math.random() - 0.5) * 18, bike.y + 5 + Math.random() * 6, cols[Math.floor(Math.random() * cols.length)], 26);
      }
      if (this.envolT > 3) this.endRun('finish');
    }
  }

  /** Envol: the jump is cancelled (fall, or not enough speed to take off). */
  private envolFail(msg: string): void {
    if (this.envolState === 'fail' || this.envolState === 'done') return;
    this.envolState = 'fail';
    this.envolDist = 0;
    this.popup(this.bike.x, this.bike.y + 3, msg, '#ff6b5a');
    this.endLater('quit', 1600);
  }

  /** Fuite: metres between the rock's front and the rider's rear wheel. */
  get rockGap(): number {
    return this.bike.x - 0.9 - this.rockX;
  }

  /**
   * Fuite: the rock follows a fixed script (head start, cruise speed, announced surges), whatever the
   * rider does. It never waits and never stops: a fall costs seconds, and seconds are the gap.
   */
  private fuiteRules(dt: number): void {
    const plan = this.rockPlan;
    const bike = this.bike;
    if (!plan) return;
    if (!this.rockCaught && !this.finished) {
      this.rockT += dt;
      const prog = this.progress;
      let k = 1;
      this.rockSurge = 0;
      plan.surges.forEach(([a, b, m], i) => {
        if (prog >= a - 0.035 && prog < a && !this.rockWarned.has(i)) {
          this.rockWarned.add(i);
          this.popup(bike.x + 3, bike.y + 3.6, 'L’ÉBOULEMENT ACCÉLÈRE !', '#ff6b5a');
          this.events.weak = true;
        }
        if (prog >= a - 0.035 && prog < a) this.rockSurge = 1;
        if (prog >= a && prog < b) {
          k = m;
          this.rockSurge = 2;
        }
      });
      // the first seconds: it gets going (smooth start), then the full script speed
      const ramp = Math.min(1, this.rockT / 4);
      let v = plan.v * k * (0.5 + 0.5 * ramp * ramp * (3 - 2 * ramp));
      if (this.rockT < 1) v = 0;
      // v2.75: the slide follows its own script only (it never adapts to the rider's speed); at every
      // waypoint, if the rider has left it far behind, a new slide comes down the mountain just behind him
      const wp = Math.floor((bike.x - this.startX) / FUITE_WAYPOINT);
      if (wp > this.rockWave) {
        this.rockWave = wp;
        if (this.rockGap > FUITE_VIEW + 8) {
          this.rockX = bike.x - 0.9 - FUITE_VIEW;
          this.rockDrop = 1;
          this.popup(bike.x + 2, bike.y + 3.4, 'NOUVEL ÉBOULEMENT !', '#ff9a5a');
          this.events.weak = true;
        }
      }
      if (this.rockDrop > 0) this.rockDrop = Math.max(0, this.rockDrop - dt * 0.9);
      this.rockV = v;
      this.rockX += v * dt;
      // dust and gravel thrown up by the slide
      if (this.rockT > 1 && Math.random() < 0.9) {
        const x = this.rockX - Math.random() * 12;
        const gy = this.world.heightAt(Math.max(x, bike.x - 110));
        this.particles.spawn({ kind: 'dust', x, y: gy + 0.3 + Math.random() * 2.5, vx: v * 0.4 - 2 + Math.random() * 3, vy: 0.5 + Math.random() * 2.5, life: 0.9, size: 0.9, grow: 2.2, r: 165, g: 155, b: 142 });
      }
      if (this.rockGap <= 0) {
        this.rockCaught = true;
        this.rockV = 0;
        if (this.crashTimer <= 0) this.crash();
        this.popup(bike.x, bike.y + 3.2, 'ÉCRASÉ PAR LES ROCHERS !', '#ff6b5a');
        this.shake = 1;
        this.endLater('quit', 1500);
      }
    }
    this.checkFinish();
  }

  private enduroRules(dt: number): void {
    const bike = this.bike;
    void dt;
    for (const m of this.world.marks) {
      if (m.kind !== 'checkpoint' || (m.n ?? 0) <= this.checkpoints) continue;
      if (bike.x >= m.x0) {
        this.checkpoints = m.n ?? this.checkpoints + 1;
        this.popup(bike.x + 2, bike.y + 2.6, `CONTRÔLE ${this.checkpoints}  ${fmtClock(this.chrono)}`, '#7dff7a');
        this.events.checkpoint = true;
      }
    }
    this.checkFinish();
  }

  private trialRules(dt: number): void {
    const bike = this.bike;
    void dt;
    for (const m of this.world.marks) {
      if (m.kind === 'sectionStart' && !this.inSection && (m.n ?? 0) === this.section + 1 && bike.x >= m.x0) {
        this.section = m.n!;
        this.inSection = true;
        this.sectionStartX = m.x0 - 3;
        this.zoneRetries = 0;
        this.weakWarned = false;
        this.popup(bike.x + 3, bike.y + 3.4, `ZONE ${this.section}/${this.zones}`, '#ffffff');
        this.events.section = 'start';
      }
      if (m.kind === 'sectionEnd' && this.inSection && m.n === this.section && bike.x >= m.x0) {
        this.inSection = false;
        this.sectionsCleared++;
        this.sectionStartX = m.x0 + 2;
        this.popup(bike.x + 2, bike.y + 2.4, 'ZONE FRANCHIE !', '#7dff7a');
        this.events.section = 'clean';
      }
    }
    this.checkFinish();
  }

  private raceRules(dt: number): void {
    const bike = this.bike;
    for (const o of this.opponents) {
      if (o.remote) continue; // finishes come from the network
      if (!o.finished && o.bike.x >= this.finishX) {
        o.finished = true;
        o.finishTime = this.time;
        this.finishOrder.push(o.name);
      }
    }
    if (!this.finished && bike.x >= this.finishX) {
      this.finished = true;
      this.finishOrder.push('__you');
      this.place = this.finishOrder.length;
      this.popup(bike.x + 2, bike.y + 2.8, this.place === 1 ? 'VICTOIRE !' : `${this.place}e`, this.place <= 3 ? '#ffd23f' : '#ffffff');
      this.events.finish = this.place;
    }
    if (this.finished) {
      this.finishDelay += dt;
      if (this.finishDelay > 2.2) this.endRun('finish');
    }
  }

  // ---------------------------------------------------------------- multiplayer

  /** Other players of the room, shown as riders on the track (no physics: network poses). */
  setRemotes(list: { id: string; name: string; color: string; bike: string; outfit?: string }[]): void {
    this.opponents = this.opponents.filter((o) => !o.remote || list.some((p) => p.id === o.netId));
    list.forEach((p, i) => {
      if (this.opponents.some((o) => o.netId === p.id)) return;
      const model = bikeById(p.bike);
      const bike = new Bike(model.spec);
      bike.reset(this.world, this.startX);
      this.opponents.push({
        name: p.name,
        level: 0,
        model,
        bike,
        look: { jersey: p.color, accent: '#1a1a1e', helmet: p.color, number: String(i + 2) },
        lane: [0.3, -0.35, 0.55][i % 3],
        finished: false,
        finishTime: 0,
        crashTimer: 0,
        ai: { rng: new Rng(i + 1), noise: 0, delayed: 0, hesitate: 0, stuck: 0, lastX: 0 },
        remote: true,
        netId: p.id,
        outfit: p.outfit,
      });
    });
  }

  /** v2.89: last network pose received per player, when, and its spin rate (for prediction). */
  private netSnaps = new Map<string, { s: PlayerState; t: number; w: number }>();

  /**
   * Apply a network pose. v2.89: the pose is predicted forward from its age (speed, gravity in the
   * air, spin) instead of chasing a pose that stays still between two packets: the other riders
   * move smoothly, without the stop-and-go of the old version.
   */
  applyRemote(s: PlayerState, dt: number): void {
    const o = this.opponents.find((q) => q.netId === s.id);
    if (!o) return;
    const b = o.bike;
    const now = performance.now() / 1000;
    let snap = this.netSnaps.get(s.id);
    if (!snap || snap.s !== s) {
      const w = snap ? wrapAngle(s.a - snap.s.a) / Math.max(0.03, now - snap.t) : 0;
      snap = { s, t: now, w: clamp(w, -14, 14) };
      this.netSnaps.set(s.id, snap);
    }
    const age = Math.min(0.25, now - snap.t);
    const gy = 9.81 * GRAVITY_SCALE;
    const px = s.x + s.vx * age;
    const py = s.y + s.vy * age - (s.g ? 0 : 0.5 * gy * age * age);
    const pa = s.a + (s.g ? 0 : snap.w * age);
    const k = 1 - Math.exp(-dt * 12);
    const far = Math.abs(px - b.x) > 8 || Math.abs(py - b.y) > 5;
    b.x = far ? px : b.x + (px - b.x) * k;
    b.y = far ? py : b.y + (py - b.y) * k;
    b.angle += wrapAngle(pa - b.angle) * k;
    b.vx = s.vx;
    b.vy = s.vy;
    b.rear.s += (s.rs - b.rear.s) * k;
    b.front.s += (s.fs - b.front.s) * k;
    b.rear.compression = s.rc;
    b.front.compression = s.fc;
    b.rear.angle = s.ra;
    b.front.angle = s.fa;
    b.lean += (s.ln - b.lean) * k;
    b.grounded = s.g;
    b.rear.contact = b.front.contact = s.g;
    b.updateWheelPositions();
    o.crashTimer = s.cr ? 1 : 0;
    if (s.fin && !o.finished) {
      o.finished = true;
      o.finishTime = this.time;
      if (this.mode === 'course' && !this.finishOrder.includes(o.name)) this.finishOrder.push(o.name);
    }
  }

  /** My state for the network. */
  netState(id: string): PlayerState {
    const b = this.bike;
    return {
      id,
      x: b.x,
      y: b.y,
      a: b.angle,
      vx: b.vx,
      vy: b.vy,
      rs: b.rear.s,
      fs: b.front.s,
      rc: b.rear.compression,
      fc: b.front.compression,
      ra: b.rear.angle,
      fa: b.front.angle,
      ln: b.lean,
      g: b.grounded,
      cr: this.crashTimer > 0,
      prog: this.circuit ? this.progress : 0,
      chrono: this.chrono,
      zone: Math.max(this.section, this.sectionsCleared),
      falls: this.falls,
      dist: this.distance,
      fin: this.finished,
    };
  }

  /** Current race position (1..8) from distance travelled (finished riders first). */
  racePosition(): number {
    if (this.finished) return this.place;
    let ahead = this.finishOrder.length;
    for (const o of this.opponents) if (!o.finished && o.bike.x > this.bike.x) ahead++;
    return ahead + 1;
  }

  private trailingX(): number {
    let m = Infinity;
    for (const o of this.opponents) if (!o.ghost) m = Math.min(m, o.bike.x);
    return m;
  }

  // ---------------------------------------------------------------- economy

  private pickups(): void {
    const bike = this.bike;
    for (const p of this.world.pickups) {
      if (p.taken || Math.abs(p.x - bike.x) > 3) continue;
      // Generous "magnet" zone: a tall box around the rider so jumps over a pickup still grab it.
      const dy = bike.y - p.y;
      if (Math.abs(p.x - bike.x) < 1.3 && dy > -1.6 && dy < 3.2) {
        p.taken = true;
        p.takenAt = this.time;
        if (p.kind === 'fuel') {
          this.fuel = Math.min(100, this.fuel + 28);
          this.popup(p.x, p.y + 0.6, this.model.electric ? '+ BATTERIE' : '+ ESSENCE', '#ffcf3a');
        } else {
          this.stamina = Math.min(100, this.stamina + 30);
          this.popup(p.x, p.y + 0.6, '+ EAU', '#7fd4ff');
        }
        this.sparkle(p.x, p.y + 0.4, p.kind === 'fuel' ? [255, 210, 60] : [120, 210, 255], 14);
        this.events.pickup = p.kind;
      }
    }
  }

  private collectCoins(): void {
    const bike = this.bike;
    for (const c of this.world.coins) {
      if (c.taken || Math.abs(c.x - bike.x) > 1.6) continue;
      if (this.mxT > 0.5 && Math.abs(this.mxN) > 2.2) continue; // on the track: ride the line
      const dy = c.y - bike.y;
      if (dy > -1.4 && dy < 2.2) {
        c.taken = true;
        c.takenAt = this.time;
        this.coinsRun += 1;
        this.sparkle(c.x, c.y, [255, 214, 70], 6);
        this.events.coin = (this.events.coin ?? 0) + 1;
      }
    }
  }

  // ---------------------------------------------------------------- motocross track (v2.26)

  /** Trick contest score: flips landed, minus two for each one missed (never below zero). */
  get mxScore(): number {
    return Math.max(0, this.mxFlips - 2 * this.mxFails);
  }

  /**
   * Lateral dynamics on the motocross track. The 2D physics keeps doing everything along the
   * track (drive, suspension, jumps, pitch); this adds what a top view needs: the rider leans
   * (stick left / right), a leaned bike turns — yaw rate = g·tan(lean) / v, so the same lean
   * gives a tight turn when slow and a wide one when fast — the tyres only hold so much
   * (beyond, the bike slides wide and scrubs speed), and riding off line costs distance.
   */
  private mxStep(dt: number, inp: BikeInput): void {
    const b = this.bike;
    const z = this.world.mxAt(b.x);
    if (!z) {
      this.mxT = Math.max(0, this.mxT - dt / 1.1);
      this.mxAuto = this.mxT > 0;
      this.mxN *= Math.max(0, 1 - dt * 3);
      this.mxPsi = this.mxLean = this.mxSlide = this.mxBar = this.mxBody = this.mxW = this.mxR = 0;
      this.mxPhiDot = 0;
      return;
    }
    if (z.circuit !== this.mxCircuit || z.circuit !== mxCircuit) {
      // cruising: this visit rides its own 3D circuit
      this.mxCircuit = z.circuit;
      setMxCircuit(z.circuit);
    }
    const u = b.x - z.x0;
    const len = z.x1 - z.x0;
    // view: swing to 3D just after the mouth of the entry lane, back before the end of the exit lane
    const in3d = !z.cruise || (u > 10 && u < len - 34);
    this.mxT = clamp(this.mxT + (in3d ? dt : -dt) / 1.1, 0, 1);
    if (!z.cruise) this.mxT = 1;
    const leaving = z.cruise && u > MX_ENTRY + MX_CRUISE_LOOP - 12;
    this.mxAuto = z.cruise && (this.mxT < 1 || leaving);
    const pose = mxPose(u, z.cruise);
    const v = Math.max(0, b.forwardSpeed);
    const G = 9.81 * GRAVITY_SCALE;
    // The stick asks for a turn. How the bike makes it depends on the speed: slow, the bars do the
    // work (wide lock, the rider hardly leans); fast, the bars barely move and the bike lays
    // over (v² · curvature = g · tan(lean)). The tightest turn is the smaller of what the bar
    // lock allows and what the lean limit (~46°) allows at this speed.
    const WHEELBASE = MX_WHEELBASE;
    const LOCK = 0.62; // handlebar lock (rad)
    const vEff = Math.max(v, 1.5);
    const leanMax = Math.atan(clamp(this.mxMu * 1.04, 0.3, 1.0)); // full stick = right at the limit of the grip
    const kMax = Math.min(Math.tan(LOCK) / WHEELBASE, (G * Math.tan(leanMax)) / (vEff * vEff));
    let stick = clamp(this.steer, -1, 1);
    if (this.mxAuto || this.crashTimer > 0 || this.finished || this.countdown > 0) {
      // follow the centre line: the yaw rate the track asks for, plus a pull back to the middle
      const want = pose.k * v + (-this.mxPsi * 2.4 - this.mxN * 0.35) * Math.min(1, v / 4);
      stick = clamp(want / vEff / kMax, -1, 1);
    } else if (!this.multi) stick = this.mxAssist(stick, pose, v, vEff, kMax, G);
    const autoRide = this.mxAuto || this.crashTimer > 0 || this.finished || this.countdown > 0;
    if (USE_NEW_MX_PHYSICS && !autoRide) {
      if (!this.mxNewOn) {
        // hand over from the kinematic model: body on the path, no slip yet
        this.mxBody = this.mxPsi;
        this.mxW = 0;
        this.mxR = 0;
        this.mxPhiDot = 0;
        this.mxNewOn = true;
      }
      this.mxLateralNew(b, pose, v, stick, LOCK, dt, inp);
    } else {
      if (this.mxNewOn) this.mxSlideF = this.mxSlideR = this.mxSpin = 0;
      this.mxNewOn = false;
      this.mxLateralLegacy(b, pose, v, vEff, G, stick * kMax, dt);
    }
    this.mxN += v * Math.sin(this.mxPsi) * dt;
    // riding off line or across the track covers less of it
    const f = clamp(Math.cos(this.mxPsi) / Math.max(0.4, 1 - this.mxN * pose.k), 0.3, 1.25);
    b.x += b.vx * dt * (f - 1);
    b.updateWheelPositions();
    // off the track: grass drags, then the fence
    const over = Math.abs(this.mxN) - MX_HALF_WIDTH;
    if (over > 0 && b.grounded) b.vx *= 1 - Math.min(1, over / 2) * 1.6 * dt;
    // off the track for good: back on it, at the level (distance) of the last spot that was on it
    if (this.crashTimer <= 0 && !this.mxAuto && !this.finished && this.countdown <= 0) {
      if (over <= 0 && b.grounded) {
        this.mxLastX = b.x;
        this.mxLastN = this.mxN;
      }
      this.mxOff = over > 1 ? this.mxOff + dt : 0;
      if (this.mxOff > 0.7) this.mxBackOnTrack();
    }
    const lim = MX_HALF_WIDTH + MX_RUNOFF;
    if (Math.abs(this.mxN) > lim) {
      this.mxN = Math.sign(this.mxN) * lim;
      if (Math.sign(this.mxPsi) === Math.sign(this.mxN)) {
        this.mxPsi *= -0.3;
        this.mxBody = this.mxPsi;
        this.mxW = this.mxR = 0;
        this.mxPhiDot = 0;
        b.vx *= 0.75;
        this.shake = Math.min(1, this.shake + 0.3);
      }
    }
  }

  /**
   * v2.50 handling of the 3D circuit, kept as it was (settings: "Gameplay circuit 3D: ancien").
   * Kinematic: the bike goes where the lean points it, the slides only bend the path a little.
   * Also used whenever the bike is driven for the player (countdown, crash, cruising lanes).
   */
  private mxLateralLegacy(b: Bike, pose: MxPose, v: number, vEff: number, G: number, kCmd: number, dt: number): void {
    const WHEELBASE = MX_WHEELBASE;

    // lean follows the stick (quicker to pick the bike up than to throw it in)
    const target = Math.atan((kCmd * vEff * vEff) / G); // <= leanMax
    const barTarget = Math.atan(WHEELBASE * kCmd);
    this.mxBar += (barTarget - this.mxBar) * Math.min(1, dt * 8);
    // ~105 kg of bike and ~75 kg of rider: the roll has inertia. The lean eases towards the target and
    // its rate is capped (a heavy machine is flicked over, not snapped), a touch quicker when slow.
    const rollK = Math.abs(target) < Math.abs(this.mxLean) ? 5.5 : 4.2;
    const rollMax = 1.6 + 1.4 * clamp(1 - v / 14, 0, 1); // rad/s
    this.mxLean += clamp((target - this.mxLean) * Math.min(1, dt * rollK), -rollMax * dt, rollMax * dt);
    let slide = 0;
    if (b.grounded && v > 0.5) {
      // tyres: a knobby on packed dirt peaks at mu ~ 0.65 (SURFACES.Dirt x the track's gripK,
      // x the bike's tyres), far below tarmac. The berms of the turns lean the ground into the
      // turn by an angle `bank`, which adds its own support: mu_eff = (mu + tan b) / (1 - mu tan b).
      const sameSide = Math.sign(pose.k) === Math.sign(this.mxLean);
      const tb = sameSide ? 0.3 * clamp((Math.abs(pose.k) - 0.012) * 45, 0, 1) : 0;
      const mu0 = SURFACES[Surface.Dirt].grip * this.world.gripK(Surface.Dirt, b.x) * b.grip;
      const muB = (mu0 + tb) / (1 - mu0 * tb);
      // Each tyre has a friction circle: what the drive or the brake takes (Ft) is no longer
      // there for cornering — sqrt((mu N)² - Ft²). N is the real load of the wheel (mass split,
      // weight transfer under power and braking, suspension), so: power on the rear steals its
      // side grip (it steps out), braking hard loads the front but also uses its grip up, and
      // a wheel in the air holds nothing.
      const sm = Math.min(1, dt * 14);
      this.mxNf += (b.front.normalForce - this.mxNf) * sm;
      this.mxNr += (b.rear.normalForce - this.mxNr) * sm;
      this.mxTf += (b.front.traction - this.mxTf) * sm;
      this.mxTr += (b.rear.traction - this.mxTr) * sm;
      const capF = Math.sqrt(Math.max(0, (muB * this.mxNf) ** 2 - this.mxTf ** 2));
      const capR = Math.sqrt(Math.max(0, (muB * this.mxNr) ** 2 - this.mxTr ** 2));
      const mu = Math.max(0.15, (capF + capR) / (b.mass * G));
      this.mxMu += (mu - this.mxMu) * Math.min(1, dt * 4);
      // a light front (wheelie, hard acceleration) steers less; a loaded one (braking) more
      const steerGain = clamp(0.35 + (capF / Math.max(1, capF + capR) / 0.46) * 0.65, 0.4, 1.12);
      // the rear using nearly all of its grip to put the power down: the back steps out
      const rearUse = muB * this.mxNr > 50 ? Math.abs(this.mxTr) / (muB * this.mxNr) : 0;
      let lat = Math.tan(this.mxLean);
      if (Math.abs(lat) > mu) {
        slide = Math.min(1, (Math.abs(lat) - mu) / 0.35);
        lat = Math.sign(lat) * mu * (1 - 0.18 * slide);
        b.vx *= 1 - 0.35 * slide * dt; // sliding scrubs speed
      }
      // One wheel at its limit slides on its own: each tyre carries its share of the cornering
      // force (by its load); past its circle it lets go. The rear (power on, or light) steps out and
      // the bike rotates (oversteer, a drift to catch); the front (hard braking, too much lean) washes
      // out and the bike runs wide (understeer).
      const share = this.mxNf + this.mxNr > 1 ? this.mxNf / (this.mxNf + this.mxNr) : 0.5;
      const need = Math.abs(Math.tan(this.mxLean)) * b.mass * G;
      const satF = capF > 1 ? (need * share) / capF : 0;
      // drive or braking force on the rear eats 30% more of its side grip than the plain friction circle says
      const satR = capR > 1 ? (need * (1 - share)) / (capR * (1 - 0.3 * clamp(rearUse, 0, 1) ** 2)) : 0;
      // motocross: tyres let go early and progressively, so every fast corner is a slide to hold
      const sF = clamp((satF - 0.78) / 0.4, 0, 1) * 0.8;
      // power slide: the rear spinning up (drive using the tyre's grip) lets go sideways as soon as the bike is
      // leaned a little: the harder the drive, the more it steps out (friction circle: drive vs side grip)
      const powerSlide = clamp((rearUse - 0.5) / 0.45, 0, 1) * clamp(Math.abs(this.mxLean) / 0.3, 0, 1) * clamp(this.input.throttle * 1.2, 0, 1) * 0.85;
      const sR = Math.min(0.85, Math.max(clamp((satR - 0.7) / 0.45, 0, 1), powerSlide));
      // the tyres let go progressively and grip back a little quicker (weight on them)
      this.mxSlideF += (sF - this.mxSlideF) * Math.min(1, dt * (sF > this.mxSlideF ? 3.5 : 6));
      this.mxSlideR += (sR - this.mxSlideR) * Math.min(1, dt * (sR > this.mxSlideR ? 3.5 : 6));
      slide = Math.max(slide, this.mxSlideF * 0.8, this.mxSlideR * 0.8);
      b.vx *= 1 - 0.18 * (this.mxSlideF + this.mxSlideR) * dt;
      // leaning costs a little drive: pick the bike up to accelerate out of the turn
      b.vx *= 1 - 0.1 * Math.abs(Math.sin(this.mxLean)) * dt;
      const yaw = ((steerGain * G * lat) / vEff) * (1 + 0.35 * this.mxSlideR - 0.35 * this.mxSlideF);
      const ds = (v * Math.cos(this.mxPsi)) / Math.max(0.4, 1 - this.mxN * pose.k);
      this.mxPsi += (yaw - pose.k * ds) * dt;
      // spinning the rear with the bike leaned steps the back out (power slide)
      if (rearUse > 0.7 && Math.abs(this.mxLean) > 0.2) slide = Math.max(slide, Math.min(0.7, (rearUse - 0.7) * 2.5));
    } else if (!b.grounded) {
      this.mxSlideF = this.mxSlideR = 0;
      // in the air the bike keeps its line; the track may turn under it
      this.mxPsi -= pose.k * v * Math.cos(this.mxPsi) * dt;
    }
    this.mxPsi = clamp(this.mxPsi, -1.1, 1.1);
    this.mxSlide += (slide - this.mxSlide) * Math.min(1, dt * 8);
    // the body points into the turn more than the bike travels: a visible drift (rear out), less when the front pushes
    this.mxDrift += (Math.sign(this.mxLean) * (0.24 * this.mxSlideR - 0.06 * this.mxSlideF) - this.mxDrift) * Math.min(1, dt * 4);
  }

  /** Nouvelle glisse: roll and two tyres (physics/glisse.ts). Ancienne glisse does not come through here. */
  private mxLateralNew(b: Bike, pose: MxPose, v: number, stick: number, lock: number, dt: number, inp: BikeInput): void {
    const mu0 = SURFACES[Surface.Dirt].grip * this.world.gripK(Surface.Dirt, b.x) * b.grip;
    const st: GlisseState = {
      lean: this.mxLean,
      leanRate: this.mxPhiDot,
      body: this.mxBody,
      yawRate: this.mxR,
      lat: this.mxW,
      bar: this.mxBar,
      spin: this.mxSpin,
      slideF: this.mxSlideF,
      slideR: this.mxSlideR,
      nf: this.mxNf,
      nr: this.mxNr,
      mu: this.mxMu,
    };
    const out = glisseStep(st, {
      stick,
      throttle: inp.throttle,
      brake: inp.brake,
      v,
      grounded: b.grounded,
      mu0,
      frontN: b.front.normalForce,
      rearN: b.rear.normalForce,
      frontFx: b.front.traction,
      rearFx: b.rear.traction,
      rearSlip: b.rear.slip,
      trackK: pose.k,
      n: this.mxN,
      dt,
      lock,
    });
    this.mxLean = st.lean;
    this.mxPhiDot = st.leanRate;
    this.mxBody = st.body;
    this.mxR = st.yawRate;
    this.mxW = st.lat;
    this.mxBar = st.bar;
    this.mxSpin = st.spin;
    this.mxSlideF = st.slideF;
    this.mxSlideR = st.slideR;
    this.mxNf = st.nf;
    this.mxNr = st.nr;
    this.mxMu = st.mu;
    this.mxPsi = out.psi;
    this.mxDrift = out.drift;
    this.mxSlide += (out.slide - this.mxSlide) * Math.min(1, dt * 8);
    if (out.scrub > 0 && b.vx !== 0) b.vx -= Math.sign(b.vx) * Math.min(Math.abs(b.vx) * 0.45, out.scrub);
  }

  /**
   * v2.61 light riding aid on the 3D circuit (solo only), meant not to be felt: a quarter of the
   * lean a bend asks for is added to the stick, and near the edge of the track, heading out, a
   * small pull back towards the middle. It fades as the player steers harder, so the player
   * always has the last word; on a straight in the middle of the track it does nothing.
   */
  private mxAssist(stick: number, pose: MxPose, v: number, vEff: number, kMax: number, G: number): number {
    if (v < 2 || !this.bike.grounded) return stick;
    // part of the bend
    let r = pose.k * v * 0.25;
    // edge of the track, heading out: steer back a little
    const n = this.mxN;
    const edge = clamp((Math.abs(n) - MX_HALF_WIDTH * 0.45) / (MX_HALF_WIDTH * 0.5), 0, 1);
    if (edge > 0 && (Math.sign(this.mxPsi) === Math.sign(n) || Math.abs(this.mxPsi) < 0.04)) r += edge * 0.5 * (-this.mxPsi * 2.4 - n * 0.3) * Math.min(1, v / 4);
    // yaw rate → stick, in the model that is running
    let a: number;
    if (USE_NEW_MX_PHYSICS) {
      const phiMax = Math.atan(clamp(this.mxMu * 0.98, 0.32, 1.15));
      a = Math.atan((r * v) / G) / phiMax;
    } else a = r / vEff / kMax;
    a = clamp(a, -0.3, 0.3) * (1 - 0.5 * Math.abs(stick));
    return clamp(stick + a, -1, 1);
  }

  /** Put the bike back on the track where it last was on it, at half speed, straight. */
  private mxBackOnTrack(): void {
    const b = this.bike;
    const v = Math.max(0, b.forwardSpeed);
    b.reset(this.world, this.mxLastX);
    const slope = this.world.slopeAt(b.x);
    b.vx = Math.cos(slope) * v * 0.5;
    b.vy = Math.sin(slope) * v * 0.5;
    b.rear.spin = b.front.spin = (v * 0.5) / b.rear.radius;
    this.mxN = clamp(this.mxLastN, -MX_HALF_WIDTH + 1.5, MX_HALF_WIDTH - 1.5);
    this.mxPsi = this.mxLean = this.mxSlide = this.mxBar = this.mxBody = this.mxW = this.mxR = 0;
    this.mxPhiDot = 0;
    this.mxOff = 0;
    this.steer = 0;
    this.shake = Math.min(1, this.shake + 0.2);
    this.popup(b.x + 1, b.y + 2.4, 'RETOUR SUR LA PISTE', '#ffd8a0');
  }

  /**
   * Riders may touch in a motocross race: two bikes side by side that get closer than a bike's width
   * are pushed apart, and the one behind loses a little speed to the one in front.
   */
  private mxContacts(dt: number): void {
    type R = { b: Bike; n: () => number; set: (v: number) => void; down: boolean };
    const all: R[] = [{ b: this.bike, n: () => this.mxN, set: (v) => (this.mxN = v), down: this.crashTimer > 0 }];
    for (const o of this.opponents) if (!o.remote) all.push({ b: o.bike, n: () => o.mxN ?? 0, set: (v) => (o.mxN = v), down: o.crashTimer > 0 });
    const W = 0.8; // lateral distance at which two bikes touch
    const k = Math.min(1, dt * 8);
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i];
        const c = all[j];
        if (a.down || c.down) continue;
        const dx = c.b.x - a.b.x;
        const dn = c.n() - a.n();
        if (Math.abs(dx) > 1.7 || Math.abs(dn) >= W) continue;
        const push = (W - Math.abs(dn)) * 0.5;
        const dir = dn !== 0 ? Math.sign(dn) : j % 2 ? 1 : -1;
        a.set(a.n() - dir * push);
        c.set(c.n() + dir * push);
        // the rider behind brushes the one in front: both end at about the same speed
        const behind = dx > 0 ? a : c;
        const ahead = dx > 0 ? c : a;
        const rv = behind.b.vx - ahead.b.vx;
        if (rv > 0) {
          behind.b.vx -= rv * 0.25 * k;
          ahead.b.vx += rv * 0.1 * k;
        }
      }
  }

  /** Opponents on the motocross track: brake for the turns, take the inside line, lean. */
  private mxAi(o: Opponent, inp: BikeInput, dt: number): BikeInput {
    const z = this.world.mxAt(o.bike.x);
    if (!z) return inp;
    const u = o.bike.x - z.x0;
    const v = Math.max(0, o.bike.forwardSpeed);
    // the tightest part of the next metres decides the speed (better riders brake later)
    const look = 6 + v * (1.25 - o.level * 0.04);
    let k = 0;
    for (let d = 0; d <= look; d += 3) k = Math.max(k, Math.abs(mxPose(u + d, z.cruise).k));
    const here = mxPose(u, z.cruise);
    const mu = 0.45 + o.level * 0.02; // dirt: peak ~0.65, the best riders use most of it
    const vmax = Math.sqrt((mu * 9.81 * GRAVITY_SCALE) / Math.max(k, 0.004));
    const idx = this.opponents.indexOf(o);
    const lane = o.mxLane ?? ((idx % 4) - 1.5) * 1.5;
    const line = clamp(here.k * 70, -3, 3) * (0.5 + o.level * 0.05) + lane * (Math.abs(here.k) > 0.03 ? 0.5 : 1);
    o.mxN = (o.mxN ?? lane) + clamp(line - (o.mxN ?? lane), -2.5 * dt, 2.5 * dt);
    const lean = clamp(Math.atan((here.k * v * v) / (9.81 * GRAVITY_SCALE)), -0.8, 0.8);
    o.mxLean = (o.mxLean ?? 0) + (lean - (o.mxLean ?? 0)) * Math.min(1, dt * 6);
    if (v > vmax + 0.5 && o.bike.grounded) return { throttle: 0, brake: clamp((v - vmax) * 0.45, 0.2, 1), balance: inp.balance };
    if (v > vmax - 1) return { ...inp, throttle: Math.min(inp.throttle, 0.25) };
    return inp;
  }

  /** Tricks pay everywhere except in multiplayer. */
  private get tricksOn(): boolean {
    return !this.multi && this.state === 'playing';
  }

  /** Wheelie: rear wheel on the ground, front up, nose up, moving. Pays when it ends. */
  private trackWheelie(dt: number): void {
    const b = this.bike;
    const rel = wrapAngle(b.angle - this.world.slopeAt(b.x));
    const on = this.tricksOn && this.crashTimer <= 0 && !this.finished && b.rear.contact && !b.front.contact && rel > 0.18 && b.forwardSpeed > 1.5;
    // crossing the finish line in a wheelie: +10 % on the run's coins
    if (this.finished && !this.finishSeen) {
      this.finishSeen = true;
      if (this.wheelieT >= 0.4 && this.tricksOn) {
        this.finishWheelie = true;
        this.popup(b.x + 1, b.y + 3.6, 'ARRIVÉE EN WHEELING ! +10 %', '#7dff7a');
      }
    }
    if (on) {
      const before = this.wheelieT;
      this.wheelieT += dt + this.wheelieGap;
      this.wheelieGap = 0;
      if (this.wheelieT >= 1 && Math.floor(this.wheelieT) > Math.floor(before)) this.popup(b.x + 0.5, b.y + 2.6, `WHEELING ${Math.floor(this.wheelieT)} s  ×${fmtMult(wheelieMult(this.wheelieT))}`, '#9dffb0');
      return;
    }
    if (this.wheelieT <= 0) return;
    this.wheelieGap += dt;
    // a short touch of the front wheel does not break it; a fall loses it
    if (this.crashTimer > 0) {
      this.wheelieT = this.wheelieGap = 0;
      return;
    }
    if (this.wheelieGap < 0.2 && !this.finished) return;
    const t = this.wheelieT;
    this.wheelieT = this.wheelieGap = 0;
    if (t < 1) return;
    const coins = Math.round(t * 2 * wheelieMult(t));
    this.trick(coins, `WHEELING ${t.toFixed(1).replace('.', ',')} s ×${fmtMult(wheelieMult(t))}`);
  }

  /** Landing: full turns in the air are flips (backwards = nose up). */
  private landFlip(): void {
    const turns = Math.floor((Math.abs(this.airSpin) + 0.9) / (Math.PI * 2));
    if (turns < 1 || !this.tricksOn) return;
    this.mxFlips += turns;
    const mult = 1 + 1 * (turns - 1);
    const coins = Math.round(20 * turns * mult);
    const name = this.airSpin > 0 ? 'SALTO ARRIÈRE' : 'SALTO AVANT';
    this.trick(coins, `${turns > 1 ? turns + ' × ' : ''}${name}${turns > 1 ? ' ×' + fmtMult(mult) : ''}`);
  }

  private trick(coins: number, text: string): void {
    this.trickCoins += coins;
    this.coinsRun += coins;
    this.popup(this.bike.x, this.bike.y + 3, `${text}  +${coins}`, '#7dff7a');
    this.events.stunt = true;
  }

  private stunt(coins: number, text: string): void {
    this.stuntCoins += coins;
    this.coinsRun += coins;
    this.popup(this.bike.x, this.bike.y + 2.2, `${text} +${coins}`, '#ffd23f');
    this.events.stunt = true;
  }

  /**
   * v2.85: what the cruising ride in progress has earned so far (saved as it goes, so a game
   * closed by the phone does not lose the ride). Null outside a cruising ride.
   */
  cruiseSoFar(): { total: number; score: number } | null {
    if (this.mode !== 'cruising' || (this.state !== 'playing' && this.state !== 'paused')) return null;
    const r = this.payout('quit');
    return { total: r.total, score: r.score };
  }

  /** Coins earned for the run, by line, and the mode score. */
  private payout(reason: OverReason): RunResult {
    const lines: { label: string; coins: number }[] = [];
    let score = 0;
    let scoreLabel = '';
    const picked = this.coinsRun - this.stuntCoins - this.trickCoins;
    // cruising is where the money is made (long rides): coins and stunts count 1.5×, distance 1.8×
    const cm = this.mode === 'cruising' ? CRUISE_PAY : 1;
    if (picked > 0) lines.push({ label: 'Pièces ramassées', coins: Math.round(picked * cm) });
    if (this.stuntCoins > 0) lines.push({ label: 'Sauts et réceptions', coins: Math.round(this.stuntCoins * cm) });
    if (this.trickCoins > 0) lines.push({ label: 'Figures (wheelings, saltos)', coins: Math.round(this.trickCoins * cm) });
    let standings: RunResult['standings'];
    let place: number | undefined;
    let time: number | undefined;
    let medal: Medal | undefined;
    const g = circuitGrade(this.circuit);
    const done = reason === 'finish';
    const dm = [1, 1.25, 1.5][diffIndex(this.difficulty)];
    switch (this.mode) {
      case 'cruising':
        score = Math.round(this.distance);
        scoreLabel = `${score.toLocaleString('fr-FR')} m`;
        lines.push({ label: this.cruiseMult > 1 ? `Distance (bonus jusqu’à ×${fmtMult(this.cruiseMult)})` : 'Distance', coins: Math.floor(this.cruiseCoins * CRUISE_DIST_PAY) });
        if (this.cruiseBonusCoins > 0) lines.push({ label: 'Bonus d’étape', coins: this.cruiseBonusCoins });
        break;
      case 'envol': {
        const d = this.envolState === 'done' ? Math.round(this.envolDist) : 0;
        score = d;
        scoreLabel = d > 0 ? `${d.toLocaleString('fr-FR')} m` : 'Saut annulé';
        if (d > 0) lines.push({ label: `Saut de ${d} m (à ${this.envolSpeed} km/h)`, coins: Math.round(d * 0.8) });
        break;
      }
      case 'fuite':
        if (done) {
          time = this.chrono;
          medal = medalForTime('fuite', this.circuit, time, 0);
          score = Math.round(time * 10);
          scoreLabel = fmtClock(time) + (this.falls ? ` · ${this.falls} chute${this.falls > 1 ? 's' : ''}` : '');
          lines.push({ label: 'Évasion réussie', coins: Math.round(30 + g * 70) });
        } else {
          scoreLabel = this.rockCaught ? 'Écrasé' : 'Abandon';
          lines.push({ label: 'Distance parcourue', coins: Math.floor(this.distance / 50) });
        }
        break;
      case 'enduro':
      case 'trial':
        if (done) {
          time = this.chrono;
          medal = medalForTime(this.mode, this.circuit, time, diffIndex(this.difficulty));
          if (this.mxKind === 'time') {
            const k = MX_LEN / 928; // the medal times were set on the first circuit (928 m)
            medal = (time <= MX_TIMES[0] * k ? 3 : time <= MX_TIMES[1] * k ? 2 : time <= MX_TIMES[2] * k ? 1 : 0) as Medal;
          }
          score = Math.round(time * 10);
          scoreLabel = fmtClock(time) + (this.falls ? ` · ${this.falls} chute${this.falls > 1 ? 's' : ''}` : '');
          lines.push({ label: this.mxKind ? 'Tour bouclé' : 'Circuit terminé', coins: Math.round(((this.mode === 'trial' ? 25 : 35) + g * 40) * dm) });
          if (this.mxKind === 'tricks') {
            const sc = this.mxScore;
            medal = (sc >= MX_TRICKS[0] ? 3 : sc >= MX_TRICKS[1] ? 2 : sc >= MX_TRICKS[2] ? 1 : 0) as Medal;
            score = sc;
            scoreLabel = `${sc} salto${sc > 1 ? 's' : ''}${this.mxFails ? ` · ${this.mxFails} raté${this.mxFails > 1 ? 's' : ''}` : ''}`;
            lines.push({ label: 'Saltos', coins: sc * 20 });
          }
        } else {
          scoreLabel = 'Abandon';
          if (this.mode === 'enduro') lines.push({ label: 'Distance', coins: Math.floor(this.distance / 40) });
          else if (this.sectionsCleared) lines.push({ label: 'Zones franchies', coins: this.sectionsCleared * 3 });
        }
        break;
      case 'course': {
        if (done) {
          place = this.place;
          medal = medalForPlace(place);
          score = 9 - place;
          scoreLabel = `${place}e / 8`;
          const mult = (1 + g * 0.6) * dm;
          lines.push({ label: `Prix de la ${place}e place`, coins: Math.round(PRIZES[place - 1] * mult) });
          // final standings: finishers in order, then the others by distance
          const rest = this.opponents.filter((o) => !o.finished).sort((a, b) => b.bike.x - a.bike.x);
          const order = [...this.finishOrder.map((n) => (n === '__you' ? null : this.opponents.find((o) => o.name === n)!)), ...rest];
          standings = order.map((o) => (o ? { name: o.name, level: o.level, you: false } : { name: this.pseudo || 'Toi', level: 0, you: true }));
        } else scoreLabel = 'Abandon';
        break;
      }
    }
    if (this.finishWheelie && reason === 'finish') {
      const base = lines.reduce((a, l) => a + l.coins, 0);
      lines.push({ label: 'Arrivée en wheeling (+10 %)', coins: Math.max(1, Math.round(base * 0.1)) });
    }
    const total = lines.reduce((a, l) => a + l.coins, 0);
    return { reason, lines, total, score, scoreLabel, newRecord: false, standings, place, time, medal, circuit: this.circuit || undefined, mx: this.mxKind ?? undefined, tricks: this.mxKind === 'tricks' ? this.mxScore : undefined, falls: this.falls };
  }

  /** End this run after a short delay (the message is read first), unless a new run started meanwhile. */
  private endLater(reason: OverReason, ms: number): void {
    const id = this.runId;
    setTimeout(() => {
      if (id === this.runId) this.endRun(reason);
    }, ms);
  }

  private endRun(reason: OverReason): void {
    if (this.state === 'over') return;
    this.overReason = reason;
    this.state = 'over';
    this.result = this.payout(reason);
    this.events.over = true;
  }

  // ---------------------------------------------------------------- simulation

  /** v2.21: the next speed-window jump within `range` metres ahead (cruising). */
  nextSpeedJump(range = 140): { x0: number; vmin?: number; vmax?: number } | null {
    const bx = this.bike.x;
    let best: { x0: number; vmin?: number; vmax?: number } | null = null;
    for (const m of this.world.marks) if (m.vmin && m.x0 > bx - 2 && m.x0 < bx + range && (!best || m.x0 < best.x0)) best = m;
    return best;
  }

  private attract(dt: number): void {
    // Attract mode behind the home screen: the rider cruises and jumps on his own.
    const b = this.bike;
    const w = this.world;
    const err = wrapAngle(b.angle - (b.grounded ? w.slopeAt(b.x) : w.slopeAt(b.x + Math.max(1, b.vx * 0.4))));
    // speed-window jumps: aim at the middle of the window
    const j = this.nextSpeedJump(150);
    const target = j ? (j.vmin! + j.vmax!) / 2 / KMH : 17;
    this.input.throttle = b.grounded ? clamp((target - b.speed) * 0.5 + 0.35, 0, 1) : 0.1;
    this.input.brake = b.grounded && b.speed > target + 2 ? 0.5 : 0;
    // gentle, low-pass rider balance: the home bike glides, it does not jitter
    const wantBal = clamp(err * 1.6 + b.omega * 0.25, -1, 1);
    this.input.balance += (wantBal - this.input.balance) * (1 - Math.exp(-4 * dt));
    this.stepPhysics(dt, this.input, false);
    this.shake = 0;
    w.ensure(b.x + 140);
    w.trim(b.x - 120);
    const ev = b.consumeEvents();
    if (ev.crashed || (b.speed < 0.5 && this.time > 3)) this.respawn(b.x + 8);
    this.time += dt;
    if (ev.landing) {
      this.events.landing = ev.landing;
      this.landingDust(Math.min(1, ev.landing / 7));
    }
    this.updateFx(dt);
  }

  private stepPhysics(dt: number, inp: BikeInput, withAi: boolean): void {
    // AI commands are computed once per frame
    let lead = 0;
    for (const o of this.opponents) lead = Math.max(lead, o.bike.x);
    const aiInputs = this.opponents.map((o) => {
      if (o.remote) return { throttle: 0, brake: 0, balance: 0 };
      if (!withAi || o.finished) return { throttle: o.finished ? 0.1 : 0, brake: o.finished ? 0.4 : 1, balance: 0 };
      if (o.crashTimer > 0) return { throttle: 0, brake: 0, balance: 0 };
      return this.mxAi(o, aiInput(o, this.world, dt, o.bike.x - this.bike.x), dt);
    });
    void lead;
    this.acc += dt;
    let n = 0;
    while (this.acc >= PHYSICS_DT && n < 40) {
      // motocross: the ground under a rider depends on how far off the centre line he is
      this.world.mxLatN = this.mxKind ? this.mxN : 0;
      this.bike.step(this.world, inp, PHYSICS_DT);
      for (let i = 0; i < this.opponents.length; i++) {
        if (this.opponents[i].remote) continue;
        this.world.mxLatN = this.mxKind ? (this.opponents[i].mxN ?? 0) : 0;
        this.opponents[i].bike.step(this.world, aiInputs[i], PHYSICS_DT);
      }
      this.world.mxLatN = 0;
      this.acc -= PHYSICS_DT;
      n++;
    }
    if (n >= 40) this.acc = 0;
    // AI crashes and rescues
    for (const o of this.opponents) {
      if (o.remote) continue;
      const ev = o.bike.consumeEvents();
      if (o.crashTimer > 0) {
        o.crashTimer -= dt;
        if (o.crashTimer <= 0) this.resetBikeAt(o.bike, o.bike.x + 1);
        continue;
      }
      if (ev.crashed) o.crashTimer = 2.5;
      if (withAi) {
        if (o.bike.x > o.ai.lastX + 2) {
          o.ai.lastX = o.bike.x;
          o.ai.stuck = 0;
        } else o.ai.stuck += dt;
        if (o.ai.stuck > 4 && !o.finished) {
          o.ai.stuck = 0;
          this.resetBikeAt(o.bike, o.bike.x + 4);
        }
      }
    }
  }

  private rescueIfStuck(dt: number): void {
    const bike = this.bike;
    // Stuck (pit, wall) or upside down without touching the head: auto-rescue.
    const upsideDown = Math.abs(wrapAngle(bike.angle - this.world.slopeAt(bike.x))) > 1.9 && bike.speed < 3;
    const trial = this.mode === 'trial';
    if ((Math.abs(bike.speed) < 0.7 && this.input.throttle > 0.4) || upsideDown) this.stuckTimer += dt;
    else this.stuckTimer = Math.max(0, this.stuckTimer - dt * 2);
    // no real progress for a while (rocking in the bottom of a pit): rescue as well
    if (bike.x > this.progressX + 3) {
      this.progressX = bike.x;
      this.progressTimer = 0;
    } else this.progressTimer += dt;
    const limit = trial ? 6 : 3;
    if (this.stuckTimer > (upsideDown ? 1.2 : limit) || (this.progressTimer > (trial ? 12 : 6) && this.input.throttle > 0.3)) {
      this.progressTimer = 0;
      this.stuckTimer = 0;
      if (this.usesEnergy) this.stamina -= 4;
      // in trial you retry the obstacle from a bit further back (no skipping)
      if (trial) {
        this.zoneRetry();
        this.respawn(this.runUpStart(bike.x));
      }
      else this.respawn(bike.x + 6);
      this.popup(bike.x, bike.y + 2, 'HOP !', '#ffffff');
    }
  }

  private crash(): void {
    const bike = this.bike;
    this.crashTimer = 2.0;
    // trick contest: a flip that ends on the head takes two off the score
    if (this.mxKind === 'tricks' && Math.abs(this.airSpin) > 1.2) {
      this.mxFails++;
      this.popup(bike.x, bike.y + 3.2, 'SALTO RATÉ  −2', '#ff6b5a');
    }
    this.mxPsi = this.mxBody = this.mxW = this.mxR = 0;
    this.mxPhiDot = 0;
    if (this.usesEnergy) this.stamina -= 15;
    this.shake = 1;
    const [hx, hy] = bike.pointWorld(-0.1, 0.5);
    this.ragdoll = { x: hx, y: hy, vx: bike.vx * 0.8, vy: Math.max(2, bike.vy + 3), angle: bike.angle, omega: -4 - bike.speed * 0.3 };
    this.events.crash = true;
    this.landingDust(1);
    this.falls++;
    if (this.mode === 'envol') this.envolFail('SAUT ANNULÉ');
    if (this.mode === 'trial') {
      this.zoneRetry();
      this.penalty += TRIAL_PENALTY;
      this.popup(hx, hy + 1.5, `CHUTE  +${TRIAL_PENALTY} s`, '#ff6b5a');
    } else this.popup(hx, hy + 1.5, 'CHUTE !', '#ff6b5a');
    // v2.65: a quiet assist, three falls in a short time make the terrain ahead noticeably gentler
    if (this.mode === 'cruising') this.world.cruiseAssist = Math.min(1, this.world.cruiseAssist + 0.34);
    if (this.mode === 'cruising' && this.cruiseLevel > 0) {
      this.cruiseLevel = Math.max(0, this.cruiseLevel - CRUISE_FALL_STEPS);
      this.popup(hx, hy + 2.3, `BONUS ×${fmtMult(this.cruiseMult)}`, '#ffb070');
    }
  }

  private updateRagdoll(dt: number): void {
    const r = this.ragdoll;
    if (!r) return;
    r.vy -= 9.81 * dt;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.angle += r.omega * dt;
    const g = this.world.heightAt(r.x) + 0.25;
    if (r.y < g) {
      r.y = g;
      if (r.vy < 0) r.vy *= -0.35;
      r.vx *= 0.7;
      r.omega *= 0.6;
    }
  }

  /**
   * Trial restart point: back from where the bike got stuck to the beginning of the flat
   * ground in front of the obstacle, so the next try has all the run-up there is.
   */
  private runUpStart(x: number): number {
    const w = this.world;
    let p = x - 0.5;
    // first get off the obstacle face (if stuck on it)
    for (let k = 0; k < 16 && Math.abs(w.slopeAt(p)) > 0.12; k++) p -= 0.5;
    // then walk back along the flat
    let start = p;
    for (let k = 0; k < 24; k++) {
      const q = start - 0.5;
      if (Math.abs(w.heightAt(q) - w.heightAt(p)) > 0.05 || Math.abs(w.slopeAt(q)) > 0.08) break;
      start = q;
    }
    return Math.min(start + 0.6, x - 1);
  }

  private resetBikeAt(b: Bike, x: number): void {
    let best = x;
    for (let k = 0; k < 30; k++) {
      const cx = x + k * 0.5;
      if (Math.abs(this.world.slopeAt(cx)) < 0.25) {
        best = cx;
        break;
      }
    }
    b.reset(this.world, best);
  }

  private respawn(x: number): void {
    this.resetBikeAt(this.bike, x);
    this.ragdoll = null;
    this.crashTimer = 0;
  }

  private popup(x: number, y: number, text: string, color: string): void {
    this.popups.push({ x, y, text, color, life: 1.2 });
  }

  // ---------------------------------------------------------------- effects

  private sparkle(x: number, y: number, [r, g, b]: number[], n: number): void {
    for (let i = 0; i < n; i++)
      this.particles.spawn({ kind: 'spark', x, y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.3) * 6, life: 0.5, size: 0.12, grow: 0, r, g, b });
  }

  /**
   * Dust cloud where the wheels touch down. v2.58: it follows the ground (snow powder, water
   * splash, less dust on wet ground) and a firm landing also throws clods of earth / mud / snow.
   */
  private landingDust(strength: number): void {
    const b = this.bike;
    for (const w of [b.rear, b.front]) {
      const s = SURFACES[w.surface];
      const water = w.surface === Surface.Water;
      const gw = this.groundWeather(w.x);
      const snow = gw === 2 && !water;
      const nDust = (6 + strength * 14) * (water ? 0.8 : gw === 1 ? 0.45 : 1);
      for (let i = 0; i < nDust; i++) {
        this.particles.spawn({
          kind: water ? 'splash' : 'dust',
          x: w.x + (Math.random() - 0.5) * 0.6,
          y: w.y - w.radius + 0.1,
          vx: (Math.random() - 0.5) * 5 + b.vx * 0.2,
          vy: water ? 1.5 + Math.random() * 3 : Math.random() * 1.5,
          life: water ? 0.7 : 0.8 + Math.random() * 0.6,
          size: water ? 0.07 + Math.random() * 0.08 : 0.25 + Math.random() * 0.25,
          grow: water ? 0 : 1.2,
          r: snow ? 230 - Math.random() * 30 : s.dust[0],
          g: snow ? 232 - Math.random() * 30 : s.dust[1],
          b: snow ? 238 - Math.random() * 25 : s.dust[2],
        });
      }
      // clods only from a real impact (a gentle touchdown just raises dust)
      if (water || strength < 0.35) continue;
      const nClods = Math.round(strength * (gw === 0 ? 4 : 7));
      for (let i = 0; i < nClods; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.particles.spawn({
          kind: 'clod',
          x: w.x + side * w.radius * 0.5,
          y: w.y - w.radius + 0.05,
          vx: side * (1 + Math.random() * 3) * strength + b.vx * 0.3,
          vy: 1.5 + Math.random() * 3 * strength,
          life: 1.1,
          size: 0.04 + Math.random() * 0.05,
          grow: 0,
          r: snow ? (Math.random() < 0.5 ? 235 : 120) : s.dust[0] * 0.6,
          g: snow ? (Math.random() < 0.5 ? 238 : 95) : s.dust[1] * 0.6,
          b: snow ? (Math.random() < 0.5 ? 245 : 70) : s.dust[2] * 0.6,
        });
      }
    }
  }

  private roost(b: Bike, throttle: number, dt: number, rate = 1): void {
    const rw = b.rear;
    if (!rw.contact) return;
    const s = SURFACES[rw.surface];
    const slip = Math.abs(rw.slip);
    const sp = Math.abs(b.forwardSpeed);
    // wet weather: little dust, more mud clods
    this.dustAcc += (sp * 3 + slip * 25 + throttle * 10) * s.dustAmount * dt * rate * [1, 0.35, 1.6][this.groundWeather(rw.x)];
    while (this.dustAcc > 1) {
      this.dustAcc -= 1;
      const water = rw.surface === Surface.Water;
      const gw = this.groundWeather(rw.x);
      const snow = gw === 2 && !water;
      const back = -1 - Math.random() * 2;
      this.particles.spawn({
        kind: water ? 'splash' : 'dust',
        x: rw.x - rw.radius * 0.6,
        y: rw.y - rw.radius * 0.8,
        vx: back * (1 + slip * 0.8) + b.vx * 0.25,
        vy: water ? 2 + Math.random() * 3 : 0.4 + Math.random() * 1.2,
        life: water ? 0.8 : 0.7 + Math.random() * 0.9,
        size: water ? 0.08 + Math.random() * 0.08 : 0.18 + Math.random() * 0.22,
        grow: 0.9 + sp * 0.04,
        r: snow ? 225 - Math.random() * 60 : s.dust[0] + (Math.random() - 0.5) * 20,
        g: snow ? 220 - Math.random() * 70 : s.dust[1] + (Math.random() - 0.5) * 20,
        b: snow ? 220 - Math.random() * 80 : s.dust[2] + (Math.random() - 0.5) * 20,
      });
      if (!water && (slip > 1.5 || throttle > 0.7) && Math.random() < (gw === 2 ? 1 : gw === 1 ? 0.8 : 0.35)) {
        this.particles.spawn({
          kind: 'clod',
          x: rw.x - rw.radius,
          y: rw.y - rw.radius * 0.5,
          vx: (-2 - Math.random() * 4 - slip) * (snow ? 1.4 : 1) + b.vx * 0.4,
          vy: 1.5 + Math.random() * 3,
          life: 1.2,
          size: 0.04 + Math.random() * 0.05,
          grow: 0,
          r: snow ? (Math.random() < 0.5 ? 235 : 120) : s.dust[0] * 0.6,
          g: snow ? (Math.random() < 0.5 ? 238 : 95) : s.dust[1] * 0.6,
          b: snow ? (Math.random() < 0.5 ? 245 : 70) : s.dust[2] * 0.6,
        });
      }
    }
  }

  /** Exhaust smoke: puffs born at the silencer that drift 20 cm (idle) to 1 m (full power) and vanish there. */
  private smokeAcc = 0;
  exhaustTip(): [number, number] {
    return this.bike.pointWorld(-0.9, 0.12);
  }
  /** Unit vector pointing out of the silencer (backwards along the bike), in world axes. */
  exhaustDir(): [number, number] {
    const [x0, y0] = this.bike.pointWorld(0, 0);
    const [x1, y1] = this.bike.pointWorld(-1, 0);
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    return [(x1 - x0) / l, (y1 - y0) / l];
  }
  private exhaust(dt: number): void {
    const thr = this.input.throttle;
    if (this.model.electric || this.crashTimer > 0) return;
    this.smokeAcc += smokeRate(thr) * dt;
    while (this.smokeAcc >= 1) {
      this.smokeAcc -= 1;
      this.particles.spawn({
        kind: 'smoke',
        x: 0,
        y: 0,
        vx: 0.2 + 0.8 * thr * (0.7 + 0.3 * Math.random()), // how far this puff drifts (m)
        vy: 0,
        life: 0.35 + thr * 0.3 + Math.random() * 0.1,
        size: 0.035 + thr * 0.07 + Math.random() * 0.02,
        grow: 0.12 + thr * 0.3,
        r: 205,
        g: 207,
        b: 212,
      });
    }
  }
  /** Smoke follows the silencer: it never trails behind the bike. */
  private anchorSmoke(): void {
    const [tx, ty] = this.exhaustTip();
    const [dx, dy] = this.exhaustDir();
    for (const p of this.particles.list) {
      if (p.kind !== 'smoke') continue;
      const age = 1 - p.life / p.maxLife;
      const s = 0.04 + p.vx * (1 - (1 - age) * (1 - age));
      p.x = tx + dx * s;
      p.y = ty + dy * s + 0.1 * age;
    }
  }

  private updateFx(dt: number): void {
    this.roost(this.bike, this.input.throttle, dt);
    this.exhaust(dt);
    // opponents close to the player throw dust too (cheaper rate)
    for (const o of this.opponents) if (Math.abs(o.bike.x - this.bike.x) < 25) this.roost(o.bike, 0.6, dt, 0.35);
    this.particles.update(dt, (x) => this.world.heightAt(x));
    this.anchorSmoke();
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.y += dt * 1.2;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);
  }
}

export function fmtMult(m: number): string {
  return m.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

export function fmtClock(s: number): string {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}

/** Wheelie multiplier: grows with the time on the back wheel (+0.5 per second, up to ×8). */
function wheelieMult(t: number): number {
  return Math.min(8, 1 + 0.5 * Math.floor(t));
}
