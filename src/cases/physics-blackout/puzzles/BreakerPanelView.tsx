import { useState } from 'preact/hooks';
import type { BreakerPuzzleConfig } from '../rngGenerator';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../../../engine/renderer/duboisColor';
import { audioEngine } from '../../../engine/audio/OfflineAudioEngine';

interface BreakerPanelViewProps {
  config: BreakerPuzzleConfig;
  switches: Record<string, boolean>;
  solved: boolean;
  anaglyphEnabled: boolean;
  onToggleSwitch: (bayId: string) => void;
  onResetSwitches: () => void;
  onSolve: () => void;
  onNoise: (kind: 'breaker_short', intensity?: number) => void;
  onStatusChange: (msg: string) => void;
}

// Exact millimeter-calibrated coordinates on closeup_breaker_panel_rgb.webp (1000 x 562.5)
const BAY_RECTS: ReadonlyArray<{ x: number; y: number; w: number; h: number }> = [
  { x: 353, y: 252, w: 83, h: 72 }, // S1
  { x: 458, y: 252, w: 83, h: 72 }, // S2
  { x: 564, y: 252, w: 82, h: 72 }, // S3
  { x: 353, y: 352, w: 83, h: 72 }, // S4
  { x: 458, y: 352, w: 83, h: 72 }, // S5
  { x: 564, y: 352, w: 82, h: 72 }, // S6
];

const LAMP_CENTERS = [
  { cx: 393, cy: 152 },
  { cx: 499, cy: 152 },
  { cx: 606, cy: 152 },
];

export function BreakerPanelView({
  config,
  switches,
  solved,
  anaglyphEnabled,
  onToggleSwitch,
  onResetSwitches,
  onSolve,
  onNoise,
  onStatusChange,
}: BreakerPanelViewProps) {
  const [masterPulled, setMasterPulled] = useState(solved);
  const [sparkBayId, setSparkBayId] = useState<string | null>(null);
  const [pulseLamps, setPulseLamps] = useState(0);

  const colBone = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);
  const colAmber = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const colPhosphor = toDuboisOverlayColor(DIEGETIC_PALETTE.phosphorSoft, anaglyphEnabled);
  const colCopper = toDuboisOverlayColor(DIEGETIC_PALETTE.copperOxidized, anaglyphEnabled);
  const colSteel = toDuboisOverlayColor(DIEGETIC_PALETTE.steelLight, anaglyphEnabled);
  const colAlert = toDuboisOverlayColor(DIEGETIC_PALETTE.alertMuted, anaglyphEnabled);

  const handleToggle = (bayId: string, active: boolean) => {
    if (solved || !active) return;
    audioEngine.unlock();
    audioEngine.play('switch_heavy');
    onToggleSwitch(bayId);
  };

  const handleTestMaster = () => {
    if (solved) return;
    audioEngine.unlock();
    audioEngine.play('switch_heavy');
    setMasterPulled(true);

    const closedBays = config.bays.filter((b) => b.active && Boolean(switches[b.id]));
    const faultClosed = closedBays.find((b) => b.role === 'short' || b.role === 'trap');

    if (faultClosed) {
      setSparkBayId(faultClosed.id);
      audioEngine.play('spark_short');
      onNoise('breaker_short', 0.30);
      const reason =
        faultClosed.role === 'trap'
          ? `OVERLOAD TRIP on ${faultClosed.id} — Surge relay tripped the bus.`
          : `SHORT CIRCUIT on ${faultClosed.id} — Damaged conduit shorted the bus.`;
      onStatusChange(reason);

      window.setTimeout(() => {
        setMasterPulled(false);
        setSparkBayId(null);
        onResetSwitches();
      }, 650);
      return;
    }

    const requiredClosedCount = config.requiredIds.filter((id) => Boolean(switches[id])).length;
    const spareClosed = closedBays.some((b) => b.role === 'spare');

    if (requiredClosedCount === config.requiredIds.length && !spareClosed) {
      audioEngine.play('latch_unlock');
      onSolve();
      onStatusChange('MAIN BUS ONLINE — Workshop Fuse Console is now energized.');
      return;
    }

    // Safe but incomplete or stray spare closed
    setPulseLamps(requiredClosedCount);
    audioEngine.play('click_metal');
    if (spareClosed) {
      onStatusChange('BUS IMBALANCE — Leave spare auxiliary switches OPEN.');
    } else if (closedBays.length === 0) {
      onStatusChange('NO LOAD — Close the healthy parallel relay switches first.');
    } else {
      onStatusChange(
        `INCOMPLETE CIRCUIT (${requiredClosedCount}/${config.requiredIds.length} feeds) — Check Maintenance Log.`
      );
    }

    window.setTimeout(() => {
      setMasterPulled(false);
      setPulseLamps(0);
    }, 520);
  };

  const litLampCount = solved ? 3 : pulseLamps;

  return (
    <svg
      viewBox="0 0 1000 562.5"
      className="machine-svg-overlay"
      aria-label="Main Breaker Panel Interactive Controls"
    >
      <defs>
        <radialGradient id="bpLampGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colAmber} stopOpacity="0.95" />
          <stop offset="55%" stopColor={colAmber} stopOpacity="0.38" />
          <stop offset="100%" stopColor={colAmber} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bpSparkGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colBone} stopOpacity="1" />
          <stop offset="50%" stopColor={colAlert} stopOpacity="0.65" />
          <stop offset="100%" stopColor={colAlert} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 1. Three Overhead Caged Pilot Lamps */}
      {LAMP_CENTERS.map((lamp, idx) => {
        const isLit = idx < litLampCount;
        return (
          <g key={idx} pointerEvents="none">
            {isLit && (
              <>
                <circle cx={lamp.cx} cy={lamp.cy} r="36" fill="url(#bpLampGlow)" />
                <ellipse
                  cx={lamp.cx}
                  cy={lamp.cy + 4}
                  rx="13"
                  ry="16"
                  fill={colBone}
                  fillOpacity="0.72"
                />
              </>
            )}
          </g>
        );
      })}

      {/* 2. Copper Busbar Live Charge Shimmer when online */}
      {solved && (
        <rect
          x="332"
          y="202"
          width="298"
          height="32"
          rx="2"
          fill={colPhosphor}
          fillOpacity="0.16"
          stroke={colPhosphor}
          strokeWidth="1.2"
          pointerEvents="none"
        />
      )}

      {/* 3. Six Metal Switch Bays (2 rows x 3 cols) */}
      {config.bays.map((bay, idx) => {
        const r = BAY_RECTS[idx];
        const isClosed = solved ? bay.role === 'required' : Boolean(switches[bay.id]);
        const isSparking = sparkBayId === bay.id;
        const cx = r.x + r.w / 2;

        if (!bay.active) {
          // Bolted steel blanking plate for unused bays in Junior (4-switch panel)
          return (
            <g key={bay.id} pointerEvents="none">
              <rect
                x={r.x + 6}
                y={r.y + 6}
                width={r.w - 12}
                height={r.h - 12}
                rx="3"
                fill="#181c20"
                fillOpacity="0.92"
                stroke={colSteel}
                strokeOpacity="0.45"
                strokeWidth="1.4"
              />
              <line
                x1={r.x + 14}
                y1={r.y + 14}
                x2={r.x + r.w - 14}
                y2={r.y + r.h - 14}
                stroke={colSteel}
                strokeOpacity="0.25"
                strokeWidth="1.5"
              />
              <text
                x={cx}
                y={r.y + r.h / 2 + 4}
                textAnchor="middle"
                fill={colSteel}
                fillOpacity="0.55"
                fontSize="10"
                fontFamily="var(--font-mono)"
                fontWeight="600"
              >
                BLANK
              </text>
            </g>
          );
        }

        const handleY = isClosed ? r.y + 15 : r.y + r.h - 24;

        return (
          <g
            key={bay.id}
            role="button"
            tabIndex={0}
            aria-label={`Breaker switch ${bay.id} (${bay.visiblyDamaged ? 'damaged line' : bay.label}) — ${isClosed ? 'CLOSED' : 'OPEN'}`}
            aria-pressed={isClosed}
            data-breaker-bay={bay.id}
            className="svg-interactive-control"
            onClick={() => handleToggle(bay.id, bay.active)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleToggle(bay.id, bay.active);
              }
            }}
          >
            {/* Dark interior socket */}
            <rect
              x={r.x + 7}
              y={r.y + 7}
              width={r.w - 14}
              height={r.h - 14}
              rx="3"
              fill="#0d1013"
              fillOpacity="0.88"
              stroke={isClosed ? colAmber : colSteel}
              strokeOpacity={isClosed ? 0.85 : 0.4}
              strokeWidth={isClosed ? 1.8 : 1.1}
            />

            {/* Twin copper contact blades */}
            <rect x={cx - 14} y={r.y + 13} width="5" height={r.h - 26} fill={colCopper} fillOpacity="0.7" />
            <rect x={cx + 9} y={r.y + 13} width="5" height={r.h - 26} fill={colCopper} fillOpacity="0.7" />

            {/* Visibly severed / frayed wire marker in Junior mode */}
            {bay.visiblyDamaged && (
              <g pointerEvents="none">
                <path
                  d={`M${r.x + 12} ${r.y + 12} L${r.x + 25} ${r.y + 22} M${r.x + 25} ${r.y + 12} L${r.x + 12} ${r.y + 22}`}
                  stroke={colAlert}
                  strokeWidth="2.4"
                />
                <path
                  d={`M${cx - 24} ${r.y + r.h - 12} L${cx - 6} ${r.y + r.h - 16} M${cx + 8} ${r.y + r.h - 10} L${cx + 25} ${r.y + r.h - 15}`}
                  stroke={colAlert}
                  strokeWidth="2"
                  strokeDasharray="3 2"
                />
              </g>
            )}

            {/* Knife switch insulated throw bar */}
            <rect
              x={r.x + 15}
              y={handleY}
              width={r.w - 30}
              height="14"
              rx="3"
              fill={isClosed ? colBone : '#373e46'}
              stroke={isClosed ? colAmber : colSteel}
              strokeWidth="1.5"
            />
            <line
              x1={r.x + 22}
              y1={handleY + 7}
              x2={r.x + r.w - 22}
              y2={handleY + 7}
              stroke={isClosed ? '#14171b' : colBone}
              strokeOpacity="0.65"
              strokeWidth="1.6"
            />

            {/* Stenciled Bay ID Plate below bay */}
            <rect
              x={r.x + 10}
              y={r.y + r.h + 2}
              width={r.w - 20}
              height="15"
              rx="2"
              fill="#111418"
              fillOpacity="0.92"
              stroke={colSteel}
              strokeOpacity="0.4"
              strokeWidth="1"
            />
            <text
              x={cx}
              y={r.y + r.h + 13}
              textAnchor="middle"
              fill={isClosed ? colAmber : colBone}
              fontSize="9.5"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              {bay.id} · {isClosed ? 'ON' : 'OFF'}
            </text>

            {/* Electrical short arc overlay */}
            {isSparking && (
              <g pointerEvents="none">
                <circle cx={cx} cy={r.y + r.h / 2} r="44" fill="url(#bpSparkGlow)" />
                <polyline
                  points={`${cx - 28},${r.y + 10} ${cx - 6},${r.y + 30} ${cx + 12},${r.y + 22} ${cx + 28},${r.y + 54}`}
                  fill="none"
                  stroke={colBone}
                  strokeWidth="3.2"
                />
              </g>
            )}
          </g>
        );
      })}

      {/* 4. Right Vertical Master Lever (TEST POWER) */}
      <g
        role="button"
        tabIndex={0}
        aria-label={solved ? 'Master Power Online' : 'Pull Master Test Power Lever'}
        data-breaker-master="true"
        className="svg-interactive-control"
        onClick={handleTestMaster}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleTestMaster();
          }
        }}
      >
        {/* Generous touch target over vertical metal slot */}
        <rect x="646" y="200" width="60" height="190" fill="transparent" />

        {/* Lever shaft & grip handle */}
        <rect
          x="668"
          y={masterPulled || solved ? 222 : 306}
          width="11"
          height="52"
          rx="2"
          fill={colCopper}
          stroke={colBone}
          strokeWidth="1.2"
        />
        <rect
          x="653"
          y={masterPulled || solved ? 216 : 344}
          width="42"
          height="19"
          rx="4"
          fill={solved ? colPhosphor : colBone}
          stroke="#14171b"
          strokeWidth="1.6"
        />
        <text
          x="674"
          y={masterPulled || solved ? 229 : 357}
          textAnchor="middle"
          fill="#111418"
          fontSize="9"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {solved ? 'LIVE' : 'TEST'}
        </text>

        {/* Engraved vertical nameplate below slot */}
        <rect
          x="644"
          y="376"
          width="60"
          height="20"
          rx="2"
          fill="#111418"
          fillOpacity="0.92"
          stroke={solved ? colPhosphor : colAmber}
          strokeWidth="1.2"
        />
        <text
          x="674"
          y="389.5"
          textAnchor="middle"
          fill={solved ? colPhosphor : colAmber}
          fontSize="9"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {solved ? 'ONLINE' : '⚡ TEST'}
        </text>
      </g>
    </svg>
  );
}
