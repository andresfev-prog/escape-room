import { useEffect, useState } from 'preact/hooks';
import type { CaseManifest, Difficulty } from '../../cases/types';
import type { ThreatPhase } from '../state/gameStore';
import { WebGL2AnaglyphCanvas } from '../renderer/WebGL2AnaglyphCanvas';
import { audioEngine } from '../audio/OfflineAudioEngine';

interface ThreatOverlaysProps {
  activeCase: CaseManifest;
  threatPhase: ThreatPhase;
  difficulty: Difficulty;
  anaglyphEnabled: boolean;
  stereoScale: number;
  onJumpscareDone: () => void;
  onRecoveryDone: () => void;
}

/**
 * Renders full-screen active Horror threat sequences:
 * - `passing`: pitch-dim veil with `enemy_pass_shadow.webp` sweeping across in darkness
 * - `jumpscare`: 2-frame high-res WebGL2 stereoscopic 3D pop-out (`0.85-1.0` hands/visor)
 *   + intense camera shake + school-headphone-limited stinger (< 3 Hz safe flash)
 * - `recovering`: Checkpoint Recovery notice preserving solved puzzles & Field Notes
 */
export function ThreatOverlays({
  activeCase,
  threatPhase,
  difficulty,
  anaglyphEnabled,
  stereoScale,
  onJumpscareDone,
  onRecoveryDone,
}: ThreatOverlaysProps) {
  const [jsFrameIndex, setJsFrameIndex] = useState<0 | 1>(0);
  const [jsStage, setJsStage] = useState<'cut' | 'frame1' | 'frame2'>('cut');
  const [strobeFlash, setStrobeFlash] = useState(false);

  // Orchestrate the 1.45s 2-frame Stereoscopic 3D Jumpscare timeline
  useEffect(() => {
    if (threatPhase !== 'jumpscare') {
      setJsStage('cut');
      setJsFrameIndex(0);
      setStrobeFlash(false);
      return;
    }

    setJsStage('cut');
    setJsFrameIndex(0);
    setStrobeFlash(false);

    // 140ms silence cut -> Frame 1 lunge + safe-limited audio stinger + 1st safe flash (< 3 Hz)
    const t1 = window.setTimeout(() => {
      setJsStage('frame1');
      setJsFrameIndex(0);
      setStrobeFlash(true);
      audioEngine.play('jumpscare_stinger');
    }, 140);

    const t1Off = window.setTimeout(() => setStrobeFlash(false), 260);

    // 520ms -> Frame 2 extreme close-up pop-out (depth 0.85..1.0) + 2nd safe flash
    const t2 = window.setTimeout(() => {
      setJsStage('frame2');
      setJsFrameIndex(1);
      setStrobeFlash(true);
    }, 540);

    const t2Off = window.setTimeout(() => setStrobeFlash(false), 670);

    // 1450ms -> transition to Checkpoint Recovery screen
    const tEnd = window.setTimeout(() => {
      onJumpscareDone();
    }, 1460);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t1Off);
      window.clearTimeout(t2);
      window.clearTimeout(t2Off);
      window.clearTimeout(tEnd);
    };
  }, [threatPhase, onJumpscareDone]);

  // Orchestrate the 2.2s Checkpoint Recovery screen
  useEffect(() => {
    if (threatPhase !== 'recovering') return;
    const id = window.setTimeout(() => {
      onRecoveryDone();
    }, 2200);
    return () => window.clearTimeout(id);
  }, [threatPhase, onRecoveryDone]);

  if (threatPhase === 'passing' && activeCase.threat.passShadowImage) {
    return (
      <div className="threat-passing-overlay" data-threat-overlay="passing" aria-hidden="true">
        <img
          src={activeCase.threat.passShadowImage}
          alt=""
          className="threat-passing-shadow"
          draggable={false}
        />
      </div>
    );
  }

  if (threatPhase === 'jumpscare') {
    const frames = activeCase.threat.jumpscareFrames;
    const frameScene = frames[jsFrameIndex] ?? frames[0];

    return (
      <div
        className="threat-jumpscare-overlay"
        data-threat-overlay="jumpscare"
        data-jumpscare-stage={jsStage}
        role="alert"
        aria-label="Entity attack"
      >
        {frameScene && (
          <WebGL2AnaglyphCanvas
            scene={frameScene}
            fitMode="cover"
            anaglyphEnabled={anaglyphEnabled}
            stereoScale={stereoScale}
            stereoBoost={jsStage === 'frame2' ? 1.42 : 1.25}
            flashlightOn={true}
            ambientLevel={0.72}
            lightRadius={0.98}
            dustAmount={0.35}
            zoom={jsStage === 'frame2' ? 1.15 : 1.07}
            zoomFocus={[0.5, 0.45]}
            shakeIntensity={jsStage === 'frame2' ? 1.0 : jsStage === 'frame1' ? 0.78 : 0}
            pannable={false}
            interactiveLight={false}
          />
        )}
        {jsStage === 'cut' && <div className="jumpscare-cut-veil" aria-hidden="true" />}
        {strobeFlash && <div className="jumpscare-safe-flash" aria-hidden="true" />}
      </div>
    );
  }

  if (threatPhase === 'recovering') {
    const penalty = activeCase.threat.checkpointPenaltySec[difficulty];
    return (
      <div
        className="checkpoint-recovery-overlay"
        data-threat-overlay="recovering"
        role="alertdialog"
        aria-modal="true"
        aria-label="Checkpoint recovery"
      >
        <div className="checkpoint-recovery-card">
          <p className="recovery-eyebrow">SECTOR B4-01 // EMERGENCY RECOVERY</p>
          <h1>CONSCIOUSNESS RECOVERED</h1>
          <p className="recovery-penalty">−{penalty}s TIME PENALTY</p>
          <p className="recovery-reassure">
            All solved systems and Field Notes preserved · {activeCase.threat.attackCooldownSec}s safe cooldown active
          </p>
        </div>
      </div>
    );
  }

  return null;
}
