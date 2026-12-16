import { useEffect, useRef, useState } from 'preact/hooks';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';

interface StaffResetHoldProps {
  onReset: () => void;
  label?: string;
}

const HOLD_MS = 3000;

/**
 * Discreet 3.0-second continuous hold gesture embedded into the diegetic serial plate
 * (e.g. UNIT-B4). Accidental taps do nothing; holding 3s silently returns to the Monitor Lobby.
 */
export function StaffResetHold({ onReset, label = 'UNIT-B4' }: StaffResetHoldProps) {
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number | null>(null);

  const stopHold = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    startRef.current = null;
    setProgress(0);
  };

  useEffect(() => stopHold, []);

  const beginHold = () => {
    startRef.current = performance.now();
    const tick = (now: number) => {
      if (startRef.current === null) return;
      const pct = Math.min(1, (now - startRef.current) / HOLD_MS);
      setProgress(pct);
      if (pct >= 1) {
        stopHold();
        audioEngine.play('switch_heavy');
        onReset();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const radius = 11;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <button
      type="button"
      className="staff-reset-plate"
      aria-label="Staff Reset: press and hold for 3 seconds to return to Monitor Lobby"
      title="Staff Reset (Hold 3s)"
      onPointerDown={beginHold}
      onPointerUp={stopHold}
      onPointerLeave={stopHold}
      onPointerCancel={stopHold}
    >
      <span className="staff-ring-wrap" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 26 26">
          <circle
            cx="13"
            cy="13"
            r={radius}
            fill="none"
            stroke="rgba(140,150,160,0.22)"
            strokeWidth="2"
          />
          {progress > 0 && (
            <circle
              cx="13"
              cy="13"
              r={radius}
              fill="none"
              stroke="#E2DDD2"
              strokeWidth="2.4"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 13 13)"
            />
          )}
        </svg>
      </span>
      <span className="staff-serial-text">{label}</span>
    </button>
  );
}
