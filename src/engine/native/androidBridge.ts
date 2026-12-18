import { useEffect } from 'preact/hooks';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { useGameStore } from '../state/gameStore';
import { audioEngine } from '../audio/OfflineAudioEngine';

/** Returns true strictly when packaged inside the native Capacitor Android/iOS shell */
export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * School Tablet Kiosk Back-Button Guard:
 * Intercepts Android's hardware/gesture Back button so students NEVER exit the app accidentally.
 * - Closes 3D & SETUP modal if open
 * - Closes Field Notes binder if open
 * - Steps back out of a machine close-up (← STEP BACK) if open
 * - Ignores Back in room exploration, cinematics, endings, or Lobby
 */
export function useAndroidBackButton(): void {
  useEffect(() => {
    if (!isNativePlatform()) return;

    let removed = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    void CapacitorApp.addListener('backButton', () => {
      const state = useGameStore.getState();

      if (state.setupModalOpen) {
        audioEngine.play('click_metal');
        state.setSetupModalOpen(false);
        return;
      }

      if (state.fieldNotesOpen) {
        audioEngine.play('paper_pickup');
        state.closeFieldNotes();
        return;
      }

      if (state.activeCloseupId !== null && state.defeatCause === null && !state.escaped) {
        audioEngine.play('click_metal');
        state.closeCloseup();
        return;
      }

      // Intentionally swallow Back everywhere else (Lobby, Intro, Explore, Endings)
    }).then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        listenerHandle = handle;
      }
    });

    return () => {
      removed = true;
      if (listenerHandle) {
        void listenerHandle.remove();
      }
    };
  }, []);
}
