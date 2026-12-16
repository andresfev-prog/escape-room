import { useEffect, useRef, useState } from 'preact/hooks';
import { getCaseById } from '../cases';
import { useGameStore } from '../engine/state/gameStore';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { preloadSceneTexturePair } from '../engine/renderer/proceduralScenes';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';

/**
 * Configurable Multi-Expedition Cinematic Intro Sequence (~17 s).
 * Driven by manifest.json (`intro.beats`) so Biology & Chemistry reuse the exact player.
 * Keeps the 10:00 countdown strictly paused until completion or `SKIP INTRO` (unlocked at 2 s).
 */
export function IntroCinematic() {
  const {
    selectedCaseId,
    intensity,
    anaglyphEnabled,
    stereoScale,
    portraitPaused,
    toggleAnaglyph,
    finishIntro,
  } = useGameStore();

  const activeCase = getCaseById(selectedCaseId);
  const intro = activeCase.intro;
  const startRoom =
    activeCase.rooms.find((r) => r.id === activeCase.startingRoomId) ?? activeCase.rooms[0];

  const [elapsedMs, setElapsedMs] = useState(0);
  const cuesFiredRef = useRef<Set<string>>(new Set());
  const pausedRef = useRef(portraitPaused);
  pausedRef.current = portraitPaused;

  // Preload starting room & stalk silhouette immediately so Beat 2 & Beat 3 never stutter
  useEffect(() => {
    if (startRoom) {
      preloadSceneTexturePair(startRoom.scene.rgb, startRoom.scene.depth);
    }
    if (activeCase.threat.stalkSilhouetteImage) {
      const img = new Image();
      img.src = activeCase.threat.stalkSilhouetteImage;
    }
  }, [activeCase, startRoom]);

  // Smooth 60 FPS timeline (pauses cleanly if device rotates to portrait)
  useEffect(() => {
    if (!intro || intro.beats.length === 0) {
      finishIntro();
      return;
    }
    const totalMs = intro.beats.reduce((acc, b) => acc + b.durationMs, 0);
    let rafId = 0;
    let lastTs = performance.now();
    let accMs = 0;

    const tick = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;
      if (!pausedRef.current) {
        accMs += dt;
        setElapsedMs(accMs);
        if (accMs >= totalMs) {
          finishIntro();
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [intro, finishIntro]);

  // Trigger timed procedural audio cues cleanly once per beat milestone
  useEffect(() => {
    const fireOnce = (key: string, fn: () => void) => {
      if (cuesFiredRef.current.has(key)) return;
      cuesFiredRef.current.add(key);
      fn();
    };

    if (elapsedMs >= 350) {
      fireOnce('beat1_steps', () => audioEngine.play('intro_steps'));
    }
    if (elapsedMs >= 3100) {
      fireOnce('beat1_power_drop', () => audioEngine.play('power_drop'));
    }
    if (elapsedMs >= 9100) {
      fireOnce('beat2_flicker_hit', () => {
        if (intensity === 'horror') {
          audioEngine.play('bolt_clang', 0.15);
        } else {
          audioEngine.play('spark_short', 0);
        }
      });
    }
    if (elapsedMs >= 11500) {
      fireOnce('beat3_slam', () => audioEngine.play('blastdoor_slam'));
    }
  }, [elapsedMs, intensity]);

  if (!intro || !startRoom) return null;

  const totalMs = Math.max(
    1,
    intro.beats.reduce((acc, b) => acc + b.durationMs, 0)
  );

  // Locate current beat and normalized progress [0..1]
  let cursor = 0;
  let beatIdx = 0;
  let beatLocalMs = 0;
  for (let i = 0; i < intro.beats.length; i++) {
    const b = intro.beats[i];
    if (elapsedMs < cursor + b.durationMs || i === intro.beats.length - 1) {
      beatIdx = i;
      beatLocalMs = Math.max(0, Math.min(b.durationMs, elapsedMs - cursor));
      break;
    }
    cursor += b.durationMs;
  }

  const beat = intro.beats[beatIdx];
  const progress = Math.max(0, Math.min(1, beatLocalMs / Math.max(1, beat.durationMs)));
  const smoothZoom = beat.zoomFrom + (beat.zoomTo - beat.zoomFrom) * progress;
  const activeScene = beat.sceneKey === 'lobby' ? activeCase.lobbyScene : startRoom.scene;
  const caption = intensity === 'horror' ? beat.captionHorror : beat.captionSoft;

  // Beat 2 enemy silhouette in Horror Mode ONLY (vanishes after electric flicker at ~3.7s into beat)
  const showDoorwayEnemy =
    intensity === 'horror' &&
    Boolean(beat.showEnemyInHorror) &&
    Boolean(activeCase.threat.stalkSilhouetteImage) &&
    beatLocalMs >= 650 &&
    beatLocalMs < 3650;

  // Electrical flicker pulse during Beat 2 climax (~3.4s..4.0s)
  let flickerOverride = 1.0;
  if (beat.id === 'beat_threshold' && beatLocalMs >= 3350 && beatLocalMs <= 4050) {
    flickerOverride = Math.sin(beatLocalMs * 0.065) > 0 ? 1.25 : 0.16;
  }

  // Subtle camera shake during Beat 3 airlock door slam impact (first 650ms of Beat 3)
  let shakeIntensity = 0;
  if (beat.doorSlamImpact && beatLocalMs < 680) {
    shakeIntensity = (1 - beatLocalMs / 680) * 0.62;
  }

  // Brief hard dark cut at the start of Beat 3 (0..220ms) and smooth fade-in at Beat 1 (0..500ms)
  let curtainOpacity = 0;
  if (beatIdx === 0 && beatLocalMs < 550) {
    curtainOpacity = 1 - beatLocalMs / 550;
  } else if (beat.doorSlamImpact && beatLocalMs < 240) {
    curtainOpacity = 1 - beatLocalMs / 240;
  }

  const canSkip = elapsedMs >= intro.skipUnlockMs;

  return (
    <div className="intro-root" data-intro-beat={beat.id}>
      <WebGL2AnaglyphCanvas
        scene={activeScene}
        fitMode="cover"
        anaglyphEnabled={anaglyphEnabled}
        stereoScale={stereoScale}
        flashlightOn={true}
        ambientLevel={beat.sceneKey === 'lobby' ? 0.24 : 0.18}
        lightRadius={beat.sceneKey === 'lobby' ? 0.64 : 0.56}
        dustAmount={0.9}
        zoom={smoothZoom}
        zoomFocus={beat.zoomFocus}
        shakeIntensity={shakeIntensity}
        flickerOverride={flickerOverride}
        pannable={false}
        initialPan={0.5}
        interactiveLight={false}
      >
        {/* Horror Mode Only: Distant shadowy silhouette lurking strictly inside the dark doorway aperture */}
        {showDoorwayEnemy && activeCase.threat.stalkSilhouetteImage && (
          <div
            className="intro-doorway-enemy"
            data-intro-enemy="visible"
            aria-hidden="true"
            style={{
              transform: `scale(${(1.0 + (smoothZoom - 1.0) * 0.92).toFixed(3)})`,
            }}
          >
            <img
              src={activeCase.threat.stalkSilhouetteImage}
              alt=""
              draggable={false}
            />
          </div>
        )}
      </WebGL2AnaglyphCanvas>

      {/* Top Cinematic Strip: Paused Clock Indicator + 3D Toggle + Discreet Skip Intro (after 2s) */}
      <header className="intro-top-bar">
        <div className="intro-clock-standby" aria-label="Mission timer paused at 10:00">
          <span className="status-dot" aria-hidden="true" />
          <span>10:00 · TIMER STANDBY</span>
        </div>

        <div className="hud-cluster hud-right">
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

          <button
            type="button"
            className={`hud-btn intro-skip-btn ${canSkip ? 'is-ready' : ''}`}
            disabled={!canSkip}
            onClick={() => {
              audioEngine.unlock();
              audioEngine.play('click_metal');
              finishIntro();
            }}
          >
            SKIP INTRO →
          </button>
        </div>
      </header>

      {/* Cinema Letterbox Caption Bar */}
      <footer className="intro-caption-dock" aria-live="polite">
        <p className="intro-caption-text">{caption}</p>
        <div className="intro-progress-track" aria-hidden="true">
          <span
            className="intro-progress-fill"
            style={{
              width: `${Math.min(100, (elapsedMs / totalMs) * 100).toFixed(1)}%`,
            }}
          />
        </div>
      </footer>

      {curtainOpacity > 0.01 && (
        <div
          className="intro-black-curtain"
          style={{ opacity: curtainOpacity.toFixed(3) }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
