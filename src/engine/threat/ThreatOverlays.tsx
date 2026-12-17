import { useEffect, useRef, useState } from 'preact/hooks';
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
  /** Direction of the passing shadow sweep (+1 left->right, -1 right->left) matching stereo audio */
  passDirection?: 1 | -1;
  onJumpscareDone: () => void;
  onRecoveryDone: () => void;
}

const PASS_DURATION_MS = 3000;

/**
 * Renders full-screen active Horror threat sequences:
 * - `passing`: full edge-to-edge corridor traversal of `enemy_pass_shadow.webp` with
 *   rhythmic vertical heavy-footstep bobbing and mid-crossing proximity swell synced to
 *   stereo-panned `09_pass_by` + slowed `08_heavy_steps`.
 * - `jumpscare`: 2-frame high-res WebGL2 stereoscopic 3D pop-out (`0.85-1.0` hands/visor)
 *   + intense camera shake + deep school-headphone-limited `10_jumpscare` roar (< 3 Hz flash).
 * - `recovering`: Checkpoint Recovery notice preserving solved puzzles & Field Notes.
 */
export function ThreatOverlays({
  activeCase,
  threatPhase,
  difficulty,
  anaglyphEnabled,
  stereoScale,
  passDirection = 1,
  onJumpscareDone,
  onRecoveryDone,
}: ThreatOverlaysProps) {
  const [jsFrameIndex, setJsFrameIndex] = useState<0 | 1>(0);
  const [jsStage, setJsStage] = useState<'cut' | 'frame1' | 'frame2'>('cut');
  const [strobeFlash, setStrobeFlash] = useState(false);

  // Live 60 FPS stride transform for `passing` shadow
  const passImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (threatPhase !== 'passing') return;
    let rafId = 0;
    const startTs = performance.now();

    const animatePass = (now: number) => {
      const el = passImgRef.current;
      const elapsed = now - startTs;
      const t = Math.max(0, Math.min(1, elapsed / PASS_DURATION_MS));

      if (el) {
        // Smooth full-viewport traversal from -58% off-edge across 0% to +58% opposite edge
        const xPct = passDirection > 0 ? -58 + t * 116 : 58 - t * 116;
        // Rhythmic heavy-boot vertical stride bob (~4 heavy footsteps across 3.0s)
        const bobPx = Math.abs(Math.sin(t * Math.PI * 3.8)) * -24 + 10;
        // Slight lean & proximity scale swell peaking as entity passes directly in front of player
        const proximity = Math.sin(t * Math.PI);
        const scale = 0.94 + proximity * 0.2;
        const flipX = passDirection < 0 ? -1 : 1;
        // Soft natural entry/exit alpha curve
        const alpha = Math.min(1, t * 4.5) * Math.min(1, (1 - t) * 4.2) * 0.9;

        el.style.opacity = alpha.toFixed(3);
        el.style.transform = `translate3d(${xPct.toFixed(2)}%, ${bobPx.toFixed(1)}px, 0) scale(${(scale * flipX).toFixed(3)}, ${scale.toFixed(3)})`;
      }

      if (t < 1) {
        rafId = requestAnimationFrame(animatePass);
      }
    };

    rafId = requestAnimationFrame(animatePass);
    return () => cancelAnimationFrame(rafId);
  }, [threatPhase, passDirection]);

  // Orchestrate the 1.46s 2-frame Stereoscopic 3D Jumpscare timeline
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

    // 140ms silence cut -> Frame 1 lunge + real deep 10_jumpscare roar + 1st safe flash (< 3 Hz)
    const t1 = window.setTimeout(() => {
      setJsStage('frame1');
      setJsFrameIndex(0);
      setStrobeFlash(true);
      audioEngine.play('jumpscare_stinger');
    }, 140);

    const t1Off = window.setTimeout(() => setStrobeFlash(false), 260);

    // 540ms -> Frame 2 extreme close-up pop-out (depth 0.85..1.0) + 2nd safe flash
    const t2 = window.setTimeout(() => {
      setJsStage('frame2');
      setJsFrameIndex(1);
      setStrobeFlash(true);
    }, 540);

    const t2Off = window.setTimeout(() => setStrobeFlash(false), 670);

    // 1460ms -> transition to Checkpoint Recovery screen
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
      <div
        className="threat-passing-overlay"
        data-threat-overlay="passing"
        data-pass-dir={passDirection > 0 ? 'ltr' : 'rtl'}
        aria-hidden="true"
      >
        <img
          ref={passImgRef}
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
