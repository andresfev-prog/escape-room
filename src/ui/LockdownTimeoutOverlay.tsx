import { useEffect } from 'preact/hooks';
import type { CaseManifest } from '../cases/types';
import { useGameStore } from '../engine/state/gameStore';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';

interface LockdownTimeoutOverlayProps {
  activeCase: CaseManifest;
}

/**
 * Definitive 00:00 Lockdown Timeout Screen.
 * Triggers from any view (room, machine close-up, or Field Notes) with grid-shutdown audio
 * and displays restored systems progress, collected notes, and Return to Lobby button.
 */
export function LockdownTimeoutOverlay({ activeCase }: LockdownTimeoutOverlayProps) {
  const {
    difficulty,
    intensity,
    solvedPuzzles,
    collectedClueIds,
    recoveriesCount,
    runSeed,
    staffReset,
  } = useGameStore();

  useEffect(() => {
    audioEngine.stopAmbient();
    audioEngine.play('lockdown_seal');
  }, []);

  const solvedCount = [
    solvedPuzzles.breaker_panel,
    solvedPuzzles.fuse_console,
    solvedPuzzles.counterweight_lock,
  ].filter(Boolean).length;

  const availableCluesCount = activeCase.clues.filter(
    (c) => !c.difficultyOnly || c.difficultyOnly === difficulty
  ).length;

  return (
    <div
      className="lockdown-timeout-overlay"
      data-ending-screen="timeout"
      role="alertdialog"
      aria-modal="true"
      aria-label="Lockdown complete — time expired"
    >
      <div className="lockdown-card">
        <p className="lockdown-eyebrow">00:00 // SUB-LEVEL B4 PERMANENT SEAL</p>
        <h1>LOCKDOWN COMPLETE — POWER LOST</h1>
        <p className="lockdown-sub">
          Emergency reserve power exhausted. All containment bulkheads have locked down.
        </p>

        <dl className="summary-metrics-grid">
          <div className="summary-metric">
            <dt>SYSTEMS RESTORED</dt>
            <dd>{solvedCount} / 3</dd>
          </div>
          <div className="summary-metric">
            <dt>FIELD NOTES</dt>
            <dd>
              {collectedClueIds.length} / {availableCluesCount}
            </dd>
          </div>
          <div className="summary-metric">
            <dt>MODE</dt>
            <dd>
              {difficulty.toUpperCase()} · {intensity.toUpperCase()}
            </dd>
          </div>
          <div className="summary-metric">
            <dt>RECOVERIES</dt>
            <dd>{recoveriesCount}</dd>
          </div>
          <div className="summary-metric">
            <dt>SESSION SEED</dt>
            <dd>{runSeed}</dd>
          </div>
        </dl>

        <button
          type="button"
          className="btn-enter-sublevel"
          onClick={() => {
            audioEngine.play('click_metal');
            staffReset();
          }}
        >
          RETURN TO LOBBY →
        </button>
      </div>
    </div>
  );
}
