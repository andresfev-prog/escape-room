import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { CaseManifest } from '../../cases/types';
import { useGameStore } from '../state/gameStore';
import { preloadSceneTexturePair } from '../renderer/proceduralScenes';
import { audioEngine } from '../audio/OfflineAudioEngine';

/** Real 3.8s approaching footsteps & breathing crescendo before shadow crossing */
const WARNING_WINDOW_MS = 3800;
const PASSING_DURATION_MS = 3050;
/** Mandatory cooldown (115-135s) after successful evasion -> paced 2-3 encounters per 10:00 run */
const EVASION_COOLDOWN_MIN_SEC = 115;
const EVASION_COOLDOWN_SPAN_SEC = 21;
/** Grace period after closing Field Notes before any attack can trigger */
const FIELD_NOTES_GRACE_MS = 4000;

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
  /** Manually trigger entity catch Game Over (available in ?debug=qa mode) */
  qaTriggerCaught: () => void;
}

/**
 * Coordinates Horror Mode vs. Soft Mode threat escalation:
 * - Soft Mode: ZERO enemy spawns, ZERO jumpscares, ZERO fatal catches.
 * - Horror Mode: Human-scale window stalking in Gen Bay & Archive Office, paced 2-3
 *   "KILL YOUR FLASHLIGHT" survival encounters per 10:00 run (115-135s cooldown after
 *   every successful evasion, NEVER during Field Notes + 4s post-close grace window,
 *   full 3.8s approaching audio crescendo before passing). Failing flashlight evasion
 *   triggers the unified fatal blackout -> 3D jumpscare -> SIGNAL LOST Game Over sequence.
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
    fieldNotesOpen,
    flashlightOn,
    noiseMeter,
    remainingSec,
    portraitPaused,
    escaped,
    defeatCause,
    threatPhase,
    setThreatPhase,
    setStalkRoomId,
    setEncounterCooldown,
    triggerDefeat,
    isAttackOnCooldown,
    resetNoiseMeter,
    toggleFlashlight,
  } = useGameStore();

  const [flickerOverride, setFlickerOverride] = useState<number | undefined>(undefined);
  const [warningShake, setWarningShake] = useState(0);
  const [threatStripMessage, setThreatStripMessage] = useState<string | null>(null);
  const [passDirection, setPassDirection] = useState<1 | -1>(1);

  const warningTimerRef = useRef<number | null>(null);
  const passingTimerRef = useRef<number | null>(null);
  const flickerRafRef = useRef<number | null>(null);
  const nextPassDirRef = useRef<1 | -1>(1);
  const prevNotesOpenRef = useRef(fieldNotesOpen);
  const notesClosedAtMsRef = useRef<number>(0);
  const flashlightRef = useRef(flashlightOn);
  flashlightRef.current = flashlightOn;

  const isEnded = escaped || defeatCause !== null;

  // Track exact moment Field Notes closes to enforce mandatory 4s post-reading grace period
  useEffect(() => {
    if (prevNotesOpenRef.current && !fieldNotesOpen) {
      notesClosedAtMsRef.current = performance.now();
    }
    prevNotesOpenRef.current = fieldNotesOpen;
  }, [fieldNotesOpen]);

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
    if (activeCase.threat.stalkSilhouetteAltImage) {
      const i1b = new Image();
      i1b.src = activeCase.threat.stalkSilhouetteAltImage;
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
    if (screen !== 'explore' || isEnded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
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
  }, [screen, isEnded, toggleFlashlight]);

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
      const st = useGameStore.getState();
      if (st.threatPhase !== 'passing' || st.defeatCause !== null || st.escaped) return;
      setThreatPhase('calm');
      setThreatStripMessage(null);
      resetNoiseMeter();
      // Mandatory 115-135s cooldown after EVERY successful evasion (paced 2-3 events per 10:00)
      const evasionCooldown =
        EVASION_COOLDOWN_MIN_SEC + Math.floor(Math.random() * EVASION_COOLDOWN_SPAN_SEC);
      setEncounterCooldown(evasionCooldown);
      onReliefMessage('Footsteps fading into the corridor... safe to turn flashlight back on.');
    }, PASSING_DURATION_MS);
  }, [clearTimers, setThreatPhase, resetNoiseMeter, setEncounterCooldown, onReliefMessage]);

  // Start the full 3.8s "KILL YOUR FLASHLIGHT" warning crescendo (Horror Mode only)
  const beginFlashlightWarning = useCallback(
    (bypassCooldown = false) => {
      const st = useGameStore.getState();
      if (st.intensity !== 'horror' || st.screen !== 'explore' || st.escaped || st.defeatCause !== null) {
        return;
      }
      if (st.threatPhase !== 'calm' && st.threatPhase !== 'stalking') return;
      // Never start an attack while Field Notes is open (nor during 4s post-close grace period)
      if (!bypassCooldown) {
        if (st.fieldNotesOpen) return;
        if (performance.now() - notesClosedAtMsRef.current < FIELD_NOTES_GRACE_MS) return;
        if (st.isAttackOnCooldown()) return;
      } else if (st.fieldNotesOpen) {
        return;
      }

      clearTimers();
      setStalkRoomId(null);
      setThreatPhase('warning');
      setThreatStripMessage(
        flashlightRef.current
          ? 'SOMETHING IS APPROACHING — TURN OFF FLASHLIGHT (LIGHT / F)'
          : 'FOOTSTEPS DRAWING CLOSER — STAY IN THE DARK...'
      );
      audioEngine.play('threat_approach');

      // Electromagnetic light flicker loop during the full 3.8s approach crescendo
      const startTs = performance.now();
      const animateFlicker = (now: number) => {
        const t = (now - startTs) / 1000;
        const pulse =
          Math.sin(t * 24) * Math.sin(t * 7.3) > 0.35
            ? 0.2
            : 0.92 + Math.sin(t * 15) * 0.14;
        setFlickerOverride(pulse);
        setWarningShake(Math.min(0.24, t * 0.065));
        flickerRafRef.current = requestAnimationFrame(animateFlicker);
      };
      flickerRafRef.current = requestAnimationFrame(animateFlicker);

      // End of full 3.8s approach buildup:
      // - Flashlight OFF -> enemy sweeps harmlessly past in darkness (`passing`)
      // - Flashlight ON  -> fatal blackout -> 3D Stereoscopic Jumpscare -> SIGNAL LOST Game Over!
      warningTimerRef.current = window.setTimeout(() => {
        const cur = useGameStore.getState();
        if (cur.threatPhase !== 'warning' || cur.defeatCause !== null || cur.escaped) return;
        if (flashlightRef.current) {
          clearTimers();
          setFlickerOverride(undefined);
          setWarningShake(0);
          setThreatStripMessage(null);
          triggerDefeat('caught');
        } else {
          startPassingPhase();
        }
      }, WARNING_WINDOW_MS);
    },
    [clearTimers, setStalkRoomId, setThreatPhase, startPassingPhase, triggerDefeat]
  );

  // React to flashlight toggles during `warning` (preserve full 3.8s buildup)
  // and during `passing` (turning light BACK ON while entity is right in front -> fatal catch!)
  useEffect(() => {
    if (intensity !== 'horror' || isEnded) return;

    if (threatPhase === 'warning') {
      setThreatStripMessage(
        flashlightOn
          ? 'SOMETHING IS APPROACHING — TURN OFF FLASHLIGHT (LIGHT / F)'
          : 'FOOTSTEPS DRAWING CLOSER — STAY IN THE DARK...'
      );
    } else if (threatPhase === 'passing' && flashlightOn) {
      clearTimers();
      setThreatStripMessage(null);
      triggerDefeat('caught');
    }
  }, [intensity, isEnded, threatPhase, flashlightOn, clearTimers, triggerDefeat]);

  // Clean up flicker/messages whenever leaving warning/passing or game ends
  useEffect(() => {
    if (threatPhase === 'calm' || threatPhase === 'stalking' || isEnded) {
      if (threatPhase !== 'passing') {
        setThreatStripMessage(null);
      }
      setFlickerOverride(undefined);
      setWarningShake(0);
    }
    if (isEnded || screen !== 'explore') {
      clearTimers();
      setThreatStripMessage(null);
    }
  }, [threatPhase, isEnded, screen, clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  // Window Stalking trigger when entering Gen Bay or Archive Office (Horror Mode only)
  useEffect(() => {
    if (
      screen !== 'explore' ||
      intensity !== 'horror' ||
      isEnded ||
      fieldNotesOpen ||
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

  // Automatic Noise + Time Escalation Monitor (paced to 2-3 tense encounters per 10:00 run)
  useEffect(() => {
    if (
      screen !== 'explore' ||
      intensity !== 'horror' ||
      portraitPaused ||
      fieldNotesOpen ||
      isEnded ||
      threatPhase !== 'calm'
    ) {
      return;
    }

    if (performance.now() - notesClosedAtMsRef.current < FIELD_NOTES_GRACE_MS) return;
    if (isAttackOnCooldown()) return;

    const elapsed = activeCase.durationSec - remainingSec;

    // 1. Trigger from accumulated loud machine errors (2 loud faults = ~0.58+)
    if (noiseMeter >= 0.56 && elapsed >= 45) {
      beginFlashlightWarning(false);
      return;
    }

    // 2. Paced ambient tension beat (~2.5 min in, then governed by 115-135s cooldown -> 2-3 total)
    if (elapsed >= 145 && elapsed % 40 === 0) {
      beginFlashlightWarning(false);
    }
  }, [
    screen,
    intensity,
    portraitPaused,
    fieldNotesOpen,
    isEnded,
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
      const firstStalkRoom = activeCase.rooms.find((r) => r.supportsStalking);
      if (firstStalkRoom) setStalkRoomId(firstStalkRoom.id);
    }
  }, [activeCase.rooms, setStalkRoomId]);

  const qaTriggerFlashlightWarning = useCallback(() => {
    beginFlashlightWarning(false);
  }, [beginFlashlightWarning]);

  const qaTriggerCaught = useCallback(() => {
    if (useGameStore.getState().intensity !== 'horror') return;
    clearTimers();
    setThreatStripMessage(null);
    triggerDefeat('caught');
  }, [clearTimers, triggerDefeat]);

  return {
    flickerOverride,
    warningShake,
    threatStripMessage,
    passDirection,
    qaTriggerStalk,
    qaTriggerFlashlightWarning,
    qaTriggerCaught,
  };
}
