import { useEffect, useRef, useState } from 'preact/hooks';
import type { NormalizedRect } from '../../cases/types';
import { audioEngine } from '../audio/OfflineAudioEngine';

interface WindowStalkOverlayProps {
  windowRect: NormalizedRect;
  windowClipPath?: string;
  silhouetteImage: string;
  lightSceneU: number;
  lightSceneV: number;
  flashlightOn: boolean;
  onVanishComplete: () => void;
}

/**
 * Projects `enemy_stalk_silhouette.webp` at true human scale (~48-54% of window height)
 * strictly clipped behind the perspective dirty glass windows of `room2_genbay` and
 * `room4_office` (Horror Mode only).
 * Never stays frozen: automatically recedes into the shadows after ~3.6-4.5 s OR
 * immediately retreats when illuminated by the player's flashlight.
 */
export function WindowStalkOverlay({
  windowRect,
  windowClipPath,
  silhouetteImage,
  lightSceneU,
  lightSceneV,
  flashlightOn,
  onVanishComplete,
}: WindowStalkOverlayProps) {
  const [retreating, setRetreating] = useState(false);
  const litAccumRef = useRef(0);
  const retreatingRef = useRef(false);
  const retreatDoneTimerRef = useRef<number | null>(null);

  const isAimedAtWindow =
    flashlightOn &&
    lightSceneU >= windowRect.x - 0.02 &&
    lightSceneU <= windowRect.x + windowRect.w + 0.02 &&
    lightSceneV >= windowRect.y - 0.02 &&
    lightSceneV <= windowRect.y + windowRect.h + 0.02;

  const beginRetreat = (wasSpotted: boolean) => {
    if (retreatingRef.current) return;
    retreatingRef.current = true;
    setRetreating(true);
    if (wasSpotted) {
      audioEngine.play('step_walk', 0.45);
    }
    retreatDoneTimerRef.current = window.setTimeout(() => {
      onVanishComplete();
    }, 980);
  };

  // Auto-retreat timer (3.6 - 4.4s) so the entity NEVER stays statically frozen in the window
  useEffect(() => {
    const stayMs = 3600 + Math.floor(Math.random() * 850);
    const autoId = window.setTimeout(() => {
      beginRetreat(false);
    }, stayMs);

    return () => {
      window.clearTimeout(autoId);
      if (retreatDoneTimerRef.current !== null) {
        window.clearTimeout(retreatDoneTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Faster retreat if player shines flashlight directly on the window glass
  useEffect(() => {
    if (retreatingRef.current) return;
    if (!isAimedAtWindow) {
      litAccumRef.current = Math.max(0, litAccumRef.current - 110);
      return;
    }

    const id = window.setInterval(() => {
      litAccumRef.current += 100;
      if (litAccumRef.current >= 550 && !retreatingRef.current) {
        beginRetreat(true);
      }
    }, 100);

    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAimedAtWindow]);

  // Subtle recessed depth parallax behind the dirty glass pane
  const parallaxPx = (lightSceneU - (windowRect.x + windowRect.w * 0.5)) * -14;

  return (
    <div
      className={`window-stalk-clip ${retreating ? 'is-retreating' : ''} ${isAimedAtWindow ? 'is-illuminated' : ''}`}
      data-window-stalk={retreating ? 'retreating' : 'active'}
      aria-hidden="true"
      style={{
        left: `${windowRect.x * 100}%`,
        top: `${windowRect.y * 100}%`,
        width: `${windowRect.w * 100}%`,
        height: `${windowRect.h * 100}%`,
        ...(windowClipPath ? { clipPath: windowClipPath } : {}),
      }}
    >
      <div
        className="window-stalk-figure"
        style={{
          transform: retreating
            ? `translate3d(${(parallaxPx + 14).toFixed(1)}px, 9%, 0) scale(0.76)`
            : `translate3d(${parallaxPx.toFixed(1)}px, 0, 0) scale(1)`,
        }}
      >
        <img
          src={silhouetteImage}
          alt=""
          className="window-stalk-img"
          draggable={false}
        />
      </div>
    </div>
  );
}
