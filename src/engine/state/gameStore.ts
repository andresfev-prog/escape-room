import { create } from 'zustand';
import { getCaseById } from '../../cases';
import type { Difficulty, IntensityMode } from '../../cases/types';

export type ScreenMode = 'lobby' | 'explore';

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
  runSeed: generateRunSeed(),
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

  setDifficulty: (difficulty) => set({ difficulty }),
  setIntensity: (intensity) => set({ intensity }),
  toggleAnaglyph: () => set((s) => ({ anaglyphEnabled: !s.anaglyphEnabled })),
  setAnaglyph: (anaglyphEnabled) => set({ anaglyphEnabled }),
  setStereoScale: (stereoScale) =>
    set({ stereoScale: Math.max(0.5, Math.min(1.5, stereoScale)) }),
  toggleFlashlight: () => set((s) => ({ flashlightOn: !s.flashlightOn })),
  toggleAudioMuted: () => set((s) => ({ audioMuted: !s.audioMuted })),
  setPortraitPaused: (portraitPaused) => set({ portraitPaused }),

  startRun: () => {
    const manifest = getCaseById(get().selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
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
      runSeed: generateRunSeed(),
      lastAttackElapsedSec: null,
    });
  },

  staffReset: () => {
    const manifest = getCaseById(get().selectedCaseId);
    const startRoom = manifest.rooms.find((r) => r.id === manifest.startingRoomId);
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
      runSeed: generateRunSeed(),
      lastAttackElapsedSec: null,
    });
  },

  tickSecond: () => {
    const { screen, remainingSec, portraitPaused } = get();
    if (screen !== 'explore' || remainingSec <= 0 || portraitPaused) return;
    set({ remainingSec: Math.max(0, remainingSec - 1) });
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
}));
