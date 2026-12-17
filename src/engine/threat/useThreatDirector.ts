import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { CaseManifest } from '../../cases/types';
import { useGameStore } from '../state/gameStore';
import { preloadSceneTexturePair } from '../renderer/proceduralScenes';
import { audioEngine } from '../audio/OfflineAudioEngine';

const WARNING_WINDOW_MS = 4000;
const PASSING_DURATION_MS = 3050;
const MIN_PASS_GAP_SEC = 70;

export interface ThreatDirectorApi {
  /** Electromagnetic flicker multiplier during active warning/passing */
  flickerOverride: number | undefined;
  /** Subtle dread camera shake during warning climax */
  warningShake: number;
  /** Urgent 1-line warning banner overriding bottom context strip */
  threatStripMessage: string | null;
  /** Current passing shadow sweep direction (+1 left->right, -1 right->left) */
  passDirection: 1 | -1;
  /** Manually trigger window stalk (available in ?debug=qa mode) */
  qaTriggerStalk: () => void;
  /** Manually trigger Kill Your Flashlight event (available in ?debug=qa mode) */
  qaTriggerFlashlightWarning: () => void;
}

/**
 * Coordinates Horror Mode vs. Soft Mode threat escalation:
 * - Soft Mode: ZERO enemy spawns, ZERO jumpscares, ZERO time penalties.
 * - Horror Mode: Window stalking in Gen Bay & Archive Office, noise/time-driven
 *   "KILL YOUR FLASHLIGHT" survival event, 2-frame 3D jumpscare, and Checkpoint Recovery
 *   enforcing a strict 90s post-attack cooldown.
 */
export function useThreatDirector(
  activeCase: CaseManifest,
  onReliefMessage: (msg: string) => void
): ThreatDirectorApi {
  const {
    screen,
    intensity,
    currentRoomId,
    activeCloseupId,
    flashlightOn,
    noiseMeter,
    remainingSec,
    portraitPaused,
    escaped,
    timedOut,
    threatPhase,
    setThreatPhase,
    setStalkRoomId,
    isAttackOnCooldown,
    resetNoiseMeter,
    toggleFlashlight,
  } = useGameStore();

  const [flickerOverride, setFlickerOverride] = useState<number | undefined>(undefined);
  const [warningShake, setWarningShake] = useState(0);
  const [threatStripMessage, setThreatStripMessage] = useState<string | null>(null);
  const [passDirection, setPassDirection] = useState<1 | -1>(1);

  const lastEventElapsedRef = useRef<number>(-999);
  const warningTimerRef = useRef<number | null>(null);
  const passingTimerRef = useRef<number | null>(null);
  const flickerRafRef = useRef<number | null>(null);
  const nextPassDirRef = useRef<1 | -1>(1);
  const flashlightRef = useRef(flashlightOn);
  flashlightRef.current = flashlightOn;

  const clearTimers = useCallback(() => {
    if (warningTimerRef.current !== null) {
      window.clearTimeout(warningTimerRef.current);
      warningTimerRef.current = null;
    }
    if (passingTimerRef.current !== null) {
      window.clearTimeout(passingTimerRef.current);
      passingTimerRef.current = null;
    }
    if (flickerRafRef.current !== null) {
      cancelAnimationFrame(flickerRafRef.current);
      flickerRafRef.current = null;
    }
  }, []);

  // Preload enemy assets silently once in Horror exploration
  useEffect(() => {
    if (screen !== 'explore' || intensity !== 'horror') return;
    if (activeCase.threat.stalkSilhouetteImage) {
      const i1 = new Image();
      i1.src = activeCase.threat.stalkSilhouetteImage;
    }
    if (activeCase.threat.passShadowImage) {
      const i2 = new Image();
      i2.src = activeCase.threat.passShadowImage;
    }
    for (const frame of activeCase.threat.jumpscareFrames) {
      preloadSceneTexturePair(frame.rgb, frame.depth);
    }
  }, [screen, intensity, activeCase]);

  // Keyboard shortcut 'F' to toggle flashlight rapidly during survival events
  useEffect(() => {
    if (screen !== 'explore' || escaped || timedOut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        if (threatPhase === 'jumpscare' || threatPhase === 'recovering') return;
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        audioEngine.unlock();
        audioEngine.play('flashlight_toggle');
        toggleFlashlight();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, escaped, timedOut, threatPhase, toggleFlashlight]);

  const startPassingPhase = useCallback(() => {
    clearTimers();
    setFlickerOverride(undefined);
    setWarningShake(0);
    const dir = nextPassDirRef.current;
    nextPassDirRef.current = dir === 1 ? -1 : 1;
    setPassDirection(dir);
    setThreatPhase('passing');
    setThreatStripMessage('HOLD STILL IN THE DARK — DO NOT TURN ON LIGHT...');
    audioEngine.play('threat_pass', dir);

    passingTimerRef.current = window.setTimeout(() => {
      if (useGameStore.getState().threatPhase !== 'passing') return;
      setThreatPhase('calm');
      setThreatStripMessage(null);
      resetNoiseMeter();
      onReliefMessage('Footsteps fading into the corridor... safe to turn flashlight back on.');
    }, PASSING_DURATION_MS);
  }, [clearTimers, setThreatPhase, resetNoiseMeter, onReliefMessage]);

  // Start the "KILL YOUR FLASHLIGHT" warning event (Horror Mode only)
  const beginFlashlightWarning = useCallback(
    (bypassCooldown = false) => {
      const st = useGameStore.getState();
      if (st.intensity !== 'horror' || st.screen !== 'explore' || st.escaped || st.timedOut) {
        return;
      }
      if (st.threatPhase !== 'calm' && st.threatPhase !== 'stalking') return;
      if (!bypassCooldown && st.isAttackOnCooldown()) return;

      clearTimers();
      const elapsed = activeCase.durationSec - st.remainingSec;
      lastEventElapsedRef.current = elapsed;

      setStalkRoomId(null);
      setThreatPhase('warning');
      setThreatStripMessage('SOMETHING IS APPROACHING — TURN OFF FLASHLIGHT (LIGHT / F)');
      audioEngine.play('threat_approach');

      // Electromagnetic light flicker loop during warning phase
      const startTs = performance.now();
      const animateFlicker = (now: number) => {
        const t = (now - startTs) / 1000;
        const pulse =
          Math.sin(t * 24) * Math.sin(t * 7.3) > 0.35
            ? 0.22
            : 0.92 + Math.sin(t * 15) * 0.14;
        setFlickerOverride(pulse);
        setWarningShake(Math.min(0.24, t * 0.06));
        flickerRafRef.current = requestAnimationFrame(animateFlicker);
      };
      flickerRafRef.current = requestAnimationFrame(animateFlicker);

      // End of 4.0s grace window: if flashlight is STILL ON -> Jumpscare!
      warningTimerRef.current = window.setTimeout(() => {
        if (useGameStore.getState().threatPhase !== 'warning') return;
        if (flashlightRef.current) {
          clearTimers();
          setFlickerOverride(undefined);
          setWarningShake(0);
          setThreatStripMessage(null);
          setThreatPhase('jumpscare');
        } else {
          startPassingPhase();
        }
      }, WARNING_WINDOW_MS);
    },
    [activeCase.durationSec, clearTimers, setStalkRoomId, setThreatPhase, startPassingPhase]
  );

  // React immediately when player toggles flashlight during `warning` or `passing`
  useEffect(() => {
    if (intensity !== 'horror') return;

    if (threatPhase === 'warning' && !flashlightOn) {
      // Player killed flashlight within the grace window -> enter 2.9s darkness pass!
      startPassingPhase();
    } else if (threatPhase === 'passing' && flashlightOn) {
      // Turned flashlight back ON while entity was right in front of them -> Jumpscare!
      clearTimers();
      setThreatStripMessage(null);
      setThreatPhase('jumpscare');
    }
  }, [intensity, threatPhase, flashlightOn, clearTimers, setThreatPhase, startPassingPhase]);

  // Clean up flicker/messages whenever leaving warning/passing or game ends
  useEffect(() => {
    if (threatPhase === 'calm' || threatPhase === 'stalking' || escaped || timedOut) {
      if (threatPhase !== 'passing') {
        setThreatStripMessage(null);
      }
      setFlickerOverride(undefined);
      setWarningShake(0);
    }
    if (escaped || timedOut || screen !== 'explore') {
      clearTimers();
      setThreatStripMessage(null);
    }
  }, [threatPhase, escaped, timedOut, screen, clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  // Window Stalking trigger when entering Gen Bay or Archive Office (Horror Mode only)
  useEffect(() => {
    if (
      screen !== 'explore' ||
      intensity !== 'horror' ||
      escaped ||
      timedOut ||
      activeCloseupId !== null ||
      threatPhase !== 'calm'
    ) {
      return;
    }

    const room = activeCase.rooms.find((r) => r.id === currentRoomId);
    if (!room?.supportsStalking || !room.stalkWindowRect) {
      setStalkRoomId(null);
      return;
    }

    const elapsed = activeCase.durationSec - remainingSec;
    if (elapsed < 18 && noiseMeter < 0.22) {
      setStalkRoomId(null);
      return;
    }

    // Appear behind the frosted window with high probability after noise or mid-run
    const shouldAppear = noiseMeter >= 0.24 || (elapsed >= 35 && Math.random() < 0.65);
    if (shouldAppear) {
      setStalkRoomId(room.id);
      audioEngine.play('breathing_binaural', 0.42);
    } else {
      setStalkRoomId(null);
    }
    // Intentionally evaluated on room entry / closeup exit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRoomId, activeCloseupId, screen, intensity]);

  // Automatic Noise + Time Escalation Monitor (Horror Mode only; never during cooldown)
  useEffect(() => {
    if (
      screen !== 'explore' ||
      intensity !== 'horror' ||
      portraitPaused ||
      escaped ||
      timedOut ||
      threatPhase !== 'calm'
    ) {
      return;
    }

    if (isAttackOnCooldown()) return;

    const elapsed = activeCase.durationSec - remainingSec;
    const sinceLastEvent = elapsed - lastEventElapsedRef.current;

    // 1. Trigger from accumulated loud machine errors (2 loud faults = ~0.56+)
    if (noiseMeter >= 0.54 && sinceLastEvent >= 35) {
      beginFlashlightWarning(false);
      return;
    }

    // 2. Controlled tension beat mid-run so quiet players still experience suspense
    if (elapsed >= 120 && sinceLastEvent >= MIN_PASS_GAP_SEC && elapsed % 45 === 0) {
      beginFlashlightWarning(false);
    }
  }, [
    screen,
    intensity,
    portraitPaused,
    escaped,
    timedOut,
    threatPhase,
    noiseMeter,
    remainingSec,
    activeCase.durationSec,
    isAttackOnCooldown,
    beginFlashlightWarning,
  ]);

  const qaTriggerStalk = useCallback(() => {
    const st = useGameStore.getState();
    if (st.intensity !== 'horror') return;
    const room = activeCase.rooms.find((r) => r.id === st.currentRoomId);
    if (room?.supportsStalking) {
      setStalkRoomId(room.id);
      audioEngine.play('breathing_binaural', 0.45);
    } else {
      setStalkRoomId('room2_genbay');
    }
  }, [activeCase.rooms, setStalkRoomId]);

  const qaTriggerFlashlightWarning = useCallback(() => {
    beginFlashlightWarning(false);
  }, [beginFlashlightWarning]);

  return {
    flickerOverride,
    warningShake,
    threatStripMessage,
    passDirection,
    qaTriggerStalk,
    qaTriggerFlashlightWarning,
  };
}
