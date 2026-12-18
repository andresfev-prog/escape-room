import { useEffect, useState } from 'preact/hooks';
import type { CaseManifest } from '../cases/types';
import { useGameStore } from '../engine/state/gameStore';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';

interface EndingEscapeOverlayProps {
  activeCase: CaseManifest;
}

const SUMMARY_DELAY_MS = 4500;

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Victory Escape Cinematic & Mission Summary Card:
 * Plays cold pneumatic decompression flash -> slow 3D Dubois zoom into `ending_escape_rgb/depth.webp`
 * toward the floodlit staircase -> reveals Mission Summary Card after ~4.5 s.
 */
export function EndingEscapeOverlay({ activeCase }: EndingEscapeOverlayProps) {
  const {
    difficulty,
    intensity,
    anaglyphEnabled,
    stereoScale,
    collectedClueIds,
    recoveriesCount,
    escapedElapsedSec,
    runSeed,
    toggleAnaglyph,
    staffReset,
  } = useGameStore();

  const [elapsedMs, setElapsedMs] = useState(0);
  const [showSummary, setShowSummary] = useState(false);

  const fallbackRoom =
    activeCase.rooms.find((r) => r.id === activeCase.startingRoomId) ?? activeCase.rooms[0];
  const endingScene = activeCase.endingScene ?? fallbackRoom.scene;
  const caption =
    activeCase.endingCaption ?? 'Blast door unlocked. You escaped Sub-Level B4.';

  const availableCluesCount = activeCase.clues.filter(
    (c) => !c.difficultyOnly || c.difficultyOnly === difficulty
  ).length;

  useEffect(() => {
    audioEngine.stopAmbient();
    audioEngine.stopIntroMusic(0.05);
    audioEngine.stopThreatCues();

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const dt = now - startTs;
      setElapsedMs(dt);
      if (dt >= SUMMARY_DELAY_MS) {
        setShowSummary(true);
      }
      if (dt < 12000) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const zoomProgress = Math.min(1, elapsedMs / 7500);
  const smoothZoom = 1.0 + zoomProgress * 0.19;
  const flashOpacity = elapsedMs < 620 ? Math.max(0, 1 - elapsedMs / 620) * 0.82 : 0;

  return (
    <div
      className="ending-escape-root"
      data-ending-screen="escaped"
      role="dialog"
      aria-modal="true"
      aria-label="Escape sequence and mission summary"
    >
      <WebGL2AnaglyphCanvas
        scene={endingScene}
        fitMode="cover"
        anaglyphEnabled={anaglyphEnabled}
        stereoScale={stereoScale}
        flashlightOn={true}
        ambientLevel={0.62}
        lightRadius={0.95}
        dustAmount={0.55}
        zoom={smoothZoom}
        zoomFocus={[0.5, 0.44]}
        pannable={false}
        interactiveLight={false}
      />

      {/* Cold decompression light flash */}
      {flashOpacity > 0.01 && (
        <div
          className="ending-cold-flash"
          style={{ opacity: flashOpacity.toFixed(3) }}
          aria-hidden="true"
        />
      )}

      <header className="intro-top-bar">
        <div className="intro-clock-standby">
          <span className="status-dot status-dot-safe" aria-hidden="true" />
          <span>SECTOR B4-01 // CONTAINMENT CLEARED</span>
        </div>
        <button
          type="button"
          className={`hud-btn ${anaglyphEnabled ? 'is-lit' : ''}`}
          aria-pressed={anaglyphEnabled}
          onClick={() => {
            audioEngine.play('click_metal');
            toggleAnaglyph();
          }}
        >
          3D: {anaglyphEnabled ? 'ON' : 'OFF'}
        </button>
      </header>

      {!showSummary ? (
        <footer className="intro-caption-dock" aria-live="polite">
          <p className="intro-caption-text">{caption}</p>
        </footer>
      ) : (
        <div className="ending-summary-backdrop">
          <div className="ending-summary-card" data-mission-summary="visible">
            <p className="escape-eyebrow">SUB-LEVEL B4 // MISSION COMPLETE</p>
            <h1>ESCAPED IN {formatElapsed(escapedElapsedSec ?? 0)}</h1>
            <p className="ending-summary-sub">{caption}</p>

            <dl className="summary-metrics-grid">
              <div className="summary-metric">
                <dt>DIFFICULTY</dt>
                <dd>{difficulty === 'junior' ? 'JUNIOR (6–9)' : 'SENIOR (10–12)'}</dd>
              </div>
              <div className="summary-metric">
                <dt>INTENSITY</dt>
                <dd>{intensity.toUpperCase()}</dd>
              </div>
              <div className="summary-metric">
                <dt>FIELD NOTES</dt>
                <dd>
                  {collectedClueIds.length} / {availableCluesCount}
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
                audioEngine.stopAmbient();
                staffReset();
              }}
            >
              RETURN TO LOBBY →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
