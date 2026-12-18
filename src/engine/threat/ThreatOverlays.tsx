import { useEffect, useRef } from 'preact/hooks';
import type { CaseManifest } from '../../cases/types';
import type { ThreatPhase } from '../state/gameStore';

interface ThreatOverlaysProps {
  activeCase: CaseManifest;
  threatPhase: ThreatPhase;
  /** Direction of the passing shadow sweep (+1 left->right, -1 right->left) matching stereo audio */
  passDirection?: 1 | -1;
}

const PASS_DURATION_MS = 3000;

/**
 * Renders the full-screen active Horror passing shadow during survival evasions:
 * full edge-to-edge corridor traversal of `enemy_pass_shadow.webp` with rhythmic heavy-footstep
 * vertical bobbing and mid-crossing proximity swell synced to stereo-panned `09_pass_by`.
 */
export function ThreatOverlays({
  activeCase,
  threatPhase,
  passDirection = 1,
}: ThreatOverlaysProps) {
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

  return null;
}
