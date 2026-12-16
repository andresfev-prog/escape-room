import { useEffect, useState } from 'preact/hooks';
import { useGameStore } from '../engine/state/gameStore';

/**
 * Diegetic Portrait Orientation Guard for mobile phones & tablets.
 * Activates whenever a compact/touch viewport is held vertically (height > width),
 * pausing the 10:00 countdown safely without losing any exploration or puzzle state.
 */
export function PortraitGuard() {
  const setPortraitPaused = useGameStore((s) => s.setPortraitPaused);
  const [isPortraitBlocked, setIsPortraitBlocked] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const evaluate = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isCoarse = window.matchMedia('(pointer: coarse)').matches;
      const narrowOrTouch = isCoarse || w <= 760;
      const blocked = narrowOrTouch && h > w + 24;
      setIsPortraitBlocked(blocked);
      setPortraitPaused(blocked);
    };

    evaluate();
    window.addEventListener('resize', evaluate);
    window.addEventListener('orientationchange', evaluate);
    return () => {
      window.removeEventListener('resize', evaluate);
      window.removeEventListener('orientationchange', evaluate);
      setPortraitPaused(false);
    };
  }, [setPortraitPaused]);

  if (!isPortraitBlocked) return null;

  return (
    <div
      className="portrait-guard"
      role="alertdialog"
      aria-modal="true"
      aria-label="Rotate device to landscape orientation"
    >
      <div className="portrait-guard-card">
        <div className="portrait-rotate-icon" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="58" height="58">
            <rect
              x="18"
              y="8"
              width="28"
              height="48"
              rx="4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
            />
            <circle cx="32" cy="49" r="2" fill="currentColor" />
            <path
              d="M50 20 A18 18 0 0 1 52 40"
              fill="none"
              stroke="#D8C89E"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <polygon points="56,38 49,43 48,35" fill="#D8C89E" />
          </svg>
        </div>
        <p className="portrait-eyebrow">SUB-LEVEL B4 // VIEWPORT LOCK</p>
        <h2>ROTATE DEVICE TO LANDSCAPE</h2>
        <p className="portrait-sub">
          Turn your phone or tablet sideways to continue. Your timer and progress are safely paused.
        </p>
      </div>
    </div>
  );
}
