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
  startRun: () => void;
  staffReset: () => void;
  tickSecond: () => void;
  applyCheckpointPenalty: () => void;
  setCurrentRoom: (roomId: string) => void;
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
  remainingSec: 600,
  runSeed: generateRunSeed(),
  lastAttackElapsedSec: null,
  debugCoords: detectDebugCoords(),

  setSelectedCase: (selectedCaseId) => {
    const manifest = getCaseById(selectedCaseId);
    set({
      selectedCaseId: manifest.id,
      currentRoomId: manifest.startingRoomId,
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

  startRun: () => {
    const manifest = getCaseById(get().selectedCaseId);
    set({
      screen: 'explore',
      currentRoomId: manifest.startingRoomId,
      remainingSec: manifest.durationSec,
      flashlightOn: true,
      runSeed: generateRunSeed(),
      lastAttackElapsedSec: null,
    });
  },

  staffReset: () => {
    const manifest = getCaseById(get().selectedCaseId);
    set({
      screen: 'lobby',
      currentRoomId: manifest.startingRoomId,
      remainingSec: manifest.durationSec,
      flashlightOn: true,
      runSeed: generateRunSeed(),
      lastAttackElapsedSec: null,
    });
  },

  tickSecond: () => {
    const { screen, remainingSec } = get();
    if (screen !== 'explore' || remainingSec <= 0) return;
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

  setCurrentRoom: (currentRoomId) => set({ currentRoomId }),
}));
