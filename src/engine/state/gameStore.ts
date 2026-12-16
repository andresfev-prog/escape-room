import { create } from 'zustand';
import { getCaseById } from '../../cases';
import type { Difficulty, IntensityMode } from '../../cases/types';
import {
  generatePhysicsRunConfig,
  type FuseWiringMode,
  type PhysicsRunConfig,
} from '../../cases/physics-blackout/rngGenerator';

export type ScreenMode = 'lobby' | 'explore';
export type PuzzleId = 'breaker_panel' | 'fuse_console' | 'counterweight_lock';
export type NoiseEventKind = 'breaker_short' | 'fuse_overload' | 'bolt_clang';

export interface NoiseEventRecord {
  kind: NoiseEventKind;
  elapsedSec: number;
  intensity: number; // 0..1 contribution ready for ThreatDirector (Hito 4)
}

function detectDebugCoords(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('debug') === 'coords' || params.has('debugCoords');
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

  /** Noise telemetry emitted by loud mistakes for Hito 4 ThreatDirector */
  noiseEvents: NoiseEventRecord[];
  noiseMeter: number;

  /** Escaped finale state (emitted when Counterweight Lock unlocks blast door) */
  escaped: boolean;
  escapedElapsedSec: number | null;

  /** Elapsed seconds when last enemy attack occurred, used for 90s minimum cooldown */
  lastAttackElapsedSec: number | null;
  debugCoords: boolean;

  setSelectedCase: (caseId: string) => void;
  setDifficulty: (difficulty: Difficulty) => void;
  setIntensity: (intensity: IntensityMode) => void;
  toggleAnaglyph: () => void;
  setAnaglyph: (enabled: boolean) => void;
  setStereoScale: (scale: number) => void;
  toggleFlashlight: () => void;
  toggleAudioMuted: () => void;
  setPortraitPaused: (paused: boolean) => void;

  startRun: () => void;
  staffReset: () => void;
  tickSecond: () => void;
  applyCheckpointPenalty: () => void;

  enterRoom: (roomId: string, arrivalPan?: number) => void;
  openCloseup: (closeupId: string) => void;
  closeCloseup: () => void;
  collectClue: (clueId: string) => void;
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
  physicsRun: generatePhysicsRunConfig(initialSeed, 'junior'),

  solvedPuzzles: {
    breaker_panel: false,
    fuse_console: false,
    counterweight_lock: false,
  },
  breakerSwitches: {},
  fuseSlots: [null, null],
  fuseMode: 'series',
  counterweightPlacements: {},

  noiseEvents: [],
  noiseMeter: 0,
  escaped: false,
  escapedElapsedSec: null,
  lastAttackElapsedSec: null,
  debugCoords: detectDebugCoords(),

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
    set((s) => ({
      difficulty,
      physicsRun: generatePhysicsRunConfig(s.runSeed, difficulty),
    })),

  setIntensity: (intensity) => set({ intensity }),
  toggleAnaglyph: () => set((s) => ({ anaglyphEnabled: !s.anaglyphEnabled })),
  setAnaglyph: (anaglyphEnabled) => set({ anaglyphEnabled }),
  setStereoScale: (stereoScale) =>
    set({ stereoScale: Math.max(0.5, Math.min(1.5, stereoScale)) }),
  toggleFlashlight: () => set((s) => ({ flashlightOn: !s.flashlightOn })),
  toggleAudioMuted: () => set((s) => ({ audioMuted: !s.audioMuted })),
  setPortraitPaused: (portraitPaused) => set({ portraitPaused }),

  startRun: () => {
    const state = get();
    const manifest = getCaseById(state.selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
    const nextSeed = generateRunSeed();
    set({
      screen: 'explore',
      currentRoomId: manifest.startingRoomId,
      roomInitialPan: startRoom?.initialPan ?? 0.5,
      activeCloseupId: null,
      collectedClueIds: [],
      fieldNotesOpen: false,
      activeNoteId: null,
      remainingSec: manifest.durationSec,
      flashlightOn: true,
      runSeed: nextSeed,
      physicsRun: generatePhysicsRunConfig(nextSeed, state.difficulty),
      solvedPuzzles: {
        breaker_panel: false,
        fuse_console: false,
        counterweight_lock: false,
      },
      breakerSwitches: {},
      fuseSlots: [null, null],
      fuseMode: 'series',
      counterweightPlacements: {},
      noiseEvents: [],
      noiseMeter: 0,
      escaped: false,
      escapedElapsedSec: null,
      lastAttackElapsedSec: null,
    });
  },

  staffReset: () => {
    const state = get();
    const manifest = getCaseById(state.selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
    const nextSeed = generateRunSeed();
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
      physicsRun: generatePhysicsRunConfig(nextSeed, state.difficulty),
      solvedPuzzles: {
        breaker_panel: false,
        fuse_console: false,
        counterweight_lock: false,
      },
      breakerSwitches: {},
      fuseSlots: [null, null],
      fuseMode: 'series',
      counterweightPlacements: {},
      noiseEvents: [],
      noiseMeter: 0,
      escaped: false,
      escapedElapsedSec: null,
      lastAttackElapsedSec: null,
    });
  },

  tickSecond: () => {
    const { screen, remainingSec, portraitPaused, escaped } = get();
    if (screen !== 'explore' || remainingSec <= 0 || portraitPaused || escaped) return;
    set((s) => ({
      remainingSec: Math.max(0, s.remainingSec - 1),
      noiseMeter: Math.max(0, s.noiseMeter - 0.012),
    }));
  },

  applyCheckpointPenalty: () => {
    const state = get();
    const manifest = getCaseById(state.selectedCaseId);
    const elapsed = manifest.durationSec - state.remainingSec;
    if (
      state.lastAttackElapsedSec !== null &&
      elapsed - state.lastAttackElapsedSec < manifest.threat.attackCooldownSec
    ) {
      return;
    }
    const penalty = manifest.threat.checkpointPenaltySec[state.difficulty];
    set({
      remainingSec: Math.max(0, state.remainingSec - penalty),
      lastAttackElapsedSec: elapsed,
      noiseMeter: 0,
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

  openCloseup: (closeupId) => set({ activeCloseupId: closeupId, fieldNotesOpen: false }),
  closeCloseup: () => set({ activeCloseupId: null }),

  collectClue: (clueId) =>
    set((s) => ({
      collectedClueIds: s.collectedClueIds.includes(clueId)
        ? s.collectedClueIds
        : [...s.collectedClueIds, clueId],
      fieldNotesOpen: true,
      activeNoteId: clueId,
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
      // Prevent duplicating same cartridge in both slots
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
      const next = { ...s.counterweightPlacements };
      if (notch === null) {
        delete next[weightId];
      } else {
        // One weight per notch: if another weight already hangs at `notch`, return it to shelf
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
      };
    }),

  recordNoise: (kind, intensity = 0.28) =>
    set((s) => {
      const manifest = getCaseById(s.selectedCaseId);
      const elapsedSec = manifest.durationSec - s.remainingSec;
      return {
        noiseEvents: [...s.noiseEvents, { kind, elapsedSec, intensity }],
        noiseMeter: Math.min(1, s.noiseMeter + intensity),
      };
    }),
}));
