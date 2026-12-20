import { create } from 'zustand';
import { getCaseById } from '../../cases';
import type { CaseManifest, Difficulty, IntensityMode } from '../../cases/types';
import {
  generatePhysicsRunConfig,
  type FuseWiringMode,
  type PhysicsRunConfig,
} from '../../cases/physics-blackout/rngGenerator';
import {
  generateBiologyRunConfig,
  type BiologyRunConfig,
} from '../../cases/biology-outbreak/rngGenerator';

export type ScreenMode = 'lobby' | 'intro' | 'explore';
export type PuzzleId = string;
export type NoiseEventKind =
  | 'breaker_short'
  | 'fuse_overload'
  | 'bolt_clang'
  | 'bio_contaminant'
  | 'bio_sequence_error'
  | 'bio_antibiotic_error'
  | 'bio_purge_blocked';
export type ThreatPhase = 'calm' | 'stalking' | 'warning' | 'passing';
export type DefeatCause = 'timeout' | 'caught';
export type BioStorageRoom = 'wetlab' | 'genetics' | 'microlab';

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

function buildInitialSolvedPuzzles(manifest: CaseManifest): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const cu of manifest.closeups) {
    out[cu.id] = false;
  }
  return out;
}

const initialSeed = generateRunSeed();
const initialPhysicsRun = generatePhysicsRunConfig(initialSeed, 'junior');
const initialBiologyRun = generateBiologyRunConfig(initialSeed, 'junior');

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
  setupModalOpen: boolean;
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
  biologyRun: BiologyRunConfig;

  /** Progression & persistent machine state across room transitions */
  solvedPuzzles: Record<string, boolean>;
  breakerSwitches: Record<string, boolean>;
  fuseSlots: [string | null, string | null];
  fuseMode: FuseWiringMode;
  counterweightPlacements: Record<string, number>;
  /** Collected counterweight IDs (starts with 1 initial reference weight on shelf) */
  collectedWeightIds: string[];
  /** Hidden at game start (no spoilers); reveals once player inspects Counterweight Lock or collects a weight */
  counterweightHudRevealed: boolean;

  /** Phase 2 Biology isolated gameplay state */
  bioPpeEquipped: boolean;
  bioStorageCollected: Record<BioStorageRoom, boolean>;
  bioOsmosisWells: [string | null, string | null];
  bioDnaSlots: Array<string | null>;
  bioAntibioticPorts: [string | null, string | null];
  bioCanisterSynthesized: boolean;
  bioCanisterDocked: boolean;
  bioVentPurged: boolean;

  /** Noise telemetry & ThreatDirector state */
  noiseEvents: NoiseEventRecord[];
  noiseMeter: number;
  threatPhase: ThreatPhase;
  stalkRoomId: string | null;
  /** Elapsed seconds until which no new flashlight threat can trigger (115-135s post-evasion cooldown) */
  threatCooldownUntilElapsedSec: number;

  /** Finale & Unified Defeat states */
  escaped: boolean;
  escapedElapsedSec: number | null;
  defeatCause: DefeatCause | null;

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
  setSetupModalOpen: (open: boolean) => void;
  setPortraitPaused: (paused: boolean) => void;

  startRun: () => void;
  finishIntro: () => void;
  staffReset: () => void;
  tickSecond: () => void;
  setRemainingSec: (sec: number) => void;

  /** ThreatDirector & Defeat transitions */
  setThreatPhase: (phase: ThreatPhase) => void;
  setStalkRoomId: (roomId: string | null) => void;
  setEncounterCooldown: (durationSec: number) => void;
  triggerDefeat: (cause: DefeatCause) => void;
  triggerEscape: () => void;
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

  // Phase 1 Physics machine interaction actions
  toggleBreakerSwitch: (bayId: string) => void;
  resetBreakerSwitches: () => void;
  setFuseMode: (mode: FuseWiringMode) => void;
  setFuseSlot: (slotIndex: 0 | 1, cartridgeId: string | null) => void;
  clearFuseSlots: () => void;
  placeCounterweight: (weightId: string, notch: number | null) => void;

  // Phase 2 Biology interaction actions
  equipBioPpe: () => void;
  collectBioStorage: (room: BioStorageRoom) => void;
  setBioOsmosisWell: (wellIndex: 0 | 1, vialId: string | null) => void;
  setBioDnaSlot: (slotIndex: number, cartridgeId: string | null) => void;
  clearBioDnaSlots: () => void;
  setBioAntibioticPort: (portIndex: 0 | 1, abxId: string | null) => void;
  dockBioCanister: () => void;
  completeBioVentPurge: () => void;

  markPuzzleSolved: (puzzleId: PuzzleId) => void;
  recordNoise: (kind: NoiseEventKind, intensity?: number) => void;
  resetNoiseMeter: () => void;
}

const DEFAULT_BIO_STATE = {
  bioPpeEquipped: false,
  bioStorageCollected: {
    wetlab: false,
    genetics: false,
    microlab: false,
  } as Record<BioStorageRoom, boolean>,
  bioOsmosisWells: [null, null] as [string | null, string | null],
  bioDnaSlots: [null, null, null, null, null, null] as Array<string | null>,
  bioAntibioticPorts: [null, null] as [string | null, string | null],
  bioCanisterSynthesized: false,
  bioCanisterDocked: false,
  bioVentPurged: false,
};

export const useGameStore = create<GameState>((set, get) => ({
  screen: 'lobby',
  selectedCaseId: 'physics-blackout',
  difficulty: 'junior',
  intensity: 'horror',
  anaglyphEnabled: true,
  stereoScale: 1.0,
  flashlightOn: true,
  audioMuted: false,
  setupModalOpen: false,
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
  biologyRun: initialBiologyRun,

  solvedPuzzles: buildInitialSolvedPuzzles(getCaseById('physics-blackout')),
  breakerSwitches: {},
  fuseSlots: [null, null],
  fuseMode: 'series',
  counterweightPlacements: {},
  collectedWeightIds: [initialPhysicsRun.counterweight.initialWeightId],
  counterweightHudRevealed: false,

  ...DEFAULT_BIO_STATE,

  noiseEvents: [],
  noiseMeter: 0,
  threatPhase: 'calm',
  stalkRoomId: null,
  threatCooldownUntilElapsedSec: 0,

  escaped: false,
  escapedElapsedSec: null,
  defeatCause: null,

  debugCoords: detectDebugCoords(),
  debugQa: detectDebugQa(),

  setSelectedCase: (selectedCaseId) => {
    const state = get();
    const manifest = getCaseById(selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
    set({
      selectedCaseId: manifest.id,
      currentRoomId: manifest.startingRoomId,
      roomInitialPan: startRoom?.initialPan ?? 0.5,
      remainingSec: manifest.durationSec,
      solvedPuzzles: buildInitialSolvedPuzzles(manifest),
      physicsRun: generatePhysicsRunConfig(state.runSeed, state.difficulty),
      biologyRun: generateBiologyRunConfig(state.runSeed, state.difficulty),
    });
  },

  setDifficulty: (difficulty) =>
    set((s) => {
      const nextPhysics = generatePhysicsRunConfig(s.runSeed, difficulty);
      const nextBio = generateBiologyRunConfig(s.runSeed, difficulty);
      return {
        difficulty,
        physicsRun: nextPhysics,
        biologyRun: nextBio,
        collectedWeightIds: [nextPhysics.counterweight.initialWeightId],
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
  setSetupModalOpen: (setupModalOpen) => set({ setupModalOpen }),
  setPortraitPaused: (portraitPaused) => set({ portraitPaused }),

  startRun: () => {
    const state = get();
    const manifest = getCaseById(state.selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
    const nextSeed = generateRunSeed();
    const nextPhysics = generatePhysicsRunConfig(nextSeed, state.difficulty);
    const nextBio = generateBiologyRunConfig(nextSeed, state.difficulty);
    const hasIntro = Boolean(manifest.intro && manifest.intro.beats.length > 0);
    set({
      screen: hasIntro ? 'intro' : 'explore',
      setupModalOpen: false,
      currentRoomId: manifest.startingRoomId,
      roomInitialPan: startRoom?.initialPan ?? 0.5,
      activeCloseupId: null,
      collectedClueIds: [],
      fieldNotesOpen: false,
      activeNoteId: null,
      remainingSec: manifest.durationSec,
      flashlightOn: true,
      runSeed: nextSeed,
      physicsRun: nextPhysics,
      biologyRun: nextBio,
      solvedPuzzles: buildInitialSolvedPuzzles(manifest),
      breakerSwitches: {},
      fuseSlots: [null, null],
      fuseMode: 'series',
      counterweightPlacements: {},
      collectedWeightIds: [nextPhysics.counterweight.initialWeightId],
      counterweightHudRevealed: false,
      ...DEFAULT_BIO_STATE,
      bioStorageCollected: { wetlab: false, genetics: false, microlab: false },
      bioOsmosisWells: [null, null],
      bioDnaSlots: [null, null, null, null, null, null],
      bioAntibioticPorts: [null, null],
      noiseEvents: [],
      noiseMeter: 0,
      threatPhase: 'calm',
      stalkRoomId: null,
      threatCooldownUntilElapsedSec: 0,
      escaped: false,
      escapedElapsedSec: null,
      defeatCause: null,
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
      defeatCause: null,
    });
  },

  staffReset: () => {
    const state = get();
    const manifest = getCaseById(state.selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
    const nextSeed = generateRunSeed();
    const nextPhysics = generatePhysicsRunConfig(nextSeed, state.difficulty);
    const nextBio = generateBiologyRunConfig(nextSeed, state.difficulty);
    set({
      screen: 'lobby',
      setupModalOpen: false,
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
      physicsRun: nextPhysics,
      biologyRun: nextBio,
      solvedPuzzles: buildInitialSolvedPuzzles(manifest),
      breakerSwitches: {},
      fuseSlots: [null, null],
      fuseMode: 'series',
      counterweightPlacements: {},
      collectedWeightIds: [nextPhysics.counterweight.initialWeightId],
      counterweightHudRevealed: false,
      ...DEFAULT_BIO_STATE,
      bioStorageCollected: { wetlab: false, genetics: false, microlab: false },
      bioOsmosisWells: [null, null],
      bioDnaSlots: [null, null, null, null, null, null],
      bioAntibioticPorts: [null, null],
      noiseEvents: [],
      noiseMeter: 0,
      threatPhase: 'calm',
      stalkRoomId: null,
      threatCooldownUntilElapsedSec: 0,
      escaped: false,
      escapedElapsedSec: null,
      defeatCause: null,
    });
  },

  tickSecond: () => {
    const { screen, remainingSec, portraitPaused, escaped, defeatCause } = get();
    if (screen !== 'explore' || portraitPaused || escaped || defeatCause !== null) return;
    if (remainingSec <= 1) {
      get().triggerDefeat('timeout');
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
      get().triggerDefeat('timeout');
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

  triggerDefeat: (cause) =>
    set((s) => {
      if (s.escaped || s.defeatCause !== null) return s;
      return {
        defeatCause: cause,
        remainingSec: cause === 'timeout' ? 0 : s.remainingSec,
        activeCloseupId: null,
        fieldNotesOpen: false,
        flashlightOn: false,
        threatPhase: 'calm',
        stalkRoomId: null,
      };
    }),

  triggerEscape: () =>
    set((s) => {
      if (s.escaped || s.defeatCause !== null) return s;
      const manifest = getCaseById(s.selectedCaseId);
      return {
        escaped: true,
        escapedElapsedSec:
          s.escapedElapsedSec === null ? manifest.durationSec - s.remainingSec : s.escapedElapsedSec,
        threatPhase: 'calm',
        stalkRoomId: null,
        activeCloseupId: null,
        fieldNotesOpen: false,
      };
    }),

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
        s.selectedCaseId === 'physics-blackout' && closeupId === 'counterweight_lock'
          ? true
          : s.counterweightHudRevealed,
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

  // Phase 1 Physics actions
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

  // Phase 2 Biology actions
  equipBioPpe: () => set({ bioPpeEquipped: true }),

  collectBioStorage: (room) =>
    set((s) => ({
      bioStorageCollected: {
        ...s.bioStorageCollected,
        [room]: true,
      },
    })),

  setBioOsmosisWell: (wellIndex, vialId) =>
    set((s) => {
      if (s.solvedPuzzles.osmosis_stabilizer) return s;
      const next: [string | null, string | null] = [...s.bioOsmosisWells] as [
        string | null,
        string | null,
      ];
      if (vialId !== null) {
        const other: 0 | 1 = wellIndex === 0 ? 1 : 0;
        if (next[other] === vialId) next[other] = null;
      }
      next[wellIndex] = vialId;
      return { bioOsmosisWells: next };
    }),

  setBioDnaSlot: (slotIndex, cartridgeId) =>
    set((s) => {
      if (s.solvedPuzzles.dna_sequencer) return s;
      if (slotIndex < 0 || slotIndex >= 6) return s;
      const next = [...s.bioDnaSlots];
      if (cartridgeId !== null) {
        const prevIdx = next.indexOf(cartridgeId);
        if (prevIdx !== -1) next[prevIdx] = null;
      }
      next[slotIndex] = cartridgeId;
      return { bioDnaSlots: next };
    }),

  clearBioDnaSlots: () => set({ bioDnaSlots: [null, null, null, null, null, null] }),

  setBioAntibioticPort: (portIndex, abxId) =>
    set((s) => {
      if (s.solvedPuzzles.antibiotic_analyzer) return s;
      const next: [string | null, string | null] = [...s.bioAntibioticPorts] as [
        string | null,
        string | null,
      ];
      if (abxId !== null) {
        const other: 0 | 1 = portIndex === 0 ? 1 : 0;
        if (next[other] === abxId) next[other] = null;
      }
      next[portIndex] = abxId;
      return { bioAntibioticPorts: next };
    }),

  dockBioCanister: () =>
    set((s) => (s.bioCanisterSynthesized ? { bioCanisterDocked: true } : s)),

  completeBioVentPurge: () =>
    set((s) => ({
      solvedPuzzles: { ...s.solvedPuzzles, vent_purge_console: true },
      bioVentPurged: true,
      threatPhase: 'calm',
      stalkRoomId: null,
    })),

  markPuzzleSolved: (puzzleId) =>
    set((s) => {
      const nextSolved = { ...s.solvedPuzzles, [puzzleId]: true };
      const manifest = getCaseById(s.selectedCaseId);
      const finalId =
        manifest.finalPuzzleId ??
        (s.selectedCaseId === 'physics-blackout' ? 'counterweight_lock' : undefined);
      const isEscaped = (Boolean(finalId) && puzzleId === finalId) || s.escaped;
      return {
        solvedPuzzles: nextSolved,
        bioCanisterSynthesized:
          puzzleId === 'antibiotic_analyzer' ? true : s.bioCanisterSynthesized,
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
