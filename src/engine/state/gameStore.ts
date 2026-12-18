import { create } from 'zustand';
import { getCaseById } from '../../cases';
import type { Difficulty, IntensityMode } from '../../cases/types';
import {
  generatePhysicsRunConfig,
  type FuseWiringMode,
  type PhysicsRunConfig,
} from '../../cases/physics-blackout/rngGenerator';

export type ScreenMode = 'lobby' | 'intro' | 'explore';
export type PuzzleId = 'breaker_panel' | 'fuse_console' | 'counterweight_lock';
export type NoiseEventKind = 'breaker_short' | 'fuse_overload' | 'bolt_clang';
export type ThreatPhase =
  | 'calm'
  | 'stalking'
  | 'warning'
  | 'passing'
  | 'jumpscare'
  | 'recovering';

export interface NoiseEventRecord {
  kind: NoiseEventKind;
  elapsedSec: number;
  intensity: number;
}

function detectDebugCoords(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('debug') === 'coords' || params.has('debugCoords');
}

function detectDebugQa(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('debug') === 'qa' || params.has('qa');
}

function generateRunSeed(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

const initialSeed = generateRunSeed();
const initialPhysicsRun = generatePhysicsRunConfig(initialSeed, 'junior');

export interface GameState {
  screen: ScreenMode;
  selectedCaseId: string;
  difficulty: Difficulty;
  intensity: IntensityMode;
  anaglyphEnabled: boolean;
  /** User-calibrated multiplier [0.6 .. 1.4], default 1.0 */
  stereoScale: number;
  flashlightOn: boolean;
  audioMuted: boolean;
  currentRoomId: string;
  roomInitialPan: number;
  activeCloseupId: string | null;
  collectedClueIds: string[];
  fieldNotesOpen: boolean;
  activeNoteId: string | null;
  readableNotesMode: boolean;
  portraitPaused: boolean;
  remainingSec: number;
  runSeed: string;
  physicsRun: PhysicsRunConfig;

  /** Progression & persistent machine state across room transitions / checkpoints */
  solvedPuzzles: Record<PuzzleId, boolean>;
  breakerSwitches: Record<string, boolean>;
  fuseSlots: [string | null, string | null];
  fuseMode: FuseWiringMode;
  counterweightPlacements: Record<string, number>;
  /** Collected counterweight IDs (starts with 1 initial reference weight on shelf; preserved on recovery) */
  collectedWeightIds: string[];
  /** Hidden at game start (no spoilers); reveals once player inspects Counterweight Lock or collects a weight */
  counterweightHudRevealed: boolean;

  /** Noise telemetry & ThreatDirector state */
  noiseEvents: NoiseEventRecord[];
  noiseMeter: number;
  threatPhase: ThreatPhase;
  stalkRoomId: string | null;
  recoveriesCount: number;
  lastRecoveryPenaltySec: number;
  /** Elapsed seconds until which no new flashlight threat can trigger (90s recovery / 115-135s evasion) */
  threatCooldownUntilElapsedSec: number;

  /** Finale & Timeout states */
  escaped: boolean;
  escapedElapsedSec: number | null;
  timedOut: boolean;

  debugCoords: boolean;
  debugQa: boolean;

  setSelectedCase: (caseId: string) => void;
  setDifficulty: (difficulty: Difficulty) => void;
  setIntensity: (intensity: IntensityMode) => void;
  toggleAnaglyph: () => void;
  setAnaglyph: (enabled: boolean) => void;
  setStereoScale: (scale: number) => void;
  toggleFlashlight: () => void;
  setFlashlight: (on: boolean) => void;
  toggleAudioMuted: () => void;
  setPortraitPaused: (paused: boolean) => void;

  startRun: () => void;
  finishIntro: () => void;
  staffReset: () => void;
  tickSecond: () => void;
  setRemainingSec: (sec: number) => void;

  /** ThreatDirector state transitions */
  setThreatPhase: (phase: ThreatPhase) => void;
  setStalkRoomId: (roomId: string | null) => void;
  setEncounterCooldown: (durationSec: number) => void;
  completeCheckpointRecovery: () => void;
  isAttackOnCooldown: () => boolean;
  getCooldownRemainingSec: () => number;

  enterRoom: (roomId: string, arrivalPan?: number) => void;
  openCloseup: (closeupId: string) => void;
  closeCloseup: () => void;
  collectClue: (clueId: string) => void;
  collectWeight: (weightId: string) => void;
  openFieldNotes: (clueId?: string | null) => void;
  closeFieldNotes: () => void;
  selectNote: (clueId: string) => void;
  toggleReadableNotesMode: () => void;

  // Machine interaction actions
  toggleBreakerSwitch: (bayId: string) => void;
  resetBreakerSwitches: () => void;
  setFuseMode: (mode: FuseWiringMode) => void;
  setFuseSlot: (slotIndex: 0 | 1, cartridgeId: string | null) => void;
  clearFuseSlots: () => void;
  placeCounterweight: (weightId: string, notch: number | null) => void;
  markPuzzleSolved: (puzzleId: PuzzleId) => void;
  recordNoise: (kind: NoiseEventKind, intensity?: number) => void;
  resetNoiseMeter: () => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  screen: 'lobby',
  selectedCaseId: 'physics-blackout',
  difficulty: 'junior',
  intensity: 'horror',
  anaglyphEnabled: true,
  stereoScale: 1.0,
  flashlightOn: true,
  audioMuted: false,
  currentRoomId: 'room1_airlock',
  roomInitialPan: 0.5,
  activeCloseupId: null,
  collectedClueIds: [],
  fieldNotesOpen: false,
  activeNoteId: null,
  readableNotesMode: false,
  portraitPaused: false,
  remainingSec: 600,
  runSeed: initialSeed,
  physicsRun: initialPhysicsRun,

  solvedPuzzles: {
    breaker_panel: false,
    fuse_console: false,
    counterweight_lock: false,
  },
  breakerSwitches: {},
  fuseSlots: [null, null],
  fuseMode: 'series',
  counterweightPlacements: {},
  collectedWeightIds: [initialPhysicsRun.counterweight.initialWeightId],
  counterweightHudRevealed: false,

  noiseEvents: [],
  noiseMeter: 0,
  threatPhase: 'calm',
  stalkRoomId: null,
  recoveriesCount: 0,
  lastRecoveryPenaltySec: 0,
  threatCooldownUntilElapsedSec: 0,

  escaped: false,
  escapedElapsedSec: null,
  timedOut: false,

  debugCoords: detectDebugCoords(),
  debugQa: detectDebugQa(),

  setSelectedCase: (selectedCaseId) => {
    const manifest = getCaseById(selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
    set({
      selectedCaseId: manifest.id,
      currentRoomId: manifest.startingRoomId,
      roomInitialPan: startRoom?.initialPan ?? 0.5,
      remainingSec: manifest.durationSec,
    });
  },

  setDifficulty: (difficulty) =>
    set((s) => {
      const nextRun = generatePhysicsRunConfig(s.runSeed, difficulty);
      return {
        difficulty,
        physicsRun: nextRun,
        collectedWeightIds: [nextRun.counterweight.initialWeightId],
      };
    }),

  setIntensity: (intensity) => set({ intensity }),
  toggleAnaglyph: () => set((s) => ({ anaglyphEnabled: !s.anaglyphEnabled })),
  setAnaglyph: (anaglyphEnabled) => set({ anaglyphEnabled }),
  setStereoScale: (stereoScale) =>
    set({ stereoScale: Math.max(0.5, Math.min(1.5, stereoScale)) }),
  toggleFlashlight: () => set((s) => ({ flashlightOn: !s.flashlightOn })),
  setFlashlight: (flashlightOn) => set({ flashlightOn }),
  toggleAudioMuted: () => set((s) => ({ audioMuted: !s.audioMuted })),
  setPortraitPaused: (portraitPaused) => set({ portraitPaused }),

  startRun: () => {
    const state = get();
    const manifest = getCaseById(state.selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
    const nextSeed = generateRunSeed();
    const nextRun = generatePhysicsRunConfig(nextSeed, state.difficulty);
    const hasIntro = Boolean(manifest.intro && manifest.intro.beats.length > 0);
    set({
      screen: hasIntro ? 'intro' : 'explore',
      currentRoomId: manifest.startingRoomId,
      roomInitialPan: startRoom?.initialPan ?? 0.5,
      activeCloseupId: null,
      collectedClueIds: [],
      fieldNotesOpen: false,
      activeNoteId: null,
      remainingSec: manifest.durationSec,
      flashlightOn: true,
      runSeed: nextSeed,
      physicsRun: nextRun,
      solvedPuzzles: {
        breaker_panel: false,
        fuse_console: false,
        counterweight_lock: false,
      },
      breakerSwitches: {},
      fuseSlots: [null, null],
      fuseMode: 'series',
      counterweightPlacements: {},
      collectedWeightIds: [nextRun.counterweight.initialWeightId],
      counterweightHudRevealed: false,
      noiseEvents: [],
      noiseMeter: 0,
      threatPhase: 'calm',
      stalkRoomId: null,
      recoveriesCount: 0,
      lastRecoveryPenaltySec: 0,
      threatCooldownUntilElapsedSec: 0,
      escaped: false,
      escapedElapsedSec: null,
      timedOut: false,
    });
  },

  finishIntro: () => {
    const manifest = getCaseById(get().selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
    set({
      screen: 'explore',
      currentRoomId: manifest.startingRoomId,
      roomInitialPan: startRoom?.initialPan ?? 0.5,
      flashlightOn: true,
      remainingSec: manifest.durationSec,
      threatPhase: 'calm',
    });
  },

  staffReset: () => {
    const state = get();
    const manifest = getCaseById(state.selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
    const nextSeed = generateRunSeed();
    const nextRun = generatePhysicsRunConfig(nextSeed, state.difficulty);
    set({
      screen: 'lobby',
      currentRoomId: manifest.startingRoomId,
      roomInitialPan: startRoom?.initialPan ?? 0.5,
      activeCloseupId: null,
      collectedClueIds: [],
      fieldNotesOpen: false,
      activeNoteId: null,
      readableNotesMode: false,
      remainingSec: manifest.durationSec,
      flashlightOn: true,
      runSeed: nextSeed,
      physicsRun: nextRun,
      solvedPuzzles: {
        breaker_panel: false,
        fuse_console: false,
        counterweight_lock: false,
      },
      breakerSwitches: {},
      fuseSlots: [null, null],
      fuseMode: 'series',
      counterweightPlacements: {},
      collectedWeightIds: [nextRun.counterweight.initialWeightId],
      counterweightHudRevealed: false,
      noiseEvents: [],
      noiseMeter: 0,
      threatPhase: 'calm',
      stalkRoomId: null,
      recoveriesCount: 0,
      lastRecoveryPenaltySec: 0,
      threatCooldownUntilElapsedSec: 0,
      escaped: false,
      escapedElapsedSec: null,
      timedOut: false,
    });
  },

  tickSecond: () => {
    const { screen, remainingSec, portraitPaused, escaped, timedOut } = get();
    if (screen !== 'explore' || portraitPaused || escaped || timedOut) return;
    if (remainingSec <= 1) {
      set({
        remainingSec: 0,
        timedOut: true,
        activeCloseupId: null,
        fieldNotesOpen: false,
        threatPhase: 'calm',
        stalkRoomId: null,
      });
      return;
    }
    set((s) => ({
      remainingSec: Math.max(0, s.remainingSec - 1),
      noiseMeter: Math.max(0, s.noiseMeter - 0.008),
    }));
  },

  setRemainingSec: (sec) => {
    const clamped = Math.max(0, Math.round(sec));
    if (clamped === 0) {
      set({
        remainingSec: 0,
        timedOut: true,
        activeCloseupId: null,
        fieldNotesOpen: false,
        threatPhase: 'calm',
        stalkRoomId: null,
      });
    } else {
      set({ remainingSec: clamped });
    }
  },

  setThreatPhase: (threatPhase) => set({ threatPhase }),
  setStalkRoomId: (stalkRoomId) => set({ stalkRoomId }),

  setEncounterCooldown: (durationSec) => {
    const state = get();
    const manifest = getCaseById(state.selectedCaseId);
    const elapsed = manifest.durationSec - state.remainingSec;
    set({
      threatCooldownUntilElapsedSec: Math.max(
        state.threatCooldownUntilElapsedSec,
        elapsed + Math.max(0, Math.round(durationSec))
      ),
    });
  },

  isAttackOnCooldown: () => {
    const state = get();
    if (state.threatCooldownUntilElapsedSec <= 0) return false;
    const manifest = getCaseById(state.selectedCaseId);
    const elapsed = manifest.durationSec - state.remainingSec;
    return elapsed < state.threatCooldownUntilElapsedSec;
  },

  getCooldownRemainingSec: () => {
    const state = get();
    if (state.threatCooldownUntilElapsedSec <= 0) return 0;
    const manifest = getCaseById(state.selectedCaseId);
    const elapsed = manifest.durationSec - state.remainingSec;
    return Math.max(0, Math.ceil(state.threatCooldownUntilElapsedSec - elapsed));
  },

  completeCheckpointRecovery: () => {
    const state = get();
    const manifest = getCaseById(state.selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
    const penalty = manifest.threat.checkpointPenaltySec[state.difficulty];
    const nextRemaining = Math.max(0, state.remainingSec - penalty);
    const elapsedAfterPenalty = manifest.durationSec - nextRemaining;

    // Preserves solvedPuzzles, partial machine states, collectedClueIds, AND collectedWeightIds 100% intact!
    set({
      remainingSec: nextRemaining,
      timedOut: nextRemaining === 0,
      currentRoomId: manifest.startingRoomId,
      roomInitialPan: startRoom?.initialPan ?? 0.5,
      activeCloseupId: null,
      fieldNotesOpen: false,
      flashlightOn: true,
      noiseMeter: 0,
      threatPhase: 'calm',
      stalkRoomId: null,
      recoveriesCount: state.recoveriesCount + 1,
      lastRecoveryPenaltySec: penalty,
      threatCooldownUntilElapsedSec: elapsedAfterPenalty + manifest.threat.attackCooldownSec,
    });
  },

  enterRoom: (roomId, arrivalPan) => {
    const manifest = getCaseById(get().selectedCaseId);
    const target = manifest.rooms.find((r) => r.id === roomId);
    set({
      currentRoomId: roomId,
      roomInitialPan: arrivalPan ?? target?.initialPan ?? 0.5,
      activeCloseupId: null,
    });
  },

  openCloseup: (closeupId) =>
    set((s) => ({
      activeCloseupId: closeupId,
      fieldNotesOpen: false,
      counterweightHudRevealed:
        closeupId === 'counterweight_lock' ? true : s.counterweightHudRevealed,
    })),

  closeCloseup: () => set({ activeCloseupId: null }),

  collectClue: (clueId) =>
    set((s) => ({
      collectedClueIds: s.collectedClueIds.includes(clueId)
        ? s.collectedClueIds
        : [...s.collectedClueIds, clueId],
      fieldNotesOpen: true,
      activeNoteId: clueId,
    })),

  collectWeight: (weightId) =>
    set((s) => ({
      collectedWeightIds: s.collectedWeightIds.includes(weightId)
        ? s.collectedWeightIds
        : [...s.collectedWeightIds, weightId],
      counterweightHudRevealed: true,
    })),

  openFieldNotes: (clueId) =>
    set((s) => ({
      fieldNotesOpen: true,
      activeNoteId:
        clueId !== undefined
          ? clueId
          : s.activeNoteId ?? s.collectedClueIds[s.collectedClueIds.length - 1] ?? null,
    })),

  closeFieldNotes: () => set({ fieldNotesOpen: false }),
  selectNote: (clueId) => set({ activeNoteId: clueId }),
  toggleReadableNotesMode: () => set((s) => ({ readableNotesMode: !s.readableNotesMode })),

  toggleBreakerSwitch: (bayId) =>
    set((s) => {
      if (s.solvedPuzzles.breaker_panel) return s;
      return {
        breakerSwitches: {
          ...s.breakerSwitches,
          [bayId]: !s.breakerSwitches[bayId],
        },
      };
    }),

  resetBreakerSwitches: () => set({ breakerSwitches: {} }),

  setFuseMode: (fuseMode) =>
    set((s) => (s.solvedPuzzles.fuse_console ? s : { fuseMode })),

  setFuseSlot: (slotIndex, cartridgeId) =>
    set((s) => {
      if (s.solvedPuzzles.fuse_console) return s;
      const next: [string | null, string | null] = [...s.fuseSlots] as [
        string | null,
        string | null,
      ];
      if (cartridgeId !== null) {
        const other: 0 | 1 = slotIndex === 0 ? 1 : 0;
        if (next[other] === cartridgeId) {
          next[other] = null;
        }
      }
      next[slotIndex] = cartridgeId;
      return { fuseSlots: next };
    }),

  clearFuseSlots: () => set({ fuseSlots: [null, null] }),

  placeCounterweight: (weightId, notch) =>
    set((s) => {
      if (s.solvedPuzzles.counterweight_lock) return s;
      if (!s.collectedWeightIds.includes(weightId)) return s;
      const next = { ...s.counterweightPlacements };
      if (notch === null) {
        delete next[weightId];
      } else {
        for (const [k, existingNotch] of Object.entries(next)) {
          if (existingNotch === notch && k !== weightId) {
            delete next[k];
          }
        }
        next[weightId] = Math.max(1, Math.min(6, notch));
      }
      return { counterweightPlacements: next };
    }),

  markPuzzleSolved: (puzzleId) =>
    set((s) => {
      const nextSolved = { ...s.solvedPuzzles, [puzzleId]: true };
      const manifest = getCaseById(s.selectedCaseId);
      const isEscaped = puzzleId === 'counterweight_lock' || s.escaped;
      return {
        solvedPuzzles: nextSolved,
        escaped: isEscaped,
        escapedElapsedSec:
          isEscaped && s.escapedElapsedSec === null
            ? manifest.durationSec - s.remainingSec
            : s.escapedElapsedSec,
        threatPhase: isEscaped ? 'calm' : s.threatPhase,
        stalkRoomId: isEscaped ? null : s.stalkRoomId,
        activeCloseupId: isEscaped ? null : s.activeCloseupId,
        fieldNotesOpen: isEscaped ? false : s.fieldNotesOpen,
      };
    }),

  recordNoise: (kind, intensity = 0.3) =>
    set((s) => {
      const manifest = getCaseById(s.selectedCaseId);
      const elapsedSec = manifest.durationSec - s.remainingSec;
      return {
        noiseEvents: [...s.noiseEvents, { kind, elapsedSec, intensity }],
        noiseMeter: Math.min(1, s.noiseMeter + intensity),
      };
    }),

  resetNoiseMeter: () => set({ noiseMeter: 0 }),
}));
