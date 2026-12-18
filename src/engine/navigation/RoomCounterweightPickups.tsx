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
 * - Dubois 3D anaglyph safe (desaturated dark iron/bone/amber palette via toDuboisOverlayColor)
 * - Visually scaled (~52% of hit box) to realistic cast-iron proportion beside turbine, stool & desk,
 *   while preserving a generous >= 48x48 px invisible touch target for mobile/tablet play.
 * - Dark weathered metallic finish + grounded elliptical contact shadow; flashlight-reactive warm glint guides the eye.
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
        const cy = loc.y + loc.h * 0.72;
        const dx = (cx - lightSceneU) * 2.1; // aspect-weighted for 21:9 panoramic scene
        const dy = cy - lightSceneV;
        const dist = Math.hypot(dx, dy);
        const litBoost = flashlightOn ? Math.max(0, 1 - dist / 0.58) : 0;

        const delaySec = ((idx + 1) * 0.95) % 3.8;
        const durationSec = 3.6 + (idx % 2) * 0.55;
        // Darker bunker gloom integration when ambient, brightening naturally when flashlight beam sweeps over
        const bodyBrightness = flashlightOn ? 0.42 + litBoost * 0.62 : 0.16;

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
              viewBox="0 0 68 86"
              className="room-weight-svg"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={`rwIron-${w.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#121518" />
                  <stop offset="25%" stopColor="#353c43" />
                  <stop offset="52%" stopColor="#23282d" />
                  <stop offset="84%" stopColor="#14181c" />
                  <stop offset="100%" stopColor="#0b0d10" />
                </linearGradient>
                <linearGradient id={`rwRing-${w.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={colBone} />
                  <stop offset="48%" stopColor={colSteel} />
                  <stop offset="100%" stopColor="#20252a" />
                </linearGradient>
                <radialGradient id={`rwShadow-${w.id}`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#020304" stopOpacity="0.96" />
                  <stop offset="58%" stopColor="#030406" stopOpacity="0.68" />
                  <stop offset="100%" stopColor="#030406" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Soft wide ambient-occlusion elliptical floor shadow + tight contact core under base */}
              <ellipse cx="34" cy="76.5" rx="32" ry="8.5" fill={`url(#rwShadow-${w.id})`} />
              <ellipse cx="34" cy="74.5" rx="24" ry="3.8" fill="#020304" fillOpacity="0.92" />

              {/* Forged top lifting ring & collar */}
              <circle
                cx="34"
                cy="16"
                r="6.2"
                fill="none"
                stroke={`url(#rwRing-${w.id})`}
                strokeWidth="3.1"
              />
              <rect
                x="24"
                y="21.5"
                width="20"
                height="5.5"
                rx="1.5"
                fill="#1a1e23"
                stroke="#4f575f"
                strokeWidth="1"
              />

              {/* Tapered cast-iron body matching CounterweightLockView silhouette */}
              <path
                d="M 15 27 L 53 27 L 59 66 L 61 72 L 7 72 L 9 66 Z"
                fill={`url(#rwIron-${w.id})`}
                stroke="#4d555e"
                strokeWidth="1.35"
              />

              {/* Subtle top specular metallic edge */}
              <line
                x1="17"
                y1="29"
                x2="51"
                y2="29"
                stroke={colBone}
                strokeOpacity="0.38"
                strokeWidth="1.4"
              />

              {/* Recessed stamped face panel */}
              <path
                d="M 18.5 33.5 H 49.5 L 53 62 H 15 Z"
                fill="#0a0c0f"
                fillOpacity="0.46"
                stroke="#07090b"
                strokeOpacity="0.7"
                strokeWidth="1"
              />

              {/* Bottom flange ridge */}
              <line x1="9" y1="67" x2="59" y2="67" stroke="#080a0c" strokeWidth="1.8" />

              {/* Embossed metallic weight stamp (slightly muted into dark iron) */}
              <text
                x="34"
                y="51"
                textAnchor="middle"
                fill="#040507"
                fontSize="11.5"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {w.displayLabel}
              </text>
              <text
                x="34"
                y="52"
                textAnchor="middle"
                fill={colAmber}
                fillOpacity="0.86"
                fontSize="11.5"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {w.displayLabel}
              </text>
            </svg>

            {/* Warm metallic specular glint anchored on the smaller weight's upper shoulder */}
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
