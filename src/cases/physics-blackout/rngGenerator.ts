import type { Difficulty } from '../types';

export type BreakerBayRole = 'required' | 'short' | 'trap' | 'spare';

export interface BreakerBaySpec {
  id: 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6';
  index: number; // 0..5
  active: boolean; // Junior activates S1..S4, blanks S5..S6
  role: BreakerBayRole;
  label: string;
  /** Visible physical damage on panel (true for Junior broken line so student can deduce visually) */
  visiblyDamaged: boolean;
}

export interface BreakerPuzzleConfig {
  activeSwitchCount: 4 | 6;
  bays: BreakerBaySpec[];
  requiredIds: string[];
  shortIds: string[];
  trapIds: string[];
}

export type FuseWiringMode = 'series' | 'parallel';

export interface FuseCartridgeSpec {
  id: string;
  ohms: number;
  /** Geometric notch count (1..4) so resistance can be distinguished visually without color */
  bands: number;
}

export interface FusePuzzleConfig {
  sourceVoltage: number;
  targetCurrent: number; // Amps on 0..12 A dial
  expectedMode: FuseWiringMode;
  solutionOhms: [number, number];
  tray: FuseCartridgeSpec[];
}

export type WeightStampCode = 'MK-I' | 'MK-II' | 'MK-III';

export interface LeftRivetedWeight {
  id: string;
  notch: number; // 1..6 (distance from central fulcrum on left arm)
  massKg: number;
  displayLabel: string; // e.g. "12 kg" in Junior, "MK-II" in Senior
  stampCode?: WeightStampCode;
}

export interface RoomWeightPlacement {
  roomId: string;
  /** Normalized UV rect [0..1] grounded on a real physical surface in the 21:9 room scene */
  x: number;
  y: number;
  w: number;
  h: number;
  locationLabel: string;
}

export interface RemovableWeightSpec {
  id: string;
  massKg: number;
  displayLabel: string; // e.g. "9 kg" in Junior, "MK-III" in Senior
  stampCode?: WeightStampCode;
  /** Exactly 1 initial reference weight starts on the Counterweight Lock shelf; rest are hidden in rooms */
  startsOnShelf: boolean;
  /** Physical room placement for collectible weights (undefined for the initial shelf weight) */
  worldLocation?: RoomWeightPlacement;
}

export interface CounterweightPuzzleConfig {
  codedWeights: boolean; // false = Junior direct kg, true = Senior MK-I/II/III codes
  stampTable: Record<WeightStampCode, number>;
  leftWeights: LeftRivetedWeight[];
  leftTorque: number;
  trayWeights: RemovableWeightSpec[];
  /** ID of the single initial reference weight pre-placed on the shelf (guaranteed unable to solve alone) */
  initialWeightId: string;
  /** Verified reference solution (any distinct-notch placement summing to leftTorque solves it) */
  referenceSolution: Array<{ weightId: string; notch: number }>;
}

export interface PhysicsRunConfig {
  seed: string;
  difficulty: Difficulty;
  breaker: BreakerPuzzleConfig;
  fuse: FusePuzzleConfig;
  counterweight: CounterweightPuzzleConfig;
}

// ---------- Deterministic Seeded PRNG (FNV-1a + Mulberry32) ----------
function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seedStr: string): () => number {
  let a = hashSeed(seedStr) || 0x9e3779b9;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

// ---------- 1. Breaker Panel Generator ----------
const ALL_BAY_IDS: ReadonlyArray<'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6'> = [
  'S1',
  'S2',
  'S3',
  'S4',
  'S5',
  'S6',
];

function generateBreaker(difficulty: Difficulty, rng: () => number): BreakerPuzzleConfig {
  if (difficulty === 'junior') {
    const roles: Array<{ role: BreakerBayRole; label: string; damaged: boolean }> = shuffle(
      [
        { role: 'required', label: 'PUMP A', damaged: false },
        { role: 'required', label: 'PUMP B', damaged: false },
        { role: 'short', label: 'CUT LINE', damaged: true },
        { role: 'spare', label: 'AUX BUS', damaged: false },
      ],
      rng
    );

    const bays: BreakerBaySpec[] = ALL_BAY_IDS.map((id, idx) => {
      if (idx < 4) {
        const spec = roles[idx];
        return {
          id,
          index: idx,
          active: true,
          role: spec.role,
          label: spec.label,
          visiblyDamaged: spec.damaged,
        };
      }
      return {
        id,
        index: idx,
        active: false,
        role: 'spare',
        label: 'BLANKED',
        visiblyDamaged: false,
      };
    });

    return {
      activeSwitchCount: 4,
      bays,
      requiredIds: bays.filter((b) => b.active && b.role === 'required').map((b) => b.id),
      shortIds: bays.filter((b) => b.active && b.role === 'short').map((b) => b.id),
      trapIds: [],
    };
  }

  // Senior: 6 active switches — 3 required feeds + 1 hidden ground short + 1 overload trap + 1 spare
  const roles: Array<{ role: BreakerBayRole; label: string }> = shuffle(
    [
      { role: 'required', label: 'COOLING A' },
      { role: 'required', label: 'COOLING B' },
      { role: 'required', label: 'WORKSHOP' },
      { role: 'short', label: 'GND FAULT' },
      { role: 'trap', label: 'SURGE RELAY' },
      { role: 'spare', label: 'SPARE BUS' },
    ],
    rng
  );

  const bays: BreakerBaySpec[] = ALL_BAY_IDS.map((id, idx) => ({
    id,
    index: idx,
    active: true,
    role: roles[idx].role,
    label: roles[idx].label,
    visiblyDamaged: false,
  }));

  return {
    activeSwitchCount: 6,
    bays,
    requiredIds: bays.filter((b) => b.role === 'required').map((b) => b.id),
    shortIds: bays.filter((b) => b.role === 'short').map((b) => b.id),
    trapIds: bays.filter((b) => b.role === 'trap').map((b) => b.id),
  };
}

// ---------- 2. Fuse Console Generator (Strictly 2 Slots, Zero Cable Resistance) ----------
interface FuseTemplate {
  voltage: number;
  targetCurrent: number;
  mode: FuseWiringMode;
  solution: [number, number];
  trayOhms: [number, number, number, number, number];
}

const JUNIOR_FUSE_TEMPLATES: readonly FuseTemplate[] = [
  { voltage: 24, targetCurrent: 4.0, mode: 'series', solution: [2, 4], trayOhms: [2, 4, 5, 8, 10] },
  { voltage: 36, targetCurrent: 3.0, mode: 'series', solution: [4, 8], trayOhms: [4, 8, 6, 10, 14] },
  { voltage: 24, targetCurrent: 6.0, mode: 'parallel', solution: [8, 8], trayOhms: [8, 8, 3, 5, 10] },
  { voltage: 30, targetCurrent: 5.0, mode: 'parallel', solution: [12, 12], trayOhms: [12, 12, 4, 7, 9] },
  { voltage: 36, targetCurrent: 4.0, mode: 'series', solution: [3, 6], trayOhms: [3, 6, 4, 8, 10] },
  { voltage: 36, targetCurrent: 6.0, mode: 'parallel', solution: [12, 12], trayOhms: [12, 12, 5, 7, 10] },
];

const SENIOR_FUSE_TEMPLATES: readonly FuseTemplate[] = [
  { voltage: 12, targetCurrent: 6.0, mode: 'parallel', solution: [6, 3], trayOhms: [3, 6, 4, 8, 12] },
  { voltage: 24, targetCurrent: 8.0, mode: 'parallel', solution: [12, 4], trayOhms: [4, 12, 5, 8, 15] },
  { voltage: 24, targetCurrent: 6.0, mode: 'parallel', solution: [12, 6], trayOhms: [6, 12, 5, 9, 15] },
  { voltage: 30, targetCurrent: 5.0, mode: 'parallel', solution: [18, 9], trayOhms: [9, 18, 7, 12, 15] },
  { voltage: 36, targetCurrent: 9.0, mode: 'parallel', solution: [12, 6], trayOhms: [6, 12, 5, 10, 14] },
  { voltage: 20, targetCurrent: 5.0, mode: 'parallel', solution: [20, 5], trayOhms: [5, 20, 6, 9, 12] },
  { voltage: 24, targetCurrent: 3.0, mode: 'parallel', solution: [24, 12], trayOhms: [12, 24, 9, 15, 18] },
  { voltage: 36, targetCurrent: 3.0, mode: 'series', solution: [5, 7], trayOhms: [5, 7, 4, 9, 16] },
];

export function computeTwoSlotResistance(
  r1: number,
  r2: number,
  mode: FuseWiringMode
): number {
  if (mode === 'series') return r1 + r2;
  return (r1 * r2) / (r1 + r2);
}

function ohmsToBands(ohms: number): number {
  if (ohms <= 4) return 1;
  if (ohms <= 8) return 2;
  if (ohms <= 14) return 3;
  return 4;
}

function generateFuse(difficulty: Difficulty, rng: () => number): FusePuzzleConfig {
  const tpl = pick(
    difficulty === 'junior' ? JUNIOR_FUSE_TEMPLATES : SENIOR_FUSE_TEMPLATES,
    rng
  );
  const shuffled = shuffle(tpl.trayOhms, rng);
  const tray: FuseCartridgeSpec[] = shuffled.map((ohms, idx) => ({
    id: `fuse_${idx + 1}`,
    ohms,
    bands: ohmsToBands(ohms),
  }));

  return {
    sourceVoltage: tpl.voltage,
    targetCurrent: tpl.targetCurrent,
    expectedMode: tpl.mode,
    solutionOhms: tpl.solution,
    tray,
  };
}

// ---------- 3. Counterweight Lock Generator (Anti-Mirror Senior + Collectible Room Weights) ----------

/** Calibrated physical floor/ledge surfaces across the sub-level for the 3 missing weights */
const ROOM_WEIGHT_SURFACES: readonly RoomWeightPlacement[] = [
  {
    roomId: 'room2_genbay',
    x: 0.354,
    y: 0.72,
    w: 0.046,
    h: 0.115,
    locationLabel: 'Turbine Base',
  },
  {
    roomId: 'room3_workshop',
    x: 0.768,
    y: 0.755,
    w: 0.046,
    h: 0.115,
    locationLabel: 'Toolbox Stool',
  },
  {
    roomId: 'room4_office',
    x: 0.706,
    y: 0.745,
    w: 0.046,
    h: 0.115,
    locationLabel: 'Archive Floor',
  },
];

/** Returns true if a single weight mass can balance `targetTorque` alone on any notch 1..6 */
export function canSingleWeightSolve(massKg: number, targetTorque: number): boolean {
  for (let notch = 1; notch <= 6; notch++) {
    if (massKg * notch === targetTorque) return true;
  }
  return false;
}

/**
 * Senior Anti-Mirror Check:
 * Returns true if the tray codes contain a superset of the left arm's stamp codes
 * (which would let a player trivially mirror the left notches without computing torque).
 */
export function canMirrorLeftWeights(
  leftWeights: readonly LeftRivetedWeight[],
  trayWeights: readonly RemovableWeightSpec[]
): boolean {
  const leftCounts: Record<string, number> = {};
  for (const lw of leftWeights) {
    const key = lw.stampCode ?? lw.displayLabel;
    leftCounts[key] = (leftCounts[key] ?? 0) + 1;
  }
  const trayCounts: Record<string, number> = {};
  for (const tw of trayWeights) {
    const key = tw.stampCode ?? tw.displayLabel;
    trayCounts[key] = (trayCounts[key] ?? 0) + 1;
  }
  return Object.entries(leftCounts).every(([code, need]) => (trayCounts[code] ?? 0) >= need);
}

function findCounterweightSolution(
  weights: RemovableWeightSpec[],
  targetTorque: number
): Array<{ weightId: string; notch: number }> | null {
  const usedNotches = new Set<number>();
  const placements: Array<{ weightId: string; notch: number }> = [];

  const dfs = (idx: number, sum: number): boolean => {
    if (sum === targetTorque && placements.length > 0) return true;
    if (sum > targetTorque || idx >= weights.length) return false;

    const w = weights[idx];
    for (let notch = 1; notch <= 6; notch++) {
      if (usedNotches.has(notch)) continue;
      if (sum + w.massKg * notch > targetTorque) continue;
      usedNotches.add(notch);
      placements.push({ weightId: w.id, notch });
      if (dfs(idx + 1, sum + w.massKg * notch)) return true;
      placements.pop();
      usedNotches.delete(notch);
    }

    return dfs(idx + 1, sum);
  };

  return dfs(0, 0) ? placements : null;
}

/**
 * Selects exactly 1 starting reference weight that CANNOT solve `leftTorque` alone on notches 1..6,
 * marks it `startsOnShelf: true`, and assigns the remaining 3 weights across the 3 sub-level rooms.
 */
function assignShelfAndRoomWeights(
  rawWeights: Array<{ id: string; massKg: number; displayLabel: string; stampCode?: WeightStampCode }>,
  leftTorque: number,
  rng: () => number
): { trayWeights: RemovableWeightSpec[]; initialWeightId: string } | null {
  const nonSoloIndices = rawWeights
    .map((w, idx) => ({ w, idx }))
    .filter(({ w }) => !canSingleWeightSolve(w.massKg, leftTorque))
    .map(({ idx }) => idx);

  if (nonSoloIndices.length === 0) return null;

  const chosenIdx = pick(nonSoloIndices, rng);
  const shuffledSurfaces = shuffle(ROOM_WEIGHT_SURFACES, rng);
  let surfaceCursor = 0;

  const trayWeights: RemovableWeightSpec[] = rawWeights.map((w, idx) => {
    if (idx === chosenIdx) {
      return {
        ...w,
        startsOnShelf: true,
      };
    }
    const loc = shuffledSurfaces[surfaceCursor % shuffledSurfaces.length];
    surfaceCursor += 1;
    return {
      ...w,
      startsOnShelf: false,
      worldLocation: loc,
    };
  });

  return {
    trayWeights,
    initialWeightId: trayWeights[chosenIdx].id,
  };
}

interface JuniorTorqueTemplate {
  leftMass: number;
  leftNotch: number;
  trayKg: [number, number, number, number];
}

const JUNIOR_TORQUE_TEMPLATES: readonly JuniorTorqueTemplate[] = [
  { leftMass: 12, leftNotch: 3, trayKg: [9, 6, 4, 8] }, // 36 -> 4 or 8 cannot solo-solve
  { leftMass: 10, leftNotch: 3, trayKg: [6, 5, 4, 8] }, // 30 -> 4 or 8 cannot solo-solve
  { leftMass: 8, leftNotch: 4, trayKg: [8, 4, 6, 10] }, // 32 -> 4, 6, 10 cannot solo-solve
  { leftMass: 9, leftNotch: 4, trayKg: [6, 12, 5, 8] }, // 36 -> 5 or 8 cannot solo-solve
  { leftMass: 12, leftNotch: 2, trayKg: [8, 6, 5, 10] }, // 24 -> 5 or 10 cannot solo-solve
  { leftMass: 10, leftNotch: 4, trayKg: [8, 5, 6, 10] }, // 40 -> 5 or 6 cannot solo-solve
];

const SENIOR_STAMP_TABLES: ReadonlyArray<Record<WeightStampCode, number>> = [
  { 'MK-I': 4, 'MK-II': 6, 'MK-III': 9 },
  { 'MK-I': 3, 'MK-II': 5, 'MK-III': 8 },
  { 'MK-I': 5, 'MK-II': 7, 'MK-III': 10 },
  { 'MK-I': 4, 'MK-II': 7, 'MK-III': 11 },
];

/** Senior tray palettes omitting at least one code or duplicate so trivial mirroring is impossible */
const SENIOR_TRAY_POOLS: ReadonlyArray<readonly [WeightStampCode, WeightStampCode, WeightStampCode, WeightStampCode]> = [
  ['MK-I', 'MK-I', 'MK-II', 'MK-II'], // Zero MK-III -> forces real torque math when left uses MK-III
  ['MK-I', 'MK-I', 'MK-II', 'MK-III'], // Single MK-II & MK-III -> blocks left MK-II+MK-II or MK-III+MK-III
  ['MK-I', 'MK-II', 'MK-II', 'MK-III'], // Single MK-I & MK-III -> blocks left MK-I+MK-I or MK-III+MK-III
  ['MK-II', 'MK-II', 'MK-III', 'MK-III'], // Zero MK-I -> forces real torque math when left uses MK-I
  ['MK-I', 'MK-I', 'MK-III', 'MK-III'], // Zero MK-II -> forces real torque math when left uses MK-II
];

function generateCounterweight(
  difficulty: Difficulty,
  rng: () => number
): CounterweightPuzzleConfig {
  if (difficulty === 'junior') {
    const tpl = pick(JUNIOR_TORQUE_TEMPLATES, rng);
    const leftWeights: LeftRivetedWeight[] = [
      {
        id: 'left_1',
        notch: tpl.leftNotch,
        massKg: tpl.leftMass,
        displayLabel: `${tpl.leftMass} kg`,
      },
    ];
    const leftTorque = tpl.leftMass * tpl.leftNotch;
    const rawWeights = shuffle(tpl.trayKg, rng).map((kg, idx) => ({
      id: `cw_${idx + 1}`,
      massKg: kg,
      displayLabel: `${kg} kg`,
    }));

    const assigned = assignShelfAndRoomWeights(rawWeights, leftTorque, rng);
    if (!assigned) {
      throw new Error(`Junior counterweight template has no non-solo initial weight for ${leftTorque}`);
    }

    const sol = findCounterweightSolution(assigned.trayWeights, leftTorque);
    if (!sol) {
      throw new Error(`Junior counterweight template unsolvable for torque ${leftTorque}`);
    }

    return {
      codedWeights: false,
      stampTable: { 'MK-I': 4, 'MK-II': 6, 'MK-III': 9 },
      leftWeights,
      leftTorque,
      trayWeights: assigned.trayWeights,
      initialWeightId: assigned.initialWeightId,
      referenceSolution: sol,
    };
  }

  // Senior: 2 riveted coded weights on left arm + 4 coded weights (strictly ANTI-MIRROR + non-solo initial weight)
  const stampTable = pick(SENIOR_STAMP_TABLES, rng);
  const codes: WeightStampCode[] = ['MK-I', 'MK-II', 'MK-III'];

  for (let attempt = 0; attempt < 120; attempt++) {
    const notches = shuffle([2, 3, 4, 5, 6], rng);
    const n1 = notches[0];
    const n2 = notches[1];
    const c1 = pick(codes, rng);
    const c2 = pick(codes, rng);
    const m1 = stampTable[c1];
    const m2 = stampTable[c2];
    const leftTorque = m1 * n1 + m2 * n2;

    const leftWeights: LeftRivetedWeight[] = [
      {
        id: 'left_1',
        notch: Math.max(n1, n2),
        massKg: n1 > n2 ? m1 : m2,
        displayLabel: n1 > n2 ? c1 : c2,
        stampCode: n1 > n2 ? c1 : c2,
      },
      {
        id: 'left_2',
        notch: Math.min(n1, n2),
        massKg: n1 > n2 ? m2 : m1,
        displayLabel: n1 > n2 ? c2 : c1,
        stampCode: n1 > n2 ? c2 : c1,
      },
    ];

    const pool = pick(SENIOR_TRAY_POOLS, rng);
    const rawWeights = shuffle(pool, rng).map((code, idx) => ({
      id: `cw_${idx + 1}`,
      massKg: stampTable[code],
      displayLabel: code,
      stampCode: code,
    }));

    // Enforce anti-mirror rule strictly: tray CANNOT contain left arm's code multiset
    const probeWeights: RemovableWeightSpec[] = rawWeights.map((w) => ({
      ...w,
      startsOnShelf: false,
    }));
    if (canMirrorLeftWeights(leftWeights, probeWeights)) continue;

    const assigned = assignShelfAndRoomWeights(rawWeights, leftTorque, rng);
    if (!assigned) continue;

    const sol = findCounterweightSolution(assigned.trayWeights, leftTorque);
    if (sol) {
      return {
        codedWeights: true,
        stampTable,
        leftWeights,
        leftTorque,
        trayWeights: assigned.trayWeights,
        initialWeightId: assigned.initialWeightId,
        referenceSolution: sol,
      };
    }
  }

  // Deterministic anti-mirror guaranteed fallback (left: MK-III@4 + MK-I@2 = 44; tray: [MK-I, MK-I, MK-II, MK-II] -> zero MK-III!)
  // Right solution: MK-II(6)@6 + MK-I(4)@2 = 36+8 = 44; initial MK-I(4) cannot reach 44 alone!
  const fallbackTable: Record<WeightStampCode, number> = { 'MK-I': 4, 'MK-II': 6, 'MK-III': 9 };
  const leftWeights: LeftRivetedWeight[] = [
    { id: 'left_1', notch: 4, massKg: 9, displayLabel: 'MK-III', stampCode: 'MK-III' },
    { id: 'left_2', notch: 2, massKg: 4, displayLabel: 'MK-I', stampCode: 'MK-I' },
  ];
  const leftTorque = 44;
  const fallbackRaw = [
    { id: 'cw_1', massKg: 4, displayLabel: 'MK-I', stampCode: 'MK-I' as WeightStampCode },
    { id: 'cw_2', massKg: 6, displayLabel: 'MK-II', stampCode: 'MK-II' as WeightStampCode },
    { id: 'cw_3', massKg: 6, displayLabel: 'MK-II', stampCode: 'MK-II' as WeightStampCode },
    { id: 'cw_4', massKg: 4, displayLabel: 'MK-I', stampCode: 'MK-I' as WeightStampCode },
  ];
  const assigned = assignShelfAndRoomWeights(fallbackRaw, leftTorque, rng)!;
  const sol = findCounterweightSolution(assigned.trayWeights, leftTorque)!;
  return {
    codedWeights: true,
    stampTable: fallbackTable,
    leftWeights,
    leftTorque,
    trayWeights: assigned.trayWeights,
    initialWeightId: assigned.initialWeightId,
    referenceSolution: sol,
  };
}

export function generatePhysicsRunConfig(
  seed: string,
  difficulty: Difficulty
): PhysicsRunConfig {
  const rng = createPrng(`${seed}::${difficulty}::blackout-v2`);
  return {
    seed,
    difficulty,
    breaker: generateBreaker(difficulty, rng),
    fuse: generateFuse(difficulty, rng),
    counterweight: generateCounterweight(difficulty, rng),
  };
}
