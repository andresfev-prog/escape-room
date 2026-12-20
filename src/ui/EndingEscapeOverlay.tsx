import { useEffect, useState } from 'preact/hooks';
import type { CaseManifest } from '../cases/types';
import { useGameStore } from '../engine/state/gameStore';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';

interface EndingEscapeOverlayProps {
  activeCase: CaseManifest;
}

const SINGLE_SHOT_SUMMARY_DELAY_MS = 4500;
const BIO_BUTTON_SHOT_MS = 1850;
const BIO_TOTAL_SUMMARY_DELAY_MS = 5600;

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Victory Escape Cinematic & Mission Summary Card:
 * - Phase 1 (Physics): single-shot decompression flash + 3D zoom into floodlit stairs (`ending_escape`).
 * - Phase 2 (Biology): 2-shot sequence — gloved PPE hand pressing green release button (`bio_16b`, ~1.85s)
 *   -> pneumatic unseal flash -> airlock door opened inward to sunlit stairs (`bio_16c`) -> Mission Summary.
 */
export function EndingEscapeOverlay({ activeCase }: EndingEscapeOverlayProps) {
  const {
    difficulty,
    intensity,
    anaglyphEnabled,
    stereoScale,
    collectedClueIds,
    escapedElapsedSec,
    runSeed,
    toggleAnaglyph,
    staffReset,
  } = useGameStore();

  const [elapsedMs, setElapsedMs] = useState(0);
  const [showSummary, setShowSummary] = useState(false);

  const fallbackRoom =
    activeCase.rooms.find((r) => r.id === activeCase.startingRoomId) ?? activeCase.rooms[0];
  const sequence = activeCase.endingSequenceScenes;
  const hasTwoShotSequence = Boolean(sequence && sequence.length >= 2);
  const summaryDelayMs = hasTwoShotSequence
    ? BIO_TOTAL_SUMMARY_DELAY_MS
    : SINGLE_SHOT_SUMMARY_DELAY_MS;

  const inShotOne = hasTwoShotSequence && elapsedMs < BIO_BUTTON_SHOT_MS;
  const activeEndingScene = hasTwoShotSequence
    ? inShotOne
      ? sequence![0]
      : sequence![1]
    : activeCase.endingScene ?? fallbackRoom.scene;

  const sectorTag = activeCase.sectorTag ?? 'SUB-LEVEL B4';
  const caption = inShotOne
    ? 'HEPA containment clear — engaging airlock override...'
    : activeCase.endingCaption ?? `Blast door unlocked. You escaped ${sectorTag}.`;

  const availableCluesCount = activeCase.clues.filter(
    (c) => !c.difficultyOnly || c.difficultyOnly === difficulty
  ).length;

  useEffect(() => {
    audioEngine.stopAmbient();
    audioEngine.stopIntroMusic(0.05);
    audioEngine.stopThreatCues();

    let doorSoundFired = false;
    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const dt = now - startTs;
      setElapsedMs(dt);
      if (hasTwoShotSequence && !doorSoundFired && dt >= BIO_BUTTON_SHOT_MS) {
        doorSoundFired = true;
        audioEngine.play('blastdoor_open');
      }
      if (dt >= summaryDelayMs) {
        setShowSummary(true);
      }
      if (dt < 13000) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hasTwoShotSequence, summaryDelayMs]);

  const shotElapsed = hasTwoShotSequence
    ? inShotOne
      ? elapsedMs
      : elapsedMs - BIO_BUTTON_SHOT_MS
    : elapsedMs;
  const smoothZoom = inShotOne
    ? 1.0 + Math.min(1, shotElapsed / BIO_BUTTON_SHOT_MS) * 0.09
    : 1.0 + Math.min(1, shotElapsed / 7500) * 0.19;
  const flashOpacity =
    !inShotOne && shotElapsed < 620 ? Math.max(0, 1 - shotElapsed / 620) * 0.82 : 0;

  return (
    <div
      className="ending-escape-root"
      data-ending-screen="escaped"
      data-ending-shot={hasTwoShotSequence ? (inShotOne ? 'press_button' : 'open_stairs') : 'single'}
      role="dialog"
      aria-modal="true"
      aria-label="Escape sequence and mission summary"
    >
      <WebGL2AnaglyphCanvas
        scene={activeEndingScene}
        fitMode="cover"
        anaglyphEnabled={anaglyphEnabled}
        stereoScale={stereoScale}
        flashlightOn={true}
        ambientLevel={inShotOne ? 0.56 : 0.62}
        lightRadius={0.95}
        dustAmount={inShotOne ? 0.35 : 0.55}
        zoom={smoothZoom}
        zoomFocus={inShotOne ? [0.5, 0.5] : [0.5, 0.44]}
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
          <span>{sectorTag} // CONTAINMENT CLEARED</span>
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
            <p className="escape-eyebrow">{sectorTag} // MISSION COMPLETE</p>
            <h1>ESCAPED IN {formatElapsed(escapedElapsedSec ?? 0)}</h1>
            <p className="ending-summary-sub">
              {activeCase.endingCaption ?? `Blast door unlocked. You escaped ${sectorTag}.`}
            </p>

            <dl className="summary-metrics-grid summary-metrics-4">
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
