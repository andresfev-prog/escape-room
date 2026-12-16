import { useRef, useState } from 'preact/hooks';
import type { CounterweightPuzzleConfig, RemovableWeightSpec } from '../rngGenerator';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../../../engine/renderer/duboisColor';
import { audioEngine } from '../../../engine/audio/OfflineAudioEngine';

interface CounterweightLockViewProps {
  config: CounterweightPuzzleConfig;
  unlocked: boolean; // true once Fuse Console releases magnetic shelf tray
  solved: boolean;
  placements: Record<string, number>; // weightId -> right notch 1..6
  anaglyphEnabled: boolean;
  onPlaceWeight: (weightId: string, notch: number | null) => void;
  onSolve: () => void;
  onNoise: (kind: 'bolt_clang', intensity?: number) => void;
  onStatusChange: (msg: string) => void;
}

// Exact millimeter-calibrated coordinates on closeup_counterweight_rgb.webp (1000 x 562.5)
const PIVOT = { x: 500, y: 194 };
const NOTCH_STEP = 37; // Notch 6 right = 500 + 222 = 722 (aligns right into vertical rail channel!)
const NOTCHES = [1, 2, 3, 4, 5, 6] as const;

export function CounterweightLockView({
  config,
  unlocked,
  solved,
  placements,
  anaglyphEnabled,
  onPlaceWeight,
  onSolve,
  onNoise,
  onStatusChange,
}: CounterweightLockViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedWeightId, setSelectedWeightId] = useState<string | null>(null);
  const [draggingWeightId, setDraggingWeightId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverNotch, setHoverNotch] = useState<number | null>(null);
  const [boltShake, setBoltShake] = useState(false);

  const colBone = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);
  const colAmber = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const colPhosphor = toDuboisOverlayColor(DIEGETIC_PALETTE.phosphorSoft, anaglyphEnabled);
  const colCopper = toDuboisOverlayColor(DIEGETIC_PALETTE.copperOxidized, anaglyphEnabled);
  const colSteel = toDuboisOverlayColor(DIEGETIC_PALETTE.steelLight, anaglyphEnabled);
  const colAlert = toDuboisOverlayColor(DIEGETIC_PALETTE.alertMuted, anaglyphEnabled);

  const dragStartRef = useRef<{ x: number; y: number; id: string; moved: boolean } | null>(null);

  // Compute live right torque & beam physics angle
  let rightTorque = 0;
  for (const w of config.trayWeights) {
    const notch = placements[w.id];
    if (notch) rightTorque += w.massKg * notch;
  }
  const torqueDiff = rightTorque - config.leftTorque;
  const isBalanced = torqueDiff === 0 && Object.keys(placements).length > 0;
  const beamAngleDeg = Math.max(-16, Math.min(16, torqueDiff * 0.65));

  // Vertical tongue position inside the right rail window (x: 725..758, center y = 194)
  const indicatorY = PIVOT.y + Math.sin((beamAngleDeg * Math.PI) / 180) * 222;

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 500, y: 280 };
    const r = svg.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * 1000,
      y: ((clientY - r.top) / Math.max(1, r.height)) * 562.5,
    };
  };

  const findNearestRightNotch = (x: number, y: number): number | null => {
    // Allow generous magnetic zone around the right arm of the beam
    if (y < 95 || y > 355 || x < PIVOT.x + 12 || x > PIVOT.x + NOTCH_STEP * 6 + 34) {
      return null;
    }
    const raw = Math.round((x - PIVOT.x) / NOTCH_STEP);
    if (raw >= 1 && raw <= 6) return raw;
    return null;
  };

  const handleWeightPointerDown = (e: PointerEvent, w: RemovableWeightSpec) => {
    if (solved || !unlocked) return;
    e.stopPropagation();
    const p = clientToSvg(e.clientX, e.clientY);
    dragStartRef.current = { x: p.x, y: p.y, id: w.id, moved: false };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handleWeightPointerMove = (e: PointerEvent) => {
    if (!dragStartRef.current) return;
    const p = clientToSvg(e.clientX, e.clientY);
    const dist = Math.hypot(p.x - dragStartRef.current.x, p.y - dragStartRef.current.y);
    if (dist > 10) {
      dragStartRef.current.moved = true;
      setDraggingWeightId(dragStartRef.current.id);
      setDragPos(p);
      setHoverNotch(findNearestRightNotch(p.x, p.y));
    }
  };

  const handleWeightPointerUp = (e: PointerEvent, w: RemovableWeightSpec) => {
    if (!dragStartRef.current) return;
    const wasMoved = dragStartRef.current.moved;
    dragStartRef.current = null;

    if (wasMoved) {
      const p = clientToSvg(e.clientX, e.clientY);
      const targetNotch = findNearestRightNotch(p.x, p.y);
      setDraggingWeightId(null);
      setDragPos(null);
      setHoverNotch(null);
      audioEngine.unlock();
      if (targetNotch !== null) {
        audioEngine.play('weight_clink');
        onPlaceWeight(w.id, targetNotch);
        setSelectedWeightId(null);
      } else if (placements[w.id]) {
        // Dropped back onto lower shelf
        audioEngine.play('weight_clink');
        onPlaceWeight(w.id, null);
      }
      return;
    }

    setDraggingWeightId(null);
    setDragPos(null);
    setHoverNotch(null);
    audioEngine.unlock();

    // Tap installed hanging weight -> unhook cleanly back to shelf
    if (placements[w.id]) {
      audioEngine.play('weight_clink');
      onPlaceWeight(w.id, null);
      setSelectedWeightId(null);
      return;
    }

    // Tap shelf weight -> select/deselect for Tap-to-Place on notches 1..6
    audioEngine.play('click_metal');
    setSelectedWeightId((prev) => (prev === w.id ? null : w.id));
  };

  const handleNotchTap = (notch: number) => {
    if (solved || !unlocked) return;
    audioEngine.unlock();
    if (selectedWeightId) {
      audioEngine.play('weight_clink');
      onPlaceWeight(selectedWeightId, notch);
      setSelectedWeightId(null);
      return;
    }
    // If a weight already hangs on this notch, tap returns it to shelf
    const existing = Object.entries(placements).find(([, n]) => n === notch);
    if (existing) {
      audioEngine.play('weight_clink');
      onPlaceWeight(existing[0], null);
    }
  };

  const handleReleaseBolt = () => {
    if (solved) return;
    audioEngine.unlock();
    if (!unlocked) {
      audioEngine.play('click_metal');
      onStatusChange('INTERLOCK ENGAGED — Solve Fuse Console in Workshop first.');
      return;
    }
    if (isBalanced) {
      audioEngine.play('blastdoor_open');
      onSolve();
      onStatusChange('EQUILIBRIUM CONFIRMED — Primary Airlock Blast Door unsealed!');
      return;
    }

    // Loud bolt jam clang (emits noise for ThreatDirector in Hito 4)
    audioEngine.play('bolt_clang');
    setBoltShake(true);
    onNoise('bolt_clang', 0.28);
    onStatusChange(
      torqueDiff < 0
        ? 'BOLT JAMMED — Right arm too light. Add torque to level beam at 0.'
        : 'BOLT JAMMED — Right arm too heavy. Reduce right torque to level at 0.'
    );
    window.setTimeout(() => setBoltShake(false), 380);
  };

  const renderWeightBlock = (
    label: string,
    cx: number,
    topY: number,
    isSelected: boolean,
    isRiveted: boolean
  ) => (
    <g>
      {/* Steel hook */}
      <path
        d={`M ${cx} ${topY} V ${topY + 12}`}
        stroke={colSteel}
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Cast-iron weight block */}
      <path
        d={`M ${cx - 24} ${topY + 12} H ${cx + 24} L ${cx + 28} ${topY + 52} H ${cx - 28} Z`}
        fill={isRiveted ? '#3c342d' : '#2c3238'}
        stroke={isSelected ? colAmber : isRiveted ? colCopper : colBone}
        strokeWidth={isSelected ? 2.6 : 1.5}
      />
      <text
        x={cx}
        y={topY + 37}
        textAnchor="middle"
        fill={colBone}
        fontSize="11.5"
        fontFamily="var(--font-mono)"
        fontWeight="700"
      >
        {label}
      </text>
    </g>
  );

  const draggingWeight = draggingWeightId
    ? config.trayWeights.find((w) => w.id === draggingWeightId) ?? null
    : null;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1000 562.5"
      className={`machine-svg-overlay ${boltShake ? 'is-shaking' : ''}`}
      aria-label="Blast Door Counterweight Lock Interactive Controls"
    >
      {/* 1. Right Vertical Rail Alignment Channel & Zero Mark (x: 725..760) */}
      <g pointerEvents="none">
        <rect
          x="725"
          y="138"
          width="32"
          height="112"
          rx="3"
          fill="#0c0f12"
          fillOpacity="0.82"
          stroke={isBalanced || solved ? colPhosphor : colSteel}
          strokeWidth="1.5"
        />
        {/* Exact 0 alignment notch lines */}
        <line x1="721" y1={PIVOT.y} x2="733" y2={PIVOT.y} stroke={colAmber} strokeWidth="2.4" />
        <line x1="749" y1={PIVOT.y} x2="761" y2={PIVOT.y} stroke={colAmber} strokeWidth="2.4" />
        <text
          x="772"
          y={PIVOT.y + 4}
          fill={isBalanced || solved ? colPhosphor : colAmber}
          fontSize="11"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          0
        </text>
        {/* Sliding steel alignment pin */}
        <rect
          x="730"
          y={indicatorY - 6}
          width="22"
          height="12"
          rx="2"
          fill={isBalanced || solved ? colPhosphor : colBone}
          stroke="#14171b"
          strokeWidth="1.2"
        />
      </g>

      {/* 2. Dynamic Pivoting Steel Balance Beam centered precisely at (500, 194) */}
      <g
        className="counterweight-beam-group"
        style={{
          transformOrigin: `${PIVOT.x}px ${PIVOT.y}px`,
          transform: `rotate(${beamAngleDeg.toFixed(2)}deg)`,
        }}
      >
        {/* Heavy machined steel beam bar */}
        <rect
          x={PIVOT.x - 242}
          y={PIVOT.y - 11}
          width="484"
          height="22"
          rx="4"
          fill="#2d333a"
          stroke={isBalanced || solved ? colPhosphor : colBone}
          strokeWidth="1.8"
        />
        {/* Central axle cap bolted over fulcrum bore */}
        <circle cx={PIVOT.x} cy={PIVOT.y} r="20" fill="#1d2227" stroke={colBone} strokeWidth="2.2" />
        <circle cx={PIVOT.x} cy={PIVOT.y} r="7" fill={colAmber} />

        {/* Left Notches 1..6 + Riveted Left Weights */}
        {NOTCHES.map((n) => {
          const nx = PIVOT.x - n * NOTCH_STEP;
          const riveted = config.leftWeights.find((lw) => lw.notch === n);
          return (
            <g key={`L${n}`} pointerEvents="none">
              <line x1={nx} y1={PIVOT.y - 11} x2={nx} y2={PIVOT.y + 11} stroke={colSteel} strokeWidth="1.8" />
              <text
                x={nx}
                y={PIVOT.y - 17}
                textAnchor="middle"
                fill={colBone}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {n}
              </text>
              {riveted && renderWeightBlock(riveted.displayLabel, nx, PIVOT.y + 11, false, true)}
            </g>
          );
        })}

        {/* Right Notches 1..6 (Interactive Drop/Tap Hooks + Placed Weights) */}
        {NOTCHES.map((n) => {
          const nx = PIVOT.x + n * NOTCH_STEP;
          const placed = config.trayWeights.find((w) => placements[w.id] === n) ?? null;
          const highlight = hoverNotch === n || (Boolean(selectedWeightId) && !placed);
          return (
            <g
              key={`R${n}`}
              role="button"
              tabIndex={0}
              aria-label={
                placed
                  ? `Right notch ${n} holding ${placed.displayLabel} (tap to remove)`
                  : `Right notch ${n} (tap to hang selected weight)`
              }
              data-cw-notch={n}
              className="svg-interactive-control"
              onClick={() => handleNotchTap(n)}
            >
              {/* Generous hit zone for finger placement */}
              <rect x={nx - 17} y={PIVOT.y - 28} width="34" height="72" fill="transparent" />
              <line
                x1={nx}
                y1={PIVOT.y - 11}
                x2={nx}
                y2={PIVOT.y + 11}
                stroke={highlight ? colAmber : colBone}
                strokeWidth={highlight ? 2.6 : 1.8}
              />
              <circle
                cx={nx}
                cy={PIVOT.y + 14}
                r={highlight ? 6 : 4}
                fill={highlight ? colAmber : '#161a1e'}
                stroke={colBone}
                strokeWidth="1.4"
              />
              <text
                x={nx}
                y={PIVOT.y - 17}
                textAnchor="middle"
                fill={highlight ? colAmber : colBone}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {n}
              </text>
              {placed && (
                <g
                  onPointerDown={(e) => handleWeightPointerDown(e, placed)}
                  onPointerMove={handleWeightPointerMove}
                  onPointerUp={(e) => handleWeightPointerUp(e, placed)}
                >
                  {renderWeightBlock(
                    placed.displayLabel,
                    nx,
                    PIVOT.y + 14,
                    draggingWeightId === placed.id,
                    false
                  )}
                </g>
              )}
            </g>
          );
        })}
      </g>

      {/* 3. Lower Steel Shelf Holding Removable Weights (y: 392..460) */}
      <g>
        {config.trayWeights.map((w, idx) => {
          const isPlaced = Boolean(placements[w.id]);
          const isSelected = selectedWeightId === w.id;
          const isDragging = draggingWeightId === w.id;
          const cx = 245 + idx * 170;
          const topY = 398;

          if (isPlaced) {
            return (
              <rect
                key={w.id}
                x={cx - 26}
                y={topY + 14}
                width="52"
                height="38"
                rx="3"
                fill="none"
                stroke={colSteel}
                strokeOpacity="0.28"
                strokeDasharray="4 4"
                pointerEvents="none"
              />
            );
          }

          return (
            <g
              key={w.id}
              role="button"
              tabIndex={0}
              aria-label={`Counterweight ${w.displayLabel}`}
              data-cw-weight={w.id}
              data-cw-mass={w.massKg}
              className="svg-interactive-control"
              opacity={isDragging ? 0.35 : unlocked ? 1 : 0.45}
              onPointerDown={(e) => handleWeightPointerDown(e, w)}
              onPointerMove={handleWeightPointerMove}
              onPointerUp={(e) => handleWeightPointerUp(e, w)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (!unlocked || solved) return;
                  setSelectedWeightId((prev) => (prev === w.id ? null : w.id));
                }
              }}
            >
              {renderWeightBlock(w.displayLabel, cx, topY, isSelected, false)}
            </g>
          );
        })}

        {/* Electromagnetic safety bar when Fuse Console hasn't been solved yet */}
        {!unlocked && (
          <g pointerEvents="none">
            <rect
              x="160"
              y="424"
              width="680"
              height="24"
              rx="3"
              fill="#12161a"
              fillOpacity="0.92"
              stroke={colAlert}
              strokeWidth="1.6"
            />
            <text
              x="500"
              y="440"
              textAnchor="middle"
              fill={colAlert}
              fontSize="11.5"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              MAGNETIC TRAY LOCKED — ENERGIZE WORKSHOP FUSE CONSOLE FIRST
            </text>
          </g>
        )}
      </g>

      {/* 4. Right Heavy Steel Pull Handle (RELEASE BOLT) */}
      <g
        role="button"
        tabIndex={0}
        aria-label={solved ? 'Blast Door Unlocked' : 'Pull Release Bolt Handle'}
        data-cw-release="true"
        className="svg-interactive-control"
        onClick={handleReleaseBolt}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleReleaseBolt();
          }
        }}
      >
        <rect
          x="842"
          y="88"
          width="102"
          height="246"
          rx="6"
          fill={isBalanced && unlocked ? colPhosphor : 'transparent'}
          fillOpacity={isBalanced && unlocked ? 0.14 : 0}
          stroke={solved || (isBalanced && unlocked) ? colPhosphor : colAmber}
          strokeOpacity={unlocked ? 0.85 : 0.3}
          strokeWidth={isBalanced && unlocked ? 2.2 : 1.4}
          strokeDasharray={isBalanced && unlocked ? undefined : '5 4'}
        />
        <rect
          x="848"
          y="340"
          width="90"
          height="26"
          rx="3"
          fill="#111418"
          fillOpacity="0.94"
          stroke={solved || (isBalanced && unlocked) ? colPhosphor : colAmber}
          strokeWidth="1.4"
        />
        <text
          x="893"
          y="357"
          textAnchor="middle"
          fill={solved || (isBalanced && unlocked) ? colPhosphor : colBone}
          fontSize="10"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {solved ? 'UNLOCKED' : 'RELEASE BOLT'}
        </text>
      </g>

      {/* Dragging weight ghost */}
      {draggingWeight && dragPos && (
        <g pointerEvents="none" opacity="0.94">
          {renderWeightBlock(draggingWeight.displayLabel, dragPos.x, dragPos.y - 34, true, false)}
        </g>
      )}
    </svg>
  );
}
