import { useEffect, useState } from 'preact/hooks';
import type { CaseManifest } from '../cases/types';
import { useGameStore, type DefeatCause } from '../engine/state/gameStore';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';

interface DefeatSequenceOverlayProps {
  activeCase: CaseManifest;
  cause: DefeatCause;
}

type DefeatStage = 'blackout' | 'jumpscare' | 'gameover';

function formatClock(totalSec: number): string {
  const m = Math.floor(Math.max(0, totalSec) / 60);
  const s = Math.max(0, totalSec) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Unified Cinematic Defeat / Game Over Sequence:
 * - Horror Mode on 00:00 timeout:
 *     ~0.95s total power blackout (brief electrical spark flicker -> pitch dark silence/breath)
 *     -> immediate 2-frame 3D stereoscopic Jumpscare + camera shake + 10_jumpscare roar
 *     -> hard cut to `SIGNAL LOST — YOU DID NOT SURVIVE` with TRY AGAIN & RETURN TO LOBBY.
 * - Horror Mode when caught by the entity (even with time left):
 *     ~0.35s sudden flashlight blackout -> immediate 2-frame 3D Jumpscare
 *     -> same `SIGNAL LOST — YOU DID NOT SURVIVE` screen showing remaining time and progress.
 * - Soft Mode on 00:00 timeout:
 *     brief power-drop + 02_door_move -> clean `LOCKDOWN COMPLETE — POWER LOST` (zero jumpscare).
 */
export function DefeatSequenceOverlay({ activeCase, cause }: DefeatSequenceOverlayProps) {
  const {
    difficulty,
    intensity,
    anaglyphEnabled,
    stereoScale,
    solvedPuzzles,
    collectedClueIds,
    remainingSec,
    runSeed,
    startRun,
    staffReset,
  } = useGameStore();

  const [stage, setStage] = useState<DefeatStage>('blackout');
  const [sparkFlash, setSparkFlash] = useState<boolean>(cause === 'timeout');
  const [jsFrameIndex, setJsFrameIndex] = useState<0 | 1>(0);
  const [strobeFlash, setStrobeFlash] = useState<boolean>(false);

  const isHorror = intensity === 'horror';

  useEffect(() => {
    audioEngine.stopAmbient();
    audioEngine.stopIntroMusic(0.05);
    audioEngine.stopThreatCues();

    const timers: number[] = [];

    if (!isHorror) {
      // Soft Mode: clean power-down + blast door seal, zero jumpscare
      setStage('blackout');
      setSparkFlash(true);
      audioEngine.play('spark_short');
      timers.push(window.setTimeout(() => setSparkFlash(false), 180));
      timers.push(
        window.setTimeout(() => {
          audioEngine.play('lockdown_seal');
          setStage('gameover');
        }, 520)
      );
      return () => timers.forEach((id) => window.clearTimeout(id));
    }

    // Horror Mode: Blackout -> 2-Frame 3D Jumpscare -> Unified Death Screen
    const blackoutMs = cause === 'timeout' ? 960 : 350;
    setStage('blackout');
    setJsFrameIndex(0);
    setStrobeFlash(false);

    if (cause === 'timeout') {
      setSparkFlash(true);
      audioEngine.play('spark_short');
      timers.push(window.setTimeout(() => setSparkFlash(false), 170));
      timers.push(window.setTimeout(() => audioEngine.play('breathing_binaural', 0.28), 320));
    } else {
      setSparkFlash(false);
    }

    // Frame 1 lunge + 10_jumpscare roar + 1st safe flash (< 3 Hz)
    timers.push(
      window.setTimeout(() => {
        audioEngine.stopThreatCues();
        setStage('jumpscare');
        setJsFrameIndex(0);
        setStrobeFlash(true);
        audioEngine.play('jumpscare_stinger');
      }, blackoutMs)
    );
    timers.push(window.setTimeout(() => setStrobeFlash(false), blackoutMs + 120));

    // Frame 2 extreme close-up stereoscopic pop-out (depth 0.85..1.0) + 2nd safe flash
    timers.push(
      window.setTimeout(() => {
        setJsFrameIndex(1);
        setStrobeFlash(true);
      }, blackoutMs + 420)
    );
    timers.push(window.setTimeout(() => setStrobeFlash(false), blackoutMs + 550));

    // Hard cut to black -> Unified SIGNAL LOST death summary
    timers.push(
      window.setTimeout(() => {
        setStage('gameover');
      }, blackoutMs + 1340)
    );

    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [isHorror, cause]);

  // Stage 1: Pitch-black blackout beat (with brief spark drop on 00:00 timeout)
  if (stage === 'blackout') {
    return (
      <div
        className="defeat-blackout-overlay"
        data-defeat-stage="blackout"
        data-defeat-cause={cause}
        aria-hidden="true"
      >
        {sparkFlash && <div className="defeat-spark-flash" />}
      </div>
    );
  }

  // Stage 2: 2-Frame High-Impact WebGL2 3D Stereoscopic Jumpscare (Horror Mode only)
  if (stage === 'jumpscare' && isHorror) {
    const frames = activeCase.threat.jumpscareFrames;
    const frameScene = frames[jsFrameIndex] ?? frames[0];
    const isFrame2 = jsFrameIndex === 1;

    return (
      <div
        className="threat-jumpscare-overlay"
        data-defeat-stage="jumpscare"
        data-defeat-cause={cause}
        data-jumpscare-frame={isFrame2 ? '2' : '1'}
        role="alert"
        aria-label="Entity attack"
      >
        {frameScene && (
          <WebGL2AnaglyphCanvas
            scene={frameScene}
            fitMode="cover"
            anaglyphEnabled={anaglyphEnabled}
            stereoScale={stereoScale}
            stereoBoost={isFrame2 ? 1.42 : 1.25}
            flashlightOn={true}
            ambientLevel={0.72}
            lightRadius={0.98}
            dustAmount={0.35}
            zoom={isFrame2 ? 1.16 : 1.07}
            zoomFocus={[0.5, 0.45]}
            shakeIntensity={isFrame2 ? 1.0 : 0.8}
            pannable={false}
            interactiveLight={false}
          />
        )}
        {strobeFlash && <div className="jumpscare-safe-flash" aria-hidden="true" />}
      </div>
    );
  }

  // Stage 3: Unified Game Over / Soft Lockdown Summary Card
  const totalSystems = Math.max(1, activeCase.closeups.length);
  const solvedCount = activeCase.closeups.filter((cu) => Boolean(solvedPuzzles[cu.id])).length;

  const availableCluesCount = activeCase.clues.filter(
    (c) => !c.difficultyOnly || c.difficultyOnly === difficulty
  ).length;

  const survivedSec = Math.max(0, activeCase.durationSec - remainingSec);
  const sectorTag = activeCase.sectorTag ?? 'SUB-LEVEL B4';
  const isBiology = activeCase.id === 'biology-outbreak';

  const eyebrow = !isHorror
    ? `00:00 // ${sectorTag} PERMANENT SEAL`
    : cause === 'timeout'
      ? `00:00 // ${sectorTag} FATAL BREACH`
      : `${sectorTag} // CONTACT FATAL`;

  const title = !isHorror
    ? isBiology
      ? 'CONTAINMENT LOCKDOWN — SECTOR SEALED'
      : 'LOCKDOWN COMPLETE — POWER LOST'
    : 'SIGNAL LOST — YOU DID NOT SURVIVE';

  const subtitle = !isHorror
    ? isBiology
      ? 'Bio-containment timer expired. Sector C2 bulkheads have locked permanently.'
      : 'Emergency reserve power exhausted. All containment bulkheads have locked down.'
    : cause === 'timeout'
      ? isBiology
        ? 'Containment failed. The airlock sealed permanently — Specimen C2 found you in the dark.'
        : 'Power failed. The airlock sealed permanently — it found you in the dark.'
      : isBiology
        ? 'Specimen C2 caught you in the dark before you could purge the airlock.'
        : 'It caught you in the dark before you could unlock the airlock.';

  const timeMetricLabel = cause === 'timeout' ? 'TIME SURVIVED' : 'TIME LEFT';
  const timeMetricValue =
    cause === 'timeout' ? formatClock(survivedSec) : formatClock(remainingSec);

  return (
    <div
      className="lockdown-timeout-overlay"
      data-ending-screen={isHorror ? 'defeat' : 'timeout-soft'}
      data-defeat-stage="gameover"
      data-defeat-cause={cause}
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="lockdown-card defeat-card">
        <p className="lockdown-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="lockdown-sub">{subtitle}</p>

        <dl className="summary-metrics-grid">
          <div className="summary-metric">
            <dt>{isBiology ? 'STAGES CLEARED' : 'SYSTEMS RESTORED'}</dt>
            <dd>
              {solvedCount} / {totalSystems}
            </dd>
          </div>
          <div className="summary-metric">
            <dt>FIELD NOTES</dt>
            <dd>
              {collectedClueIds.length} / {availableCluesCount}
            </dd>
          </div>
          {isHorror && (
            <div className="summary-metric">
              <dt>{timeMetricLabel}</dt>
              <dd>{timeMetricValue}</dd>
            </div>
          )}
          <div className="summary-metric">
            <dt>MODE</dt>
            <dd>
              {difficulty.toUpperCase()} · {intensity.toUpperCase()}
            </dd>
          </div>
          <div className="summary-metric">
            <dt>SESSION SEED</dt>
            <dd>{runSeed}</dd>
          </div>
        </dl>

        <div className="defeat-actions-row">
          <button
            type="button"
            className="btn-enter-sublevel"
            data-defeat-try-again="true"
            onClick={() => {
              audioEngine.unlock();
              audioEngine.stopAmbient();
              audioEngine.stopThreatCues();
              audioEngine.play('click_metal');
              startRun();
            }}
          >
            TRY AGAIN →
          </button>
          <button
            type="button"
            className="btn-ghost defeat-lobby-btn"
            data-defeat-lobby="true"
            onClick={() => {
              audioEngine.stopAmbient();
              audioEngine.stopThreatCues();
              audioEngine.play('click_metal');
              staffReset();
            }}
          >
            RETURN TO LOBBY
          </button>
        </div>
      </div>
    </div>
  );
}
