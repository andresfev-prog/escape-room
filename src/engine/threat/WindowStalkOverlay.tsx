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
 * Projects `enemy_stalk_silhouette.webp` strictly behind the dirty glass windows of
 * `room2_genbay` and `room4_office` (in Horror Mode only).
 * Applies recessed depth parallax and slides/fades away when the player shines
 * their flashlight directly onto the window glass.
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
  const [vanishing, setVanishing] = useState(false);
  const litAccumRef = useRef(0);
  const vanishedRef = useRef(false);

  const isAimedAtWindow =
    flashlightOn &&
    lightSceneU >= windowRect.x - 0.02 &&
    lightSceneU <= windowRect.x + windowRect.w + 0.02 &&
    lightSceneV >= windowRect.y - 0.02 &&
    lightSceneV <= windowRect.y + windowRect.h + 0.02;

  useEffect(() => {
    if (vanishedRef.current) return;
    if (!isAimedAtWindow) {
      litAccumRef.current = Math.max(0, litAccumRef.current - 120);
      return;
    }

    const id = window.setInterval(() => {
      litAccumRef.current += 100;
      if (litAccumRef.current >= 700 && !vanishedRef.current) {
        vanishedRef.current = true;
        setVanishing(true);
        audioEngine.play('click_metal', 0.45);
        window.setTimeout(() => {
          onVanishComplete();
        }, 620);
      }
    }, 100);

    return () => window.clearInterval(id);
  }, [isAimedAtWindow, onVanishComplete]);

  // Recessed parallax behind the glass pane
  const parallaxPx = (lightSceneU - (windowRect.x + windowRect.w * 0.5)) * -18;

  return (
    <div
      className={`window-stalk-clip ${vanishing ? 'is-vanishing' : ''} ${isAimedAtWindow ? 'is-illuminated' : ''}`}
      data-window-stalk="active"
      aria-hidden="true"
      style={{
        left: `${windowRect.x * 100}%`,
        top: `${windowRect.y * 100}%`,
        width: `${windowRect.w * 100}%`,
        height: `${windowRect.h * 100}%`,
        ...(windowClipPath ? { clipPath: windowClipPath } : {}),
      }}
    >
      <img
        src={silhouetteImage}
        alt=""
        className="window-stalk-img"
        draggable={false}
        style={{
          transform: `translate3d(${(vanishing ? parallaxPx + 42 : parallaxPx).toFixed(1)}px, 0, 0)`,
        }}
      />
    </div>
  );
}
