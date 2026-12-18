import type { Difficulty, RoomHotspot } from '../../cases/types';

interface SilverGlintHotspotsProps {
  hotspots: RoomHotspot[];
  difficulty: Difficulty;
  collectedClueIds: string[];
  lightSceneU: number;
  lightSceneV: number;
  flashlightOn: boolean;
  isIdle: boolean;
  debugCoords: boolean;
  wasDragRef: { current: boolean };
  onActivate: (hotspot: RoomHotspot) => void;
}

/**
 * Renders organic, non-intrusive hotspots pinned in normalized scene UV space [0..1]
 * inside the GPU-synced .scene-projected-layer.
 * Replaces neon circles with a subtle intermittent metallic silver glint that responds
 * softly when the flashlight cone sweeps across the object.
 */
export function SilverGlintHotspots({
  hotspots,
  difficulty,
  collectedClueIds,
  lightSceneU,
  lightSceneV,
  flashlightOn,
  isIdle,
  debugCoords,
  wasDragRef,
  onActivate,
}: SilverGlintHotspotsProps) {
  const visibleHotspots = hotspots.filter((hs) => {
    if (hs.difficultyOnly && hs.difficultyOnly !== difficulty) return false;
    if (hs.kind === 'clue' && collectedClueIds.includes(hs.targetId)) return false;
    return true;
  });

  return (
    <>
      {visibleHotspots.map((hs, idx) => {
        // Compute relative glint anchor inside the hotspot button box
        const relGlintX =
          ((hs.glintPoint.x - hs.rect.x) / Math.max(0.001, hs.rect.w)) * 100;
        const relGlintY =
          ((hs.glintPoint.y - hs.rect.y) / Math.max(0.001, hs.rect.h)) * 100;

        // Proximity to flashlight cone increases specular metallic glint organically
        const dx = (hs.glintPoint.x - lightSceneU) * 2.1; // aspect-weighted for 21:9
        const dy = hs.glintPoint.y - lightSceneV;
        const dist = Math.hypot(dx, dy);
        const coneRadius = hs.kind === 'clue' ? 0.56 : 0.44;
        const litBoost = flashlightOn ? Math.max(0, 1 - dist / coneRadius) : 0;

        // Stagger glint cadence so objects sparkle naturally and never blink in unison
        const delaySec = (idx * 1.15) % 4.6;
        const durationSec = hs.kind === 'clue' ? 3.5 + (idx % 3) * 0.45 : 4.2 + (idx % 3) * 0.65;

        return (
          <button
            key={hs.id}
            type="button"
            className={`room-hotspot kind-${hs.kind} ${debugCoords ? 'is-debug' : ''}`}
            data-hotspot-id={hs.id}
            data-hotspot-kind={hs.kind}
            aria-label={hs.label}
            style={{
              left: `${hs.rect.x * 100}%`,
              top: `${hs.rect.y * 100}%`,
              width: `${hs.rect.w * 100}%`,
              height: `${hs.rect.h * 100}%`,
              '--glint-boost': litBoost.toFixed(3),
              '--glint-delay': `${delaySec.toFixed(2)}s`,
              '--glint-duration': `${durationSec.toFixed(2)}s`,
            } as Record<string, string>}
            onClick={(e) => {
              if (wasDragRef.current) {
                e.preventDefault();
                return;
              }
              onActivate(hs);
            }}
          >
            {/* Subtle intermittent silver specular reflection */}
            <span
              className={`silver-glint ${hs.kind === 'clue' ? 'glint-clue' : ''}`}
              style={{
                left: `${Math.max(8, Math.min(92, relGlintX))}%`,
                top: `${Math.max(8, Math.min(92, relGlintY))}%`,
              }}
              aria-hidden="true"
            >
              <span className="glint-core" />
              <span className="glint-flare-h" />
              <span className="glint-flare-v" />
            </span>

            {/* Idle-only ultra-faint door whisper chevron (vanishes immediately on interaction) */}
            {hs.kind === 'door' && (
              <span
                className={`door-idle-cue ${isIdle ? 'is-visible' : ''}`}
                style={{
                  left: `${Math.max(15, Math.min(85, relGlintX))}%`,
                  top: `${Math.max(15, Math.min(85, relGlintY))}%`,
                }}
                aria-hidden="true"
              >
                {hs.directionHint === 'left' ? '‹' : hs.directionHint === 'right' ? '›' : '▲'}
              </span>
            )}

            {debugCoords && (
              <span className="debug-hotspot-tag" aria-hidden="true">
                {hs.id}
              </span>
            )}
          </button>
        );
      })}
    </>
  );
}
