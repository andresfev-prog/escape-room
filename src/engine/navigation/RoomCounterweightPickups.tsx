import type { RemovableWeightSpec } from '../../cases/physics-blackout/rngGenerator';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../renderer/duboisColor';

interface RoomCounterweightPickupsProps {
  weights: RemovableWeightSpec[];
  currentRoomId: string;
  collectedWeightIds: string[];
  lightSceneU: number;
  lightSceneV: number;
  flashlightOn: boolean;
  anaglyphEnabled: boolean;
  debugCoords: boolean;
  wasDragRef: { current: boolean };
  onCollect: (weight: RemovableWeightSpec) => void;
}

/**
 * Renders uncollected physical cast-iron counterweights directly onto calibrated real
 * surfaces inside the 21:9 room scene (.scene-projected-layer).
 * - Dubois 3D anaglyph safe (desaturated iron/bone/amber palette via toDuboisOverlayColor)
 * - Reacts dynamically to flashlight proximity with a warm metallic glint slightly
 *   brighter than paper note glints so players spot weights naturally while exploring.
 * - Immediately disappears from the room once collected and persists across Checkpoint Recovery.
 */
export function RoomCounterweightPickups({
  weights,
  currentRoomId,
  collectedWeightIds,
  lightSceneU,
  lightSceneV,
  flashlightOn,
  anaglyphEnabled,
  debugCoords,
  wasDragRef,
  onCollect,
}: RoomCounterweightPickupsProps) {
  const visibleWeights = weights.filter(
    (w) =>
      !w.startsOnShelf &&
      w.worldLocation?.roomId === currentRoomId &&
      !collectedWeightIds.includes(w.id)
  );

  if (visibleWeights.length === 0) return null;

  const colBone = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);
  const colAmber = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const colSteel = toDuboisOverlayColor(DIEGETIC_PALETTE.steelLight, anaglyphEnabled);

  return (
    <>
      {visibleWeights.map((w, idx) => {
        const loc = w.worldLocation!;
        const cx = loc.x + loc.w * 0.5;
        const cy = loc.y + loc.h * 0.5;
        const dx = (cx - lightSceneU) * 2.1; // aspect-weighted for 21:9 panoramic scene
        const dy = cy - lightSceneV;
        const dist = Math.hypot(dx, dy);
        const litBoost = flashlightOn ? Math.max(0, 1 - dist / 0.58) : 0;

        const delaySec = ((idx + 1) * 0.95) % 3.8;
        const durationSec = 3.6 + (idx % 2) * 0.55;
        const bodyBrightness = flashlightOn ? 0.58 + litBoost * 0.58 : 0.24;

        return (
          <button
            key={w.id}
            type="button"
            className={`room-weight-pickup ${debugCoords ? 'is-debug' : ''}`}
            data-room-weight={w.id}
            data-weight-label={w.displayLabel}
            aria-label={`Collect counterweight ${w.displayLabel} (${loc.locationLabel})`}
            style={{
              left: `${loc.x * 100}%`,
              top: `${loc.y * 100}%`,
              width: `${loc.w * 100}%`,
              height: `${loc.h * 100}%`,
              '--glint-boost': litBoost.toFixed(3),
              '--glint-delay': `${delaySec.toFixed(2)}s`,
              '--glint-duration': `${durationSec.toFixed(2)}s`,
              '--weight-brightness': bodyBrightness.toFixed(3),
            } as Record<string, string>}
            onClick={(e) => {
              if (wasDragRef.current) {
                e.preventDefault();
                return;
              }
              onCollect(w);
            }}
          >
            <svg
              viewBox="0 0 64 82"
              className="room-weight-svg"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={`rwIron-${w.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#1d2126" />
                  <stop offset="26%" stopColor="#4c545c" />
                  <stop offset="54%" stopColor="#32383e" />
                  <stop offset="84%" stopColor="#1b2024" />
                  <stop offset="100%" stopColor="#111418" />
                </linearGradient>
                <linearGradient id={`rwRing-${w.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={colBone} />
                  <stop offset="50%" stopColor={colSteel} />
                  <stop offset="100%" stopColor="#2b3036" />
                </linearGradient>
                <radialGradient id={`rwShadow-${w.id}`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#040507" stopOpacity="0.92" />
                  <stop offset="68%" stopColor="#040507" stopOpacity="0.58" />
                  <stop offset="100%" stopColor="#040507" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Soft grounded ambient-occlusion contact shadow on concrete/metal surface */}
              <ellipse cx="32" cy="73" rx="28" ry="7.2" fill={`url(#rwShadow-${w.id})`} />

              {/* Forged top lifting ring & collar */}
              <circle
                cx="32"
                cy="15"
                r="6.5"
                fill="none"
                stroke={`url(#rwRing-${w.id})`}
                strokeWidth="3.2"
              />
              <rect
                x="22"
                y="20.5"
                width="20"
                height="5.5"
                rx="1.5"
                fill="#24292e"
                stroke="#646d75"
                strokeWidth="1"
              />

              {/* Tapered cast-iron body matching CounterweightLockView silhouette */}
              <path
                d="M 13 26 L 51 26 L 57 64 L 59 70 L 5 70 L 7 64 Z"
                fill={`url(#rwIron-${w.id})`}
                stroke="#6b747d"
                strokeWidth="1.4"
              />

              {/* Top specular metallic shoulder highlight */}
              <line
                x1="15"
                y1="28.2"
                x2="49"
                y2="28.2"
                stroke={colBone}
                strokeOpacity="0.52"
                strokeWidth="1.5"
              />

              {/* Recessed stamped face panel */}
              <path
                d="M 16.5 32.5 H 47.5 L 51 60 H 13 Z"
                fill="#0f1216"
                fillOpacity="0.38"
                stroke="#090b0d"
                strokeOpacity="0.6"
                strokeWidth="1"
              />

              {/* Bottom flange ridge */}
              <line x1="7" y1="65" x2="57" y2="65" stroke="#0c0e11" strokeWidth="1.8" />

              {/* Embossed metallic weight stamp */}
              <text
                x="32"
                y="49.5"
                textAnchor="middle"
                fill="#06080a"
                fontSize="11"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {w.displayLabel}
              </text>
              <text
                x="32"
                y="50.5"
                textAnchor="middle"
                fill={colAmber}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {w.displayLabel}
              </text>
            </svg>

            {/* Warm metallic specular glint — slightly brighter than paper notes under flashlight */}
            <span
              className="weight-warm-glint"
              style={{
                '--glint-amber': colAmber,
                '--glint-bone': colBone,
              } as Record<string, string>}
              aria-hidden="true"
            >
              <span className="weight-glint-core" />
              <span className="weight-glint-flare-h" />
              <span className="weight-glint-flare-v" />
            </span>

            {debugCoords && (
              <span className="debug-hotspot-tag" aria-hidden="true">
                {w.id}:{w.displayLabel}
              </span>
            )}
          </button>
        );
      })}
    </>
  );
}
