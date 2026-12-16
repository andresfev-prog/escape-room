interface IdleDirectionalArrowsProps {
  isIdle: boolean;
  pan: number;
  canPanHorizontally: boolean;
  hasLeftExit: boolean;
  hasRightExit: boolean;
  onNudgeLeft: () => void;
  onNudgeRight: () => void;
}

/**
 * Intelligent idle-only directional chevrons:
 * Completely invisible while the player explores or moves the flashlight;
 * softly fades in (~24% max silver opacity) after ~3.5s of inactivity to orient subtly.
 */
export function IdleDirectionalArrows({
  isIdle,
  pan,
  canPanHorizontally,
  hasLeftExit,
  hasRightExit,
  onNudgeLeft,
  onNudgeRight,
}: IdleDirectionalArrowsProps) {
  const showLeft = isIdle && ((canPanHorizontally && pan > 0.06) || hasLeftExit);
  const showRight = isIdle && ((canPanHorizontally && pan < 0.94) || hasRightExit);

  return (
    <div className="idle-arrows-layer" aria-hidden={!isIdle}>
      <button
        type="button"
        className={`idle-arrow idle-arrow-left ${showLeft ? 'is-visible' : ''}`}
        tabIndex={showLeft ? 0 : -1}
        aria-label={pan > 0.08 ? 'Look left across room' : 'Move toward left passage'}
        onClick={onNudgeLeft}
      >
        <svg viewBox="0 0 24 44" width="24" height="44" aria-hidden="true">
          <path
            d="M17 6 L6 22 L17 38"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <button
        type="button"
        className={`idle-arrow idle-arrow-right ${showRight ? 'is-visible' : ''}`}
        tabIndex={showRight ? 0 : -1}
        aria-label={pan < 0.92 ? 'Look right across room' : 'Move toward right passage'}
        onClick={onNudgeRight}
      >
        <svg viewBox="0 0 24 44" width="24" height="44" aria-hidden="true">
          <path
            d="M7 6 L18 22 L7 38"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
