import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { getCaseById } from '../cases';
import { useGameStore } from '../engine/state/gameStore';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { preloadSceneTexturePair } from '../engine/renderer/proceduralScenes';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';

/**
 * Multi-Expedition Cinematic Intro Sequence:
 * - Horror Mode (~17 s): 3 dedicated 3D shots (`intro_01` flooded tunnel zoom ->
 *   `intro_02` corridor sprint chase with camera bob -> `intro_03` blast door closing
 *   with entity hand -> hard slam cutting `00_intro.mp3`, pilot lamp blackout, revealing
 *   sealed `room1_airlock`).
 * - Soft Mode (~9 s): Enemy-free power grid collapse & automatic bulkhead seal over `room1_airlock`.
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

  const beats = useMemo(() => {
    if (!intro) return [];
    if (intensity === 'soft' && intro.softBeats && intro.softBeats.length > 0) {
      return intro.softBeats;
    }
    return intro.beats;
  }, [intro, intensity]);

  const [elapsedMs, setElapsedMs] = useState(0);
  const cuesFiredRef = useRef<Set<string>>(new Set());
  const pausedRef = useRef(portraitPaused);
  pausedRef.current = portraitPaused;

  // Preload all intro scenes + starting room immediately so cuts have zero stutter
  useEffect(() => {
    if (startRoom) {
      preloadSceneTexturePair(startRoom.scene.rgb, startRoom.scene.depth);
    }
    for (const b of beats) {
      if (b.scene) {
        preloadSceneTexturePair(b.scene.rgb, b.scene.depth);
      }
    }
  }, [beats, startRoom]);

  // Ensure exclusive `00_intro.mp3` & chase SFX ALWAYS stop cleanly upon leaving Intro
  useEffect(() => {
    return () => {
      audioEngine.stopIntroMusic(0.14);
      audioEngine.stopThreatCues();
    };
  }, []);

  // Smooth 60 FPS timeline (pauses cleanly if device rotates to portrait)
  useEffect(() => {
    if (!intro || beats.length === 0) {
      finishIntro();
      return;
    }
    const totalMs = beats.reduce((acc, b) => acc + b.durationMs, 0);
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
          audioEngine.stopIntroMusic(0.14);
          audioEngine.stopThreatCues();
          finishIntro();
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [intro, beats, finishIntro]);

  // Trigger real recorded audio cues cleanly once per beat milestone
  useEffect(() => {
    const fireOnce = (key: string, fn: () => void) => {
      if (cuesFiredRef.current.has(key)) return;
      cuesFiredRef.current.add(key);
      fn();
    };

    const isBiology = selectedCaseId === 'biology-outbreak';

    if (isBiology) {
      if (intensity === 'horror') {
        // Beat 1 (0..5.4s): bio_13 stasis rupture + cinematic intro bed
        if (elapsedMs >= 60) {
          fireOnce('bio_h_music', () => audioEngine.startIntroMusic());
        }
        if (elapsedMs >= 650) {
          fireOnce('bio_h_rupture', () => audioEngine.play('spark_long', -0.15));
        }
        if (elapsedMs >= 1900) {
          fireOnce('bio_h_breath', () => audioEngine.play('intro_breath', 0));
        }
        // Beat 2 (5.4..10.8s): bio_14 Specimen C2 slamming glass bulkhead
        if (elapsedMs >= 5450) {
          fireOnce('bio_h_swell', () => {
            audioEngine.swellIntroMusic();
            audioEngine.play('bolt_clang', 0.28);
            audioEngine.play('intro_steps', 0);
          });
        }
        if (elapsedMs >= 7900) {
          fireOnce('bio_h_slam_glass', () => audioEngine.play('bolt_clang', 0.15));
        }
        // Beat 3 (10.8..17.0s): bio_15 locked handle + slam cut at 13.0s -> metallic intercom PA chime for PPE alert
        if (elapsedMs >= 11100) {
          fireOnce('bio_h_handle', () => audioEngine.play('latch_unlock', 0.2));
        }
        if (elapsedMs >= 12950) {
          fireOnce('bio_h_airlock_seal', () => {
            audioEngine.stopIntroMusic(0.18);
            audioEngine.play('blastdoor_slam', 0);
          });
        }
        if (elapsedMs >= 13450) {
          fireOnce('bio_h_pa_chime', () => audioEngine.play('pa_chime', 0));
        }
      } else {
        // Biology Soft Mode (~9s): lockdown seal + metallic PA intercom chime for PPE alert
        if (elapsedMs >= 550) {
          fireOnce('bio_s_lock', () => audioEngine.play('latch_unlock', 0));
        }
        if (elapsedMs >= 4250) {
          fireOnce('bio_s_seal', () => audioEngine.play('blastdoor_slam', 0));
        }
        if (elapsedMs >= 4650) {
          fireOnce('bio_s_pa_chime', () => audioEngine.play('pa_chime', 0));
        }
      }
      return;
    }

    if (intensity === 'horror') {
      // Beat 1 (0..5.5s): 00_intro cinematic bed + distant gas-mask breathing
      if (elapsedMs >= 60) {
        fireOnce('h_music_start', () => audioEngine.startIntroMusic());
      }
      if (elapsedMs >= 1650) {
        fireOnce('h_beat1_breath', () => audioEngine.play('intro_breath', 0));
      }
      // Beat 2 (5.5..11.5s): tension swell + rapid running footsteps + agitated breath
      if (elapsedMs >= 5550) {
        fireOnce('h_beat2_chase', () => {
          audioEngine.swellIntroMusic();
          audioEngine.play('intro_steps', 0);
          audioEngine.play('intro_breath', 0.25);
        });
      }
      if (elapsedMs >= 9100) {
        fireOnce('h_beat2_steps2', () => audioEngine.play('intro_steps', 0));
      }
      // Beat 3 (11.5..17.0s): blast door slam at 13.75s -> full 02_door_move + hard cut of 00_intro
      if (elapsedMs >= 13720) {
        fireOnce('h_beat3_slam', () => {
          audioEngine.stopIntroMusic(0.18);
          audioEngine.play('blastdoor_slam', 0);
        });
      }
    } else {
      // Soft Mode (~9s): electrical collapse spark + containment bulkhead seal (no enemy audio)
      if (elapsedMs >= 750) {
        fireOnce('s_power_drop', () => audioEngine.play('power_drop', 0));
      }
      if (elapsedMs >= 4600) {
        fireOnce('s_seal_slam', () => audioEngine.play('blastdoor_slam', 0));
      }
    }
  }, [elapsedMs, intensity, selectedCaseId]);

  if (!intro || !startRoom || beats.length === 0) return null;

  const totalMs = Math.max(
    1,
    beats.reduce((acc, b) => acc + b.durationMs, 0)
  );

  // Locate current beat and normalized progress [0..1]
  let cursor = 0;
  let beatIdx = 0;
  let beatLocalMs = 0;
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (elapsedMs < cursor + b.durationMs || i === beats.length - 1) {
      beatIdx = i;
      beatLocalMs = Math.max(0, Math.min(b.durationMs, elapsedMs - cursor));
      break;
    }
    cursor += b.durationMs;
  }

  const beat = beats[beatIdx];
  const progress = Math.max(0, Math.min(1, beatLocalMs / Math.max(1, beat.durationMs)));
  const slamAtMs = beat.doorSlamAtMs ?? 0;
  const postSlam = Boolean(beat.doorSlamImpact && beat.afterSlamSceneKey && beatLocalMs >= slamAtMs);

  // Active 3D scene pair (Beat 3 switches cleanly from intro_03 closing door to sealed room1_airlock at slam)
  const activeScene = postSlam
    ? startRoom.scene
    : beat.sceneKey === 'custom' && beat.scene
      ? beat.scene
      : beat.sceneKey === 'lobby'
        ? activeCase.lobbyScene
        : startRoom.scene;

  // Smooth zoom + sprint camera bob in Beat 2 chase
  let smoothZoom = beat.zoomFrom + (beat.zoomTo - beat.zoomFrom) * progress;
  if (postSlam) {
    const afterProg = Math.min(1, (beatLocalMs - slamAtMs) / Math.max(1, beat.durationMs - slamAtMs));
    smoothZoom = 1.06 - afterProg * 0.06;
  }

  let focusX = beat.zoomFocus[0];
  let focusY = beat.zoomFocus[1];
  if (beat.cameraBob && !postSlam) {
    const tSec = beatLocalMs / 1000;
    focusX += Math.sin(tSec * 6.8) * 0.012;
    focusY += Math.abs(Math.sin(tSec * 6.8)) * 0.022 - 0.01;
  }

  const caption = intensity === 'horror' ? beat.captionHorror : beat.captionSoft;

  // Electrical flicker pulse in Soft Mode Beat 1 or just before Horror Beat 3 pilot blackout
  let flickerOverride = 1.0;
  if (intensity === 'soft' && beat.id === 'soft_blackout' && beatLocalMs >= 750 && beatLocalMs <= 1650) {
    flickerOverride = Math.sin(beatLocalMs * 0.055) > 0 ? 1.18 : 0.2;
  } else if (beat.id === 'beat_blastdoor' && !postSlam && beatLocalMs >= slamAtMs - 340) {
    // 3 overhead pilot lamps flicker and die right as door slams shut
    flickerOverride = Math.sin(beatLocalMs * 0.08) > 0 ? 1.05 : 0.14;
  }

  // Camera shake on Beat 2 chase urgency & heavy impact on blast door slam
  let shakeIntensity = 0;
  if (beat.cameraBob && !postSlam) {
    shakeIntensity = 0.16;
  }
  if (beat.doorSlamImpact && beatLocalMs >= slamAtMs && beatLocalMs < slamAtMs + 720) {
    const decay = 1 - (beatLocalMs - slamAtMs) / 720;
    shakeIntensity = Math.max(shakeIntensity, decay * 0.78);
  }

  // Clean cinematic black fades: opening fade-in, brief cut between shots, and slam blackout
  let curtainOpacity = 0;
  if (beatIdx === 0 && beatLocalMs < 520) {
    curtainOpacity = 1 - beatLocalMs / 520;
  } else if (beatIdx > 0 && beatLocalMs < 180) {
    curtainOpacity = 1 - beatLocalMs / 180;
  } else if (
    beat.doorSlamImpact &&
    beat.afterSlamSceneKey &&
    beatLocalMs >= slamAtMs - 70 &&
    beatLocalMs < slamAtMs + 280
  ) {
    // Hard blackout cut hiding the transition from intro_03 closing hand to sealed room1_airlock
    curtainOpacity =
      beatLocalMs < slamAtMs + 80
        ? 0.96
        : Math.max(0, 1 - (beatLocalMs - (slamAtMs + 80)) / 200);
  }

  const canSkip = elapsedMs >= intro.skipUnlockMs;

  return (
    <div
      className="intro-root"
      data-intro-beat={beat.id}
      data-intro-mode={intensity}
      data-intro-post-slam={postSlam ? 'true' : 'false'}
    >
      <WebGL2AnaglyphCanvas
        scene={activeScene}
        fitMode="cover"
        anaglyphEnabled={anaglyphEnabled}
        stereoScale={stereoScale}
        flashlightOn={true}
        ambientLevel={postSlam ? 0.17 : beat.id === 'beat_tunnel' ? 0.34 : 0.42}
        lightRadius={postSlam ? 0.56 : 0.88}
        dustAmount={postSlam ? 0.85 : 0.65}
        zoom={smoothZoom}
        zoomFocus={[focusX, focusY]}
        shakeIntensity={shakeIntensity}
        flickerOverride={flickerOverride}
        pannable={false}
        initialPan={0.5}
        interactiveLight={false}
      />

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
              audioEngine.stopIntroMusic(0.12);
              audioEngine.stopThreatCues();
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
