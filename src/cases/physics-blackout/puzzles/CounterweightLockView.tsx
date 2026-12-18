import { useEffect, useRef, useState } from 'preact/hooks';
import type { CounterweightPuzzleConfig, RemovableWeightSpec } from '../rngGenerator';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../../../engine/renderer/duboisColor';
import { audioEngine } from '../../../engine/audio/OfflineAudioEngine';

interface CounterweightLockViewProps {
  config: CounterweightPuzzleConfig;
  unlocked: boolean; // true once Fuse Console releases magnetic shelf tray
  solved: boolean;
  placements: Record<string, number>; // weightId -> right notch 1..6
  collectedWeightIds: string[];
  hasSeniorBlueprint: boolean;
  anaglyphEnabled: boolean;
  onPlaceWeight: (weightId: string, notch: number | null) => void;
  onSolve: () => void;
  onNoise: (kind: 'bolt_clang', intensity?: number) => void;
  onStatusChange: (msg: string) => void;
}

// Exact millimeter-calibrated coordinates on closeup_counterweight_rgb.webp (1000 x 562.5)
const PIVOT = { x: 500, y: 194 };
const NOTCH_STEP = 37; // Notch 6 right = 500 + 222 = 722 (aligns cleanly into vertical rail channel)
const NOTCHES = [1, 2, 3, 4, 5, 6] as const;

/**
 * Checks whether any non-empty subset of currently collected weights placed on distinct
 * notches 1..6 can exactly match leftTorque (allows unlocking without needing distractors).
 */
function canCollectedWeightsBalance(
  collectedWeights: RemovableWeightSpec[],
  targetTorque: number
): boolean {
  const n = collectedWeights.length;
  const usedNotches = new Set<number>();

  const dfs = (idx: number, sum: number, placedCount: number): boolean => {
    if (sum === targetTorque && placedCount > 0) return true;
    if (sum > targetTorque || idx >= n) return false;
    // Option A: skip this weight
    if (dfs(idx + 1, sum, placedCount)) return true;
    // Option B: place on any unused notch 1..6
    const mass = collectedWeights[idx].massKg;
    for (let notch = 1; notch <= 6; notch++) {
      if (usedNotches.has(notch)) continue;
      const nextSum = sum + mass * notch;
      if (nextSum > targetTorque) continue;
      usedNotches.add(notch);
      if (dfs(idx + 1, nextSum, placedCount + 1)) {
        usedNotches.delete(notch);
        return true;
      }
      usedNotches.delete(notch);
    }
    return false;
  };

  return dfs(0, 0, 0);
}

export function CounterweightLockView({
  config,
  unlocked,
  solved,
  placements,
  collectedWeightIds,
  hasSeniorBlueprint,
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
  const [swingingWeightId, setSwingingWeightId] = useState<string | null>(null);

  const swingTimerRef = useRef<number | null>(null);
  const prevReadyRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (swingTimerRef.current !== null) window.clearTimeout(swingTimerRef.current);
    };
  }, []);

  const triggerWeightSwing = (weightId: string) => {
    setSwingingWeightId(null);
    if (swingTimerRef.current !== null) window.clearTimeout(swingTimerRef.current);
    requestAnimationFrame(() => {
      setSwingingWeightId(weightId);
      swingTimerRef.current = window.setTimeout(() => setSwingingWeightId(null), 760);
    });
  };

  const colBone = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);
  const colAmber = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const colPhosphor = toDuboisOverlayColor(DIEGETIC_PALETTE.phosphorSoft, anaglyphEnabled);
  const colCopper = toDuboisOverlayColor(DIEGETIC_PALETTE.copperOxidized, anaglyphEnabled);
  const colSteel = toDuboisOverlayColor(DIEGETIC_PALETTE.steelLight, anaglyphEnabled);
  const colAlert = toDuboisOverlayColor(DIEGETIC_PALETTE.alertMuted, anaglyphEnabled);

  const dragStartRef = useRef<{ x: number; y: number; id: string; moved: boolean } | null>(null);

  const collectedWeights = config.trayWeights.filter((w) => collectedWeightIds.includes(w.id));
  const collectedCount = collectedWeights.length;
  const totalCount = config.trayWeights.length;
  const canSolveWithAvailable = canCollectedWeightsBalance(collectedWeights, config.leftTorque);

  // Compute live right torque & beam physics angle (strictly from collected & placed weights)
  let rightTorque = 0;
  for (const w of collectedWeights) {
    const notch = placements[w.id];
    if (notch) rightTorque += w.massKg * notch;
  }
  const torqueDiff = rightTorque - config.leftTorque;
  const isBalanced = torqueDiff === 0 && rightTorque > 0;
  const readyToRelease = isBalanced && unlocked && !solved;
  const beamAngleDeg = Math.max(-16, Math.min(16, torqueDiff * 0.65));

  // Brief mechanical unlock detent click + status callout when beam clicks into exact 0 balance
  useEffect(() => {
    if (readyToRelease && !prevReadyRef.current) {
      audioEngine.unlock();
      audioEngine.play('bolt_ready');
      onStatusChange('BEAM BALANCED AT 0 — Pull RELEASE BOLT to open blast door!');
    }
    prevReadyRef.current = readyToRelease;
  }, [readyToRelease, onStatusChange]);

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
    if (y < 95 || y > 355 || x < PIVOT.x + 12 || x > PIVOT.x + NOTCH_STEP * 6 + 34) {
      return null;
    }
    const raw = Math.round((x - PIVOT.x) / NOTCH_STEP);
    if (raw >= 1 && raw <= 6) return raw;
    return null;
  };

  const handleWeightPointerDown = (e: PointerEvent, w: RemovableWeightSpec) => {
    if (solved || !unlocked || !collectedWeightIds.includes(w.id)) return;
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
        triggerWeightSwing(w.id);
        setSelectedWeightId(null);
      } else if (placements[w.id]) {
        audioEngine.play('weight_clink');
        onPlaceWeight(w.id, null);
      }
      return;
    }

    setDraggingWeightId(null);
    setDragPos(null);
    setHoverNotch(null);
    audioEngine.unlock();

    if (placements[w.id]) {
      audioEngine.play('weight_clink');
      onPlaceWeight(w.id, null);
      setSelectedWeightId(null);
      return;
    }

    audioEngine.play('click_metal');
    setSelectedWeightId((prev) => (prev === w.id ? null : w.id));
  };

  const handleNotchTap = (notch: number) => {
    if (solved || !unlocked) return;
    audioEngine.unlock();
    if (selectedWeightId) {
      audioEngine.play('weight_clink');
      onPlaceWeight(selectedWeightId, notch);
      triggerWeightSwing(selectedWeightId);
      setSelectedWeightId(null);
      return;
    }
    const existing = Object.entries(placements).find(([, n]) => n === notch);
    if (existing) {
      audioEngine.play('weight_clink');
      onPlaceWeight(existing[0], null);
    }
  };

  const handleMissingFootprintTap = () => {
    if (solved) return;
    audioEngine.unlock();
    audioEngine.play('bolt_clang');
    onStatusChange(
      `Additional counterweights missing (${collectedCount}/${totalCount}). Search the sub-level rooms.`
    );
  };

  const handleReleaseBolt = () => {
    if (solved) return;
    audioEngine.unlock();
    if (!unlocked) {
      audioEngine.play('bolt_clang');
      setBoltShake(true);
      onStatusChange('INTERLOCK ENGAGED — Solve Fuse Console in Workshop first.');
      window.setTimeout(() => setBoltShake(false), 320);
      return;
    }
    if (isBalanced) {
      audioEngine.play('blastdoor_open');
      onSolve();
      onStatusChange('EQUILIBRIUM CONFIRMED — Primary Airlock Blast Door unsealed!');
      return;
    }

    audioEngine.play('bolt_clang');
    setBoltShake(true);
    onNoise('bolt_clang', 0.28);
    if (!canSolveWithAvailable) {
      onStatusChange(
        `Additional counterweights missing (${collectedCount}/${totalCount}). Search the sub-level rooms.`
      );
    } else if (config.codedWeights && !hasSeniorBlueprint) {
      onStatusChange('Check Archive blueprint for MK-I/II/III mass values.');
    } else {
      onStatusChange(
        torqueDiff < 0
          ? 'BOLT JAMMED — Right arm too light. Add torque to level beam at 0.'
          : 'BOLT JAMMED — Right arm too heavy. Reduce right torque to level at 0.'
      );
    }
    window.setTimeout(() => setBoltShake(false), 380);
  };

  /**
   * Renders a heavy cast-iron industrial calibration weight with forged eyelet ring,
   * bevelled trapezoidal body, hammered metallic shading, bottom flange, and engraved relief label.
   * When hanging from the pivoting beam, `counterRotateDeg` keeps the weight strictly vertical
   * under gravity, plus optional damped pendulum swing when freshly dropped.
   */
  const renderCastIronWeight = (
    label: string,
    cx: number,
    anchorY: number,
    opts: {
      isSelected?: boolean;
      isRiveted?: boolean;
      counterRotateDeg?: number;
      swing?: boolean;
      onShelf?: boolean;
    } = {}
  ) => {
    const {
      isSelected = false,
      isRiveted = false,
      counterRotateDeg = 0,
      swing = false,
      onShelf = false,
    } = opts;

    const bodyGrad = isRiveted ? 'url(#cwIronRiveted)' : 'url(#cwIronBody)';
    const rimStroke = isSelected ? colAmber : isRiveted ? colCopper : '#707880';

    const innerBody = (
      <g filter="url(#cwHeavyShadow)">
        {/* Forged steel S-hook / bail gripping the beam eyelet (shorter ring when resting on shelf) */}
        {!onShelf && (
          <path
            d={`M ${cx} ${anchorY} C ${cx + 5} ${anchorY + 3}, ${cx + 5} ${anchorY + 11}, ${cx} ${anchorY + 14}`}
            fill="none"
            stroke="url(#cwSteelRim)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        )}
        {/* Top cast-iron lifting ring & collar */}
        <circle
          cx={cx}
          cy={anchorY + (onShelf ? 9 : 16)}
          r="6.2"
          fill="none"
          stroke="url(#cwSteelRim)"
          strokeWidth="3"
        />
        <rect
          x={cx - 10}
          y={anchorY + (onShelf ? 14 : 21)}
          width="20"
          height="5"
          rx="1.5"
          fill="#262b30"
          stroke="#5c646c"
          strokeWidth="0.9"
        />

        {/* Tapered cast-iron body with bevelled shoulders & heavy foot flange */}
        <path
          d={
            onShelf
              ? `M ${cx - 21} ${anchorY + 19} L ${cx + 21} ${anchorY + 19} L ${cx + 27} ${anchorY + 56} L ${cx + 29} ${anchorY + 61} L ${cx - 29} ${anchorY + 61} L ${cx - 27} ${anchorY + 56} Z`
              : `M ${cx - 21} ${anchorY + 26} L ${cx + 21} ${anchorY + 26} L ${cx + 27} ${anchorY + 62} L ${cx + 29} ${anchorY + 67} L ${cx - 29} ${anchorY + 67} L ${cx - 27} ${anchorY + 62} Z`
          }
          fill={bodyGrad}
          stroke={rimStroke}
          strokeWidth={isSelected ? 2.4 : 1.3}
        />

        {/* Top shoulder metallic specular edge */}
        <line
          x1={cx - 19}
          y1={anchorY + (onShelf ? 21 : 28)}
          x2={cx + 19}
          y2={anchorY + (onShelf ? 21 : 28)}
          stroke="#9aa3ac"
          strokeOpacity="0.48"
          strokeWidth="1.4"
        />
        {/* Recessed cast bevel frame */}
        <path
          d={
            onShelf
              ? `M ${cx - 17} ${anchorY + 25} H ${cx + 17} L ${cx + 21} ${anchorY + 52} H ${cx - 21} Z`
              : `M ${cx - 17} ${anchorY + 32} H ${cx + 17} L ${cx + 21} ${anchorY + 58} H ${cx - 21} Z`
          }
          fill="#101316"
          fillOpacity="0.34"
          stroke="#0a0c0e"
          strokeOpacity="0.55"
          strokeWidth="1"
        />
        {/* Bottom foot rim ridge */}
        <line
          x1={cx - 27}
          y1={anchorY + (onShelf ? 57 : 63)}
          x2={cx + 27}
          y2={anchorY + (onShelf ? 57 : 63)}
          stroke="#0d1012"
          strokeWidth="1.8"
        />
        {/* Subtle riveted corner studs on fixed left weights */}
        {isRiveted && (
          <>
            <circle cx={cx - 14} cy={anchorY + 36} r="1.8" fill={colCopper} />
            <circle cx={cx + 14} cy={anchorY + 36} r="1.8" fill={colCopper} />
          </>
        )}

        {/* Embossed relief text: dark carved shadow offset -0.9px + bright stamped face */}
        <text
          x={cx}
          y={anchorY + (onShelf ? 42.5 : 49.5)}
          textAnchor="middle"
          fill="#07090b"
          fontSize="11.5"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {label}
        </text>
        <text
          x={cx}
          y={anchorY + (onShelf ? 43.5 : 50.5)}
          textAnchor="middle"
          fill={isSelected ? colAmber : colBone}
          fontSize="11.5"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {label}
        </text>
      </g>
    );

    // Counter-rotate around hook anchor so hanging weights always obey vertical gravity
    return (
      <g
        style={{
          transformOrigin: `${cx}px ${anchorY}px`,
          transform: counterRotateDeg !== 0 ? `rotate(${counterRotateDeg.toFixed(2)}deg)` : undefined,
        }}
      >
        <g
          className={swing ? 'cw-weight-swing' : undefined}
          style={swing ? { transformOrigin: `${cx}px ${anchorY}px` } : undefined}
        >
          {innerBody}
        </g>
      </g>
    );
  };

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
      <defs>
        {/* Cast heavy industrial shadow over bulkhead steel plate */}
        <filter id="cwHeavyShadow" x="-25%" y="-20%" width="150%" height="165%">
          <feDropShadow dx="0" dy="7" stdDeviation="5" floodColor="#040507" floodOpacity="0.82" />
        </filter>
        <filter id="cwBeamShadow" x="-10%" y="-60%" width="120%" height="260%">
          <feDropShadow dx="0" dy="9" stdDeviation="6" floodColor="#030406" floodOpacity="0.86" />
        </filter>

        {/* Forged steel balance beam gradient (top chamfer specular -> gunmetal -> underside dark) */}
        <linearGradient id="cwForgedBeam" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#818a92" />
          <stop offset="16%" stopColor="#586068" />
          <stop offset="52%" stopColor="#353b42" />
          <stop offset="86%" stopColor="#1e2328" />
          <stop offset="100%" stopColor="#111417" />
        </linearGradient>

        {/* Recessed machined I-beam web groove */}
        <linearGradient id="cwBeamWeb" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#161a1e" />
          <stop offset="55%" stopColor="#262c32" />
          <stop offset="100%" stopColor="#3c434a" />
        </linearGradient>

        {/* Brushed steel metallic ring / hook gradient */}
        <linearGradient id="cwSteelRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#adb5bd" />
          <stop offset="50%" stopColor="#636b73" />
          <stop offset="100%" stopColor="#2c3136" />
        </linearGradient>

        {/* Cast-iron weight body (3D cylindrical side shading) */}
        <linearGradient id="cwIronBody" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#23282d" />
          <stop offset="22%" stopColor="#485058" />
          <stop offset="48%" stopColor="#343a40" />
          <stop offset="82%" stopColor="#20252a" />
          <stop offset="100%" stopColor="#14181c" />
        </linearGradient>

        {/* Oxidized iron/bronze fixed left weight body */}
        <linearGradient id="cwIronRiveted" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#2a231e" />
          <stop offset="24%" stopColor="#54473c" />
          <stop offset="52%" stopColor="#3c332b" />
          <stop offset="84%" stopColor="#26201b" />
          <stop offset="100%" stopColor="#171310" />
        </linearGradient>

        {/* Central machined steel fulcrum hub */}
        <radialGradient id="cwHubMetal" cx="38%" cy="34%" r="68%">
          <stop offset="0%" stopColor="#7c858e" />
          <stop offset="45%" stopColor="#3b4249" />
          <stop offset="85%" stopColor="#1d2126" />
          <stop offset="100%" stopColor="#101316" />
        </radialGradient>
      </defs>

      {/* 1. Right Vertical Rail Alignment Channel & Zero Lock Mark (x: 725..760) */}
      <g pointerEvents="none">
        <rect
          x="727"
          y="138"
          width="28"
          height="112"
          rx="2"
          fill="#0a0d10"
          fillOpacity="0.86"
          stroke={isBalanced || solved ? colPhosphor : '#4d555e'}
          strokeWidth="1.5"
        />
        {/* Recessed tick marks inside vertical guide slot */}
        {[-36, -18, 18, 36].map((dy) => (
          <line
            key={dy}
            x1="731"
            y1={PIVOT.y + dy}
            x2="751"
            y2={PIVOT.y + dy}
            stroke="#5c646d"
            strokeOpacity="0.35"
            strokeWidth="1"
          />
        ))}
        {/* Exact 0 alignment bronze datum markers */}
        <polygon
          points={`720,${PIVOT.y - 5} 732,${PIVOT.y} 720,${PIVOT.y + 5}`}
          fill={isBalanced || solved ? colPhosphor : colAmber}
        />
        <polygon
          points={`762,${PIVOT.y - 5} 750,${PIVOT.y} 762,${PIVOT.y + 5}`}
          fill={isBalanced || solved ? colPhosphor : colAmber}
        />
        <text
          x="772"
          y={PIVOT.y + 4}
          fill={isBalanced || solved ? colPhosphor : colAmber}
          fontSize="11.5"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          0
        </text>

        {/* Machined sliding steel tongue pin inside rail */}
        <g filter="url(#cwHeavyShadow)">
          <rect
            x="730"
            y={indicatorY - 7}
            width="22"
            height="14"
            rx="2"
            fill={isBalanced || solved ? colPhosphor : 'url(#cwSteelRim)'}
            stroke="#111418"
            strokeWidth="1.3"
          />
          <line
            x1="733"
            y1={indicatorY}
            x2="749"
            y2={indicatorY}
            stroke="#0e1114"
            strokeWidth="1.6"
          />
        </g>
      </g>

      {/* 2. Dynamic Pivoting Forged-Steel I-Beam centered precisely at (500, 194) */}
      <g
        className="counterweight-beam-group"
        style={{
          transformOrigin: `${PIVOT.x}px ${PIVOT.y}px`,
          transform: `rotate(${beamAngleDeg.toFixed(2)}deg)`,
        }}
      >
        {/* Forged steel beam chassis with heavy wall shadow */}
        <g filter="url(#cwBeamShadow)">
          {/* Right steel guide tongue extending toward alignment rail */}
          <rect
            x={PIVOT.x + 236}
            y={PIVOT.y - 5}
            width="16"
            height="10"
            rx="1.5"
            fill="url(#cwSteelRim)"
            stroke="#15191d"
            strokeWidth="1.2"
          />

          {/* Main forged I-beam bar */}
          <rect
            x={PIVOT.x - 246}
            y={PIVOT.y - 13}
            width="492"
            height="26"
            rx="3"
            fill="url(#cwForgedBeam)"
            stroke={isBalanced || solved ? colPhosphor : '#1b2025'}
            strokeWidth={isBalanced || solved ? 2.1 : 1.6}
          />

          {/* Top machined specular chamfer */}
          <line
            x1={PIVOT.x - 242}
            y1={PIVOT.y - 11.2}
            x2={PIVOT.x + 242}
            y2={PIVOT.y - 11.2}
            stroke="#b5bec6"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />

          {/* Recessed center web channel */}
          <rect
            x={PIVOT.x - 236}
            y={PIVOT.y - 5.5}
            width="472"
            height="11"
            rx="1.5"
            fill="url(#cwBeamWeb)"
            stroke="#121519"
            strokeWidth="0.9"
          />

          {/* Heavy forged steel end collars with rivets */}
          {[-244, 232].map((dx) => (
            <g key={dx}>
              <rect
                x={PIVOT.x + dx}
                y={PIVOT.y - 15}
                width="12"
                height="30"
                rx="2"
                fill="url(#cwSteelRim)"
                stroke="#14181c"
                strokeWidth="1.2"
              />
              <circle cx={PIVOT.x + dx + 6} cy={PIVOT.y - 8} r="1.8" fill="#181c20" />
              <circle cx={PIVOT.x + dx + 6} cy={PIVOT.y + 8} r="1.8" fill="#181c20" />
            </g>
          ))}
        </g>

        {/* Left Notches 1..6 + Riveted Left Cast-Iron Weights (always vertical by gravity!) */}
        {NOTCHES.map((n) => {
          const nx = PIVOT.x - n * NOTCH_STEP;
          const riveted = config.leftWeights.find((lw) => lw.notch === n);
          return (
            <g key={`L${n}`} pointerEvents="none">
              {/* Machined notch groove on beam flange */}
              <path
                d={`M ${nx - 3} ${PIVOT.y - 13} L ${nx} ${PIVOT.y - 8} L ${nx + 3} ${PIVOT.y - 13}`}
                fill="#111418"
              />
              <line x1={nx} y1={PIVOT.y - 7} x2={nx} y2={PIVOT.y + 13} stroke="#14181c" strokeWidth="1.6" />
              {/* Forged eyelet under beam */}
              <circle cx={nx} cy={PIVOT.y + 14} r="3.6" fill="#181c20" stroke="#7d868f" strokeWidth="1.4" />
              {/* Engraved distance numeral above flange */}
              <text
                x={nx}
                y={PIVOT.y - 17}
                textAnchor="middle"
                fill="#07090b"
                fontSize="11"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {n}
              </text>
              <text
                x={nx}
                y={PIVOT.y - 18}
                textAnchor="middle"
                fill={colBone}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {n}
              </text>
              {riveted &&
                renderCastIronWeight(riveted.displayLabel, nx, PIVOT.y + 14, {
                  isRiveted: true,
                  counterRotateDeg: -beamAngleDeg,
                })}
            </g>
          );
        })}

        {/* Right Notches 1..6 (Interactive Forged Hook Eyelets + Gravity-Vertical Placed Weights) */}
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
              {/* Generous invisible finger hit target */}
              <rect x={nx - 17} y={PIVOT.y - 30} width="34" height="78" fill="transparent" />

              {/* Machined V-notch & etched rib */}
              <path
                d={`M ${nx - 3.5} ${PIVOT.y - 13} L ${nx} ${PIVOT.y - 7.5} L ${nx + 3.5} ${PIVOT.y - 13}`}
                fill={highlight ? colAmber : '#111418'}
              />
              <line
                x1={nx}
                y1={PIVOT.y - 7}
                x2={nx}
                y2={PIVOT.y + 13}
                stroke={highlight ? colAmber : '#14181c'}
                strokeWidth={highlight ? 2.2 : 1.6}
              />

              {/* Forged metal hook eyelet beneath beam */}
              <circle
                cx={nx}
                cy={PIVOT.y + 14}
                r={highlight ? 6.2 : 4.2}
                fill={highlight ? colAmber : '#181c20'}
                fillOpacity={highlight ? 0.35 : 1}
                stroke={highlight ? colAmber : '#8c96a0'}
                strokeWidth={highlight ? 2 : 1.5}
              />

              <text
                x={nx}
                y={PIVOT.y - 17}
                textAnchor="middle"
                fill="#07090b"
                fontSize="11"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {n}
              </text>
              <text
                x={nx}
                y={PIVOT.y - 18}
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
                  {renderCastIronWeight(placed.displayLabel, nx, PIVOT.y + 14, {
                    isSelected: draggingWeightId === placed.id,
                    counterRotateDeg: -beamAngleDeg,
                    swing: swingingWeightId === placed.id,
                  })}
                </g>
              )}
            </g>
          );
        })}

        {/* Central Bolted Fulcrum Collar seated directly over the photographed steel axle bore */}
        <g pointerEvents="none" filter="url(#cwHeavyShadow)">
          <circle cx={PIVOT.x} cy={PIVOT.y} r="23" fill="url(#cwHubMetal)" stroke="#14181c" strokeWidth="2.2" />
          <circle cx={PIVOT.x} cy={PIVOT.y} r="18" fill="none" stroke="#8c96a0" strokeOpacity="0.45" strokeWidth="1" />
          {/* 6 perimeter hex bolt heads around fulcrum plate */}
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={PIVOT.x + Math.cos(rad) * 14.5}
                cy={PIVOT.y + Math.sin(rad) * 14.5}
                r="2.1"
                fill="#20252a"
                stroke="#858f99"
                strokeWidth="0.7"
              />
            );
          })}
          {/* Machined axle pin center */}
          <circle cx={PIVOT.x} cy={PIVOT.y} r="8" fill="#171b1f" stroke={colAmber} strokeWidth="1.8" />
          <circle cx={PIVOT.x - 1.5} cy={PIVOT.y - 1.5} r="2.2" fill={colBone} fillOpacity="0.55" />
        </g>
      </g>

      {/* 3. Lower Steel Shelf Holding Removable Cast-Iron Weights (1 initial + N-1 missing footprints) */}
      <g>
        {config.trayWeights.map((w, idx) => {
          const isCollected = collectedWeightIds.includes(w.id);
          const isPlaced = Boolean(placements[w.id]);
          const isSelected = selectedWeightId === w.id;
          const isDragging = draggingWeightId === w.id;
          const cx = 245 + idx * 170;
          const topY = 398;

          if (!isCollected) {
            return (
              <g
                key={w.id}
                role="button"
                tabIndex={0}
                aria-label="Missing counterweight slot — search sub-level rooms"
                data-cw-missing={w.id}
                className="svg-interactive-control"
                onClick={handleMissingFootprintTap}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleMissingFootprintTap();
                  }
                }}
              >
                {/* Empty shelf recess contact oval */}
                <ellipse
                  cx={cx}
                  cy={topY + 61}
                  rx="28"
                  ry="4.5"
                  fill="#06080a"
                  fillOpacity="0.62"
                  stroke={colSteel}
                  strokeOpacity="0.28"
                  strokeDasharray="4 3"
                  strokeWidth="1"
                />
                {/* Recessed dashed silhouette of missing cast-iron weight */}
                <circle
                  cx={cx}
                  cy={topY + 9}
                  r="5.6"
                  fill="none"
                  stroke={colSteel}
                  strokeOpacity="0.34"
                  strokeDasharray="3 2.5"
                  strokeWidth="1.2"
                />
                <path
                  d={`M ${cx - 21} ${topY + 19} L ${cx + 21} ${topY + 19} L ${cx + 27} ${topY + 56} L ${cx + 29} ${topY + 61} L ${cx - 29} ${topY + 61} L ${cx - 27} ${topY + 56} Z`}
                  fill="#0a0d10"
                  fillOpacity="0.36"
                  stroke={colSteel}
                  strokeOpacity="0.42"
                  strokeDasharray="4.5 3.5"
                  strokeWidth="1.2"
                />
                <text
                  x={cx}
                  y={topY + 43}
                  textAnchor="middle"
                  fill={colSteel}
                  fillOpacity="0.72"
                  fontSize="8.2"
                  fontFamily="var(--font-mono)"
                  fontWeight="600"
                  letterSpacing="0.1em"
                >
                  MISSING
                </text>
              </g>
            );
          }

          if (isPlaced) {
            return (
              <g key={w.id} pointerEvents="none" opacity="0.45">
                <ellipse cx={cx} cy={topY + 59} rx="27" ry="4" fill="#07090b" fillOpacity="0.55" />
                <text
                  x={cx}
                  y={topY + 46}
                  textAnchor="middle"
                  fill={colSteel}
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                  letterSpacing="0.08em"
                >
                  [{w.displayLabel} HUNG]
                </text>
              </g>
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
              opacity={isDragging ? 0.3 : unlocked ? 1 : 0.45}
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
              {/* Soft contact shadow grounding weight on steel shelf */}
              <ellipse cx={cx} cy={topY + 62} rx="31" ry="5.5" fill="#050608" fillOpacity="0.78" />
              {renderCastIronWeight(w.displayLabel, cx, topY, {
                isSelected,
                onShelf: true,
              })}
            </g>
          );
        })}

        {/* Electromagnetic safety bar seated cleanly above shelf when Fuse Console hasn't been solved yet */}
        {!unlocked && (
          <g pointerEvents="none" filter="url(#cwHeavyShadow)">
            <rect
              x="170"
              y="366"
              width="660"
              height="24"
              rx="2.5"
              fill="#111519"
              fillOpacity="0.94"
              stroke={colAlert}
              strokeWidth="1.6"
            />
            <text
              x="500"
              y="382"
              textAnchor="middle"
              fill={colAlert}
              fontSize="10.8"
              fontFamily="var(--font-mono)"
              fontWeight="700"
              letterSpacing="0.08em"
            >
              MAGNETIC TRAY LOCKED — ENERGIZE WORKSHOP FUSE CONSOLE FIRST
            </text>
          </g>
        )}
      </g>

      {/* 4. Right Heavy Steel Pull Handle (RELEASE BOLT — pulses warm amber/bone when balanced at 0) */}
      <g
        role="button"
        tabIndex={0}
        aria-label={
          solved
            ? 'Blast Door Unlocked'
            : readyToRelease
              ? 'Equilibrium ready — Pull Release Bolt Handle'
              : 'Pull Release Bolt Handle'
        }
        data-cw-release="true"
        data-cw-ready={readyToRelease ? 'true' : 'false'}
        className={`svg-interactive-control ${readyToRelease ? 'cw-release-ready' : ''}`}
        onClick={handleReleaseBolt}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleReleaseBolt();
          }
        }}
      >
        {/* Outer luminous halo when exact 0 equilibrium unlocks the bolt latch */}
        {readyToRelease && (
          <rect
            x="840"
            y="72"
            width="106"
            height="268"
            rx="9"
            fill={colAmber}
            fillOpacity="0.16"
            stroke={colBone}
            strokeOpacity="0.7"
            strokeWidth="1.4"
          />
        )}
        {/* Diegetic focus frame around the photographed steel grab bar */}
        <rect
          x="846"
          y="78"
          width="94"
          height="256"
          rx="6"
          fill={solved ? colPhosphor : readyToRelease ? colAmber : 'transparent'}
          fillOpacity={solved ? 0.14 : readyToRelease ? 0.24 : 0}
          stroke={solved ? colPhosphor : readyToRelease ? colBone : colAmber}
          strokeOpacity={solved || readyToRelease ? 0.96 : unlocked ? 0.42 : 0.2}
          strokeWidth={readyToRelease ? 2.8 : solved ? 2.2 : 1.2}
        />
        {/* Ready chevron indicator above bar */}
        {readyToRelease && (
          <text
            x="893"
            y="102"
            textAnchor="middle"
            fill={colBone}
            fontSize="10"
            fontFamily="var(--font-mono)"
            fontWeight="700"
            letterSpacing="0.12em"
          >
            ▼ PULL ▼
          </text>
        )}
        {/* Riveted industrial steel nameplate below the real pull handle */}
        <g filter="url(#cwHeavyShadow)">
          <rect
            x="842"
            y="340"
            width="102"
            height="28"
            rx="2.5"
            fill={readyToRelease ? colAmber : '#14181c'}
            fillOpacity={readyToRelease ? 0.96 : 0.95}
            stroke={solved ? colPhosphor : readyToRelease ? colBone : '#7d868f'}
            strokeWidth={readyToRelease ? 2.1 : 1.4}
          />
          <circle cx="848" cy="354" r="1.8" fill={readyToRelease ? '#2a241a' : '#5c646d'} />
          <circle cx="938" cy="354" r="1.8" fill={readyToRelease ? '#2a241a' : '#5c646d'} />
          <text
            x="893"
            y="357.5"
            textAnchor="middle"
            fill={solved ? colPhosphor : readyToRelease ? '#101316' : colBone}
            fontSize="9.8"
            fontFamily="var(--font-mono)"
            fontWeight="700"
            letterSpacing="0.06em"
          >
            {solved ? 'UNLOCKED' : 'RELEASE BOLT'}
          </text>
        </g>
      </g>

      {/* Dragging cast-iron weight ghost */}
      {draggingWeight && dragPos && (
        <g pointerEvents="none" opacity="0.94">
          {renderCastIronWeight(draggingWeight.displayLabel, dragPos.x, dragPos.y - 36, {
            isSelected: true,
          })}
        </g>
      )}
    </svg>
  );
}
