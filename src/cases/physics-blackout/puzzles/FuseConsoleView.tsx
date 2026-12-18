import { useRef, useState } from 'preact/hooks';
import {
  computeTwoSlotResistance,
  type FuseCartridgeSpec,
  type FusePuzzleConfig,
  type FuseWiringMode,
} from '../rngGenerator';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../../../engine/renderer/duboisColor';
import { audioEngine } from '../../../engine/audio/OfflineAudioEngine';

interface FuseConsoleViewProps {
  config: FusePuzzleConfig;
  powered: boolean;
  solved: boolean;
  mode: FuseWiringMode;
  slots: [string | null, string | null];
  anaglyphEnabled: boolean;
  onSetMode: (mode: FuseWiringMode) => void;
  onSetSlot: (slotIndex: 0 | 1, cartridgeId: string | null) => void;
  onSolve: () => void;
  onNoise: (kind: 'fuse_overload', intensity?: number) => void;
  onStatusChange: (msg: string) => void;
}

// Exact millimeter-calibrated coordinates on closeup_fuse_console_rgb.webp (1000 x 562.5)
const SLOT_RECTS: readonly [
  { x: number; y: number; w: number; h: number },
  { x: number; y: number; w: number; h: number },
] = [
  { x: 254, y: 332, w: 182, h: 52 }, // Slot 1 spanning brass clips 1 & 2
  { x: 564, y: 332, w: 182, h: 52 }, // Slot 2 spanning brass clips 3 & 4
];

const AMMETER_PIVOT = { x: 325, y: 202 };

function ampsToDeg(amps: number): number {
  const clamped = Math.max(0, Math.min(12.4, amps));
  return -44 + (clamped / 12) * 88;
}

function polarToCart(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + Math.cos(rad) * radius,
    y: cy + Math.sin(rad) * radius,
  };
}

function describeArc(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number
): string {
  const start = polarToCart(cx, cy, radius, startDeg);
  const end = polarToCart(cx, cy, radius, endDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function FuseConsoleView({
  config,
  powered,
  solved,
  mode,
  slots,
  anaglyphEnabled,
  onSetMode,
  onSetSlot,
  onSolve,
  onNoise,
  onStatusChange,
}: FuseConsoleViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [needleAmps, setNeedleAmps] = useState<number>(solved ? config.targetCurrent : 0);
  const [screenStatus, setScreenStatus] = useState<string>(
    solved ? 'MAGNETIC LATCH RELEASED' : powered ? 'STANDBY — LOAD 2 FUSES' : 'NO INPUT POWER'
  );
  const [blownFlash, setBlownFlash] = useState(false);

  const colBone = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);
  const colAmber = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const colPhosphor = toDuboisOverlayColor(DIEGETIC_PALETTE.phosphorSoft, anaglyphEnabled);
  const colCopper = toDuboisOverlayColor(DIEGETIC_PALETTE.copperOxidized, anaglyphEnabled);
  const colSteel = toDuboisOverlayColor(DIEGETIC_PALETTE.steelLight, anaglyphEnabled);
  const colAlert = toDuboisOverlayColor(DIEGETIC_PALETTE.alertMuted, anaglyphEnabled);

  const dragStartRef = useRef<{ x: number; y: number; id: string; moved: boolean } | null>(null);

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 500, y: 280 };
    const r = svg.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * 1000,
      y: ((clientY - r.top) / Math.max(1, r.height)) * 562.5,
    };
  };

  const findSlotAt = (x: number, y: number): 0 | 1 | null => {
    for (let i = 0; i < 2; i++) {
      const s = SLOT_RECTS[i];
      if (x >= s.x - 24 && x <= s.x + s.w + 24 && y >= s.y - 34 && y <= s.y + s.h + 34) {
        return i as 0 | 1;
      }
    }
    return null;
  };

  const handleCartridgePointerDown = (e: PointerEvent, cart: FuseCartridgeSpec) => {
    if (solved || !powered) return;
    e.stopPropagation();
    const p = clientToSvg(e.clientX, e.clientY);
    dragStartRef.current = { x: p.x, y: p.y, id: cart.id, moved: false };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handleCartridgePointerMove = (e: PointerEvent) => {
    if (!dragStartRef.current) return;
    const p = clientToSvg(e.clientX, e.clientY);
    const dist = Math.hypot(p.x - dragStartRef.current.x, p.y - dragStartRef.current.y);
    if (dist > 10) {
      dragStartRef.current.moved = true;
      setDraggingId(dragStartRef.current.id);
      setDragPos(p);
    }
  };

  const handleCartridgePointerUp = (e: PointerEvent, cart: FuseCartridgeSpec) => {
    if (!dragStartRef.current) return;
    const wasMoved = dragStartRef.current.moved;
    dragStartRef.current = null;

    if (wasMoved) {
      const p = clientToSvg(e.clientX, e.clientY);
      const hitSlot = findSlotAt(p.x, p.y);
      setDraggingId(null);
      setDragPos(null);
      if (hitSlot !== null) {
        audioEngine.unlock();
        audioEngine.play('fuse_insert');
        onSetSlot(hitSlot, cart.id);
        setSelectedId(null);
      }
      return;
    }

    setDraggingId(null);
    setDragPos(null);
    audioEngine.unlock();
    audioEngine.play('click_metal');
    setSelectedId((prev) => (prev === cart.id ? null : cart.id));
  };

  const handleSlotTap = (slotIdx: 0 | 1) => {
    if (solved || !powered) return;
    audioEngine.unlock();
    if (selectedId) {
      audioEngine.play('fuse_insert');
      onSetSlot(slotIdx, selectedId);
      setSelectedId(null);
      return;
    }
    if (slots[slotIdx]) {
      audioEngine.play('fuse_insert');
      onSetSlot(slotIdx, null);
    }
  };

  const handleEngageLoad = () => {
    if (solved) return;
    audioEngine.unlock();
    if (!powered) {
      audioEngine.play('click_metal');
      onStatusChange('NO POWER — Energize Main Breaker Panel in Generator Bay first.');
      return;
    }
    const c1 = config.tray.find((c) => c.id === slots[0]);
    const c2 = config.tray.find((c) => c.id === slots[1]);
    if (!c1 || !c2) {
      audioEngine.play('click_metal');
      setScreenStatus('INSERT 2 FUSES FIRST');
      onStatusChange('Insert two ceramic fuses into the brass clips before engaging load.');
      return;
    }

    // Heavy load lever click reserved exclusively for power switches / ENGAGE LOAD
    audioEngine.play('switch_heavy');

    const rEq = computeTwoSlotResistance(c1.ohms, c2.ohms, mode);
    const current = config.sourceVoltage / rEq;
    setNeedleAmps(current);

    if (Math.abs(current - config.targetCurrent) < 0.06) {
      audioEngine.play('latch_unlock');
      setScreenStatus(`LOCK RELEASED · ${current.toFixed(1)} A`);
      onSolve();
      onStatusChange(
        `EXACT CURRENT (${current.toFixed(1)} A) — Airlock counterweight tray unlocked!`
      );
      return;
    }

    if (current < config.targetCurrent) {
      setScreenStatus(`WEAK: ${current.toFixed(1)} A (NEED ${config.targetCurrent.toFixed(1)} A)`);
      onStatusChange(
        `UNDERLOAD (${current.toFixed(1)} A) — Lower total resistance to raise current.`
      );
      window.setTimeout(() => setNeedleAmps(0), 1400);
      return;
    }

    audioEngine.play('fuse_blow');
    setBlownFlash(true);
    setScreenStatus(`OVERLOAD: ${current.toFixed(1)} A TRIP`);
    onNoise('fuse_overload', 0.32);
    onStatusChange(
      `OVERLOAD (${current.toFixed(1)} A) — Thermal breaker tripped! Increase total resistance.`
    );
    window.setTimeout(() => {
      setBlownFlash(false);
      setNeedleAmps(0);
    }, 950);
  };

  /**
   * Photorealistic cylindrical industrial ceramic cartridge fuse with turned brass ferrules,
   * specular tube lighting, knurled collar seams, geometric resistance bands, and stamped Ohms ink.
   */
  const renderCylindricalFuse = (
    cart: FuseCartridgeSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    isSelected: boolean
  ) => {
    const capW = Math.round(w * 0.21);
    const bodyX = x + capW - 2;
    const bodyW = w - capW * 2 + 4;
    const tubeY = y + 4;
    const tubeH = h - 8;

    return (
      <g filter="url(#fcDropShadow)">
        {/* Selection glow rim if tapped for Tap-to-Place */}
        {isSelected && (
          <rect
            x={x - 3}
            y={y - 1}
            width={w + 6}
            height={h + 2}
            rx={h * 0.36}
            fill="none"
            stroke={colAmber}
            strokeWidth="2.4"
          />
        )}

        {/* Cylindrical aged porcelain/ceramic body */}
        <rect
          x={bodyX}
          y={tubeY}
          width={bodyW}
          height={tubeH}
          rx="3"
          fill="url(#fcCeramicTube)"
          stroke="#25282c"
          strokeWidth="1.1"
        />

        {/* Subtle glossy cylinder highlight strip along top curve */}
        <rect
          x={bodyX + 2}
          y={tubeY + 3.5}
          width={bodyW - 4}
          height="3.2"
          rx="1.5"
          fill="#ffffff"
          fillOpacity="0.34"
        />

        {/* Turned brass/copper left ferrule cap */}
        <rect
          x={x}
          y={y + 2}
          width={capW}
          height={h - 4}
          rx="4"
          fill="url(#fcBrassCap)"
          stroke="#191612"
          strokeWidth="1.2"
        />
        {/* Turned brass/copper right ferrule cap */}
        <rect
          x={x + w - capW}
          y={y + 2}
          width={capW}
          height={h - 4}
          rx="4"
          fill="url(#fcBrassCap)"
          stroke="#191612"
          strokeWidth="1.2"
        />

        {/* Specular highlight lines + crimped ferrule collar grooves */}
        <line
          x1={x + 3}
          y1={y + 6.5}
          x2={x + capW - 3}
          y2={y + 6.5}
          stroke="#f5e6c4"
          strokeOpacity="0.55"
          strokeWidth="1.6"
        />
        <line
          x1={x + w - capW + 3}
          y1={y + 6.5}
          x2={x + w - 3}
          y2={y + 6.5}
          stroke="#f5e6c4"
          strokeOpacity="0.55"
          strokeWidth="1.6"
        />
        <line
          x1={x + capW - 3}
          y1={y + 3}
          x2={x + capW - 3}
          y2={y + h - 3}
          stroke="#2a2115"
          strokeWidth="1.4"
        />
        <line
          x1={x + w - capW + 3}
          y1={y + 3}
          x2={x + w - capW + 3}
          y2={y + h - 3}
          stroke="#2a2115"
          strokeWidth="1.4"
        />

        {/* Etched geometric resistance bands (color-independent for red/cyan glasses) */}
        {Array.from({ length: cart.bands }).map((_, bi) => (
          <rect
            key={bi}
            x={bodyX + 6 + bi * 5}
            y={tubeY + 1}
            width="2.5"
            height={tubeH - 2}
            fill="#24272b"
            fillOpacity="0.62"
          />
        ))}

        {/* Stamped ceramic ink Ohm rating */}
        <text
          x={x + w * 0.56}
          y={y + h / 2 + 5}
          textAnchor="middle"
          fill="#14171a"
          fontSize="14.5"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {cart.ohms} Ω
        </text>
      </g>
    );
  };

  /** Bolted brass screw terminal lug mounted onto the bakelite fuse plate */
  const renderTerminalBolt = (cx: number, cy: number) => (
    <g key={`${cx}-${cy}`}>
      <circle cx={cx} cy={cy} r="5.2" fill="url(#fcBrassCap)" stroke="#14120f" strokeWidth="1.2" />
      <line x1={cx - 3} y1={cy - 1.5} x2={cx + 3} y2={cy + 1.5} stroke="#1a1610" strokeWidth="1.2" />
    </g>
  );

  const activeCart = draggingId ? config.tray.find((c) => c.id === draggingId) : null;

  // Ammeter Target Arc Band (±1.05 A bold curved target sector over the photographed scale ticks + rim pointer)
  const targetA = config.targetCurrent;
  const bandStartDeg = ampsToDeg(Math.max(0.1, targetA - 1.05));
  const bandEndDeg = ampsToDeg(Math.min(11.9, targetA + 1.05));
  const targetDeg = ampsToDeg(targetA);
  const targetBandPath = describeArc(AMMETER_PIVOT.x, AMMETER_PIVOT.y, 86, bandStartDeg, bandEndDeg);
  const pointerTip = polarToCart(AMMETER_PIVOT.x, AMMETER_PIVOT.y, 92, targetDeg);
  const pointerBaseL = polarToCart(AMMETER_PIVOT.x, AMMETER_PIVOT.y, 105, targetDeg - 5.2);
  const pointerBaseR = polarToCart(AMMETER_PIVOT.x, AMMETER_PIVOT.y, 105, targetDeg + 5.2);

  // Braided wire paths for Series vs Parallel between the photographed brass jaws
  const seriesCablePath = 'M 244 358 H 264 M 426 358 H 458 V 410 H 542 V 358 H 574 M 736 358 H 766';
  const parallelCablePath =
    'M 244 358 H 264 M 244 358 V 416 H 550 V 358 H 574 M 426 358 H 458 V 398 H 756 V 358 H 736';
  const activeCablePath = mode === 'series' ? seriesCablePath : parallelCablePath;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1000 562.5"
      className="machine-svg-overlay"
      aria-label="High-Load Fuse Console Interactive Controls"
    >
      <defs>
        <filter id="fcDropShadow" x="-18%" y="-25%" width="136%" height="175%">
          <feDropShadow dx="0" dy="5" stdDeviation="3.5" floodColor="#040507" floodOpacity="0.78" />
        </filter>
        <filter id="fcCableShadow" x="-10%" y="-25%" width="120%" height="165%">
          <feDropShadow dx="0" dy="3" stdDeviation="2" floodColor="#030406" floodOpacity="0.85" />
        </filter>

        {/* Cylindrical porcelain ceramic tube shading */}
        <linearGradient id="fcCeramicTube" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#cfc8ba" />
          <stop offset="20%" stopColor="#ede7da" />
          <stop offset="55%" stopColor="#cbc2b2" />
          <stop offset="86%" stopColor="#8d8578" />
          <stop offset="100%" stopColor="#5e584f" />
        </linearGradient>

        {/* Turned brass/copper end-cap ferrule shading */}
        <linearGradient id="fcBrassCap" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#9f814e" />
          <stop offset="22%" stopColor="#e0c286" />
          <stop offset="52%" stopColor={colCopper} />
          <stop offset="84%" stopColor="#5c4424" />
          <stop offset="100%" stopColor="#382814" />
        </linearGradient>

        {/* Braided insulated cable jacket */}
        <linearGradient id="fcCableJacket" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#464d54" />
          <stop offset="50%" stopColor="#262b30" />
          <stop offset="100%" stopColor="#121518" />
        </linearGradient>
      </defs>

      {/* 1. Analog Ammeter Scale: Bold Target Arc Band, Rim Marker & Tapered Needle */}
      <g pointerEvents="none">
        {/* Bold high-contrast TARGET ZONE band painted directly onto the curved meter tick arc */}
        <path
          d={targetBandPath}
          fill="none"
          stroke="#15191c"
          strokeWidth="15"
          strokeLinecap="butt"
          strokeOpacity="0.88"
        />
        <path
          d={targetBandPath}
          fill="none"
          stroke={solved ? colPhosphor : colAmber}
          strokeWidth="10.5"
          strokeLinecap="butt"
          strokeOpacity="0.96"
        />
        {/* Precision center target tick bisecting the arc band */}
        {(() => {
          const inner = polarToCart(AMMETER_PIVOT.x, AMMETER_PIVOT.y, 76, targetDeg);
          const outer = polarToCart(AMMETER_PIVOT.x, AMMETER_PIVOT.y, 94, targetDeg);
          return (
            <line
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke="#111417"
              strokeWidth="2.4"
            />
          );
        })()}

        {/* Prominent triangular target pointer on outer dial rim */}
        <polygon
          points={`${pointerTip.x.toFixed(1)},${pointerTip.y.toFixed(1)} ${pointerBaseL.x.toFixed(1)},${pointerBaseL.y.toFixed(1)} ${pointerBaseR.x.toFixed(1)},${pointerBaseR.y.toFixed(1)}`}
          fill={solved ? colPhosphor : colAmber}
          stroke="#121518"
          strokeWidth="1.6"
        />

        {/* Crisp dial numeric ticks (0, 3, 6, 9, 12 A) inside the scale arc */}
        {[0, 3, 6, 9, 12].map((val) => {
          const pos = polarToCart(AMMETER_PIVOT.x, AMMETER_PIVOT.y, 66, ampsToDeg(val));
          return (
            <text
              key={val}
              x={pos.x}
              y={pos.y + 3.5}
              textAnchor="middle"
              fill="#191d20"
              fontSize="10"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              {val}
            </text>
          );
        })}

        {/* Centered stamped TARGET badge cleanly framed in the upper-middle white dial */}
        <rect
          x={AMMETER_PIVOT.x - 38}
          y={AMMETER_PIVOT.y - 47}
          width="76"
          height="17"
          rx="2.5"
          fill="#14181c"
          fillOpacity="0.94"
          stroke={solved ? colPhosphor : colAmber}
          strokeWidth="1.3"
        />
        <text
          x={AMMETER_PIVOT.x}
          y={AMMETER_PIVOT.y - 35.3}
          textAnchor="middle"
          fill={solved ? colPhosphor : colAmber}
          fontSize="9.2"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          GOAL {targetA.toFixed(1)}A
        </text>

        {/* Physics-damped tapered steel analog needle */}
        <g
          className="ammeter-needle-pivot"
          style={{
            transformOrigin: `${AMMETER_PIVOT.x}px ${AMMETER_PIVOT.y}px`,
            transform: `rotate(${ampsToDeg(needleAmps).toFixed(1)}deg)`,
          }}
        >
          {/* Soft drop shadow on white dial face */}
          <polygon
            points={`${AMMETER_PIVOT.x - 2.5},${AMMETER_PIVOT.y + 10} ${AMMETER_PIVOT.x + 2.5},${AMMETER_PIVOT.y + 10} ${AMMETER_PIVOT.x + 0.8},${AMMETER_PIVOT.y - 84} ${AMMETER_PIVOT.x - 0.8},${AMMETER_PIVOT.y - 84}`}
            fill="#000000"
            fillOpacity="0.22"
            transform="translate(2, 2)"
          />
          <polygon
            points={`${AMMETER_PIVOT.x - 2.6},${AMMETER_PIVOT.y + 10} ${AMMETER_PIVOT.x + 2.6},${AMMETER_PIVOT.y + 10} ${AMMETER_PIVOT.x + 0.8},${AMMETER_PIVOT.y - 85} ${AMMETER_PIVOT.x - 0.8},${AMMETER_PIVOT.y - 85}`}
            fill="#14181c"
          />
          <circle
            cx={AMMETER_PIVOT.x}
            cy={AMMETER_PIVOT.y}
            r="7.5"
            fill="#1b1f23"
            stroke="#7d868f"
            strokeWidth="1.5"
          />
          <circle cx={AMMETER_PIVOT.x} cy={AMMETER_PIVOT.y} r="2.5" fill={colCopper} />
        </g>
      </g>

      {/* 2. Top-Right Phosphor CRT Display & Mode/Engage Controls */}
      <g>
        <rect
          x="508"
          y="84"
          width="248"
          height="142"
          rx="6"
          fill={powered ? '#0d1512' : '#0a0c0e'}
          fillOpacity={powered ? 0.88 : 0.92}
          stroke={powered ? colPhosphor : colSteel}
          strokeOpacity={powered ? 0.45 : 0.25}
          strokeWidth="1.4"
        />

        {powered ? (
          <>
            <text
              x="524"
              y="108"
              fill={colPhosphor}
              fontSize="13.5"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              SOURCE: {config.sourceVoltage} V
            </text>
            <text
              x="742"
              y="108"
              textAnchor="end"
              fill={colAmber}
              fontSize="10.5"
              fontFamily="var(--font-mono)"
              fontWeight="600"
            >
              {mode.toUpperCase()}
            </text>

            {/* Wiring Mode Toggle Buttons inside CRT */}
            <g
              role="button"
              tabIndex={0}
              aria-pressed={mode === 'series'}
              aria-label="Select Series 2-slot wiring"
              data-fuse-mode="series"
              className="svg-interactive-control"
              onClick={() => {
                if (solved) return;
                audioEngine.unlock();
                audioEngine.play('switch_heavy');
                onSetMode('series');
              }}
            >
              <rect
                x="524"
                y="120"
                width="104"
                height="30"
                rx="3"
                fill={mode === 'series' ? colPhosphor : '#131b18'}
                fillOpacity={mode === 'series' ? 0.28 : 0.9}
                stroke={mode === 'series' ? colPhosphor : colSteel}
                strokeWidth={mode === 'series' ? 1.8 : 1}
              />
              <text
                x="576"
                y="139"
                textAnchor="middle"
                fill={mode === 'series' ? colBone : colSteel}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                SERIES
              </text>
            </g>

            <g
              role="button"
              tabIndex={0}
              aria-pressed={mode === 'parallel'}
              aria-label="Select Parallel 2-slot wiring"
              data-fuse-mode="parallel"
              className="svg-interactive-control"
              onClick={() => {
                if (solved) return;
                audioEngine.unlock();
                audioEngine.play('switch_heavy');
                onSetMode('parallel');
              }}
            >
              <rect
                x="636"
                y="120"
                width="104"
                height="30"
                rx="3"
                fill={mode === 'parallel' ? colPhosphor : '#131b18'}
                fillOpacity={mode === 'parallel' ? 0.28 : 0.9}
                stroke={mode === 'parallel' ? colPhosphor : colSteel}
                strokeWidth={mode === 'parallel' ? 1.8 : 1}
              />
              <text
                x="688"
                y="139"
                textAnchor="middle"
                fill={mode === 'parallel' ? colBone : colSteel}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                PARALLEL
              </text>
            </g>

            {/* Engage Load Button */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Engage Fuse Load"
              data-fuse-engage="true"
              className="svg-interactive-control"
              onClick={handleEngageLoad}
            >
              <rect
                x="524"
                y="160"
                width="216"
                height="32"
                rx="3"
                fill={solved ? colPhosphor : colAmber}
                fillOpacity={solved ? 0.25 : 0.9}
                stroke={solved ? colPhosphor : colBone}
                strokeWidth="1.5"
              />
              <text
                x="632"
                y="180"
                textAnchor="middle"
                fill={solved ? colPhosphor : '#111418'}
                fontSize="12"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {solved ? '✓ MAGNETIC LATCH OPEN' : '⚡ ENGAGE LOAD'}
              </text>
            </g>

            <text
              x="632"
              y="214"
              textAnchor="middle"
              fill={blownFlash ? colAlert : colPhosphor}
              fontSize="10"
              fontFamily="var(--font-mono)"
              fontWeight="600"
            >
              {screenStatus}
            </text>
          </>
        ) : (
          <g pointerEvents="none">
            <text
              x="632"
              y="148"
              textAnchor="middle"
              fill={colSteel}
              fontSize="13"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              [ NO BUS POWER ]
            </text>
            <text
              x="632"
              y="172"
              textAnchor="middle"
              fill={colSteel}
              fillOpacity="0.72"
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              RESTORE GENERATOR BAY BREAKER
            </text>
          </g>
        )}
      </g>

      {/* 3. Realistic Braided Insulated Jumper Cables & Bolted Brass Terminal Lugs */}
      <g pointerEvents="none" filter="url(#fcCableShadow)" opacity={powered ? 0.95 : 0.45}>
        {/* Thick rubber/fabric outer cable sheath */}
        <path
          d={activeCablePath}
          fill="none"
          stroke="#111418"
          strokeWidth="8.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {/* Braided insulated cable core */}
        <path
          d={activeCablePath}
          fill="none"
          stroke="url(#fcCableJacket)"
          strokeWidth="5.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {/* Woven metallic copper/phosphor tracer braid (color-independent texture) */}
        <path
          d={activeCablePath}
          fill="none"
          stroke={blownFlash ? colAlert : mode === 'series' ? colPhosphor : colAmber}
          strokeOpacity={powered ? 0.78 : 0.25}
          strokeWidth="2.1"
          strokeDasharray="3 3"
          strokeLinejoin="round"
        />

        {/* Bolted brass terminal lugs anchoring cable ends onto the bakelite board */}
        {renderTerminalBolt(244, 358)}
        {renderTerminalBolt(458, 358)}
        {renderTerminalBolt(550, 358)}
        {renderTerminalBolt(760, 358)}

        {/* Physical riveted mode jumper plate centered between slots */}
        <rect
          x="456"
          y="300"
          width="88"
          height="20"
          rx="2"
          fill="#15191d"
          fillOpacity="0.92"
          stroke={powered ? (mode === 'series' ? colPhosphor : colAmber) : '#555d65'}
          strokeWidth="1.2"
        />
        <circle cx="462" cy="310" r="1.6" fill="#707880" />
        <circle cx="538" cy="310" r="1.6" fill="#707880" />
        <text
          x="500"
          y="313.5"
          textAnchor="middle"
          fill={powered ? colBone : colSteel}
          fontSize="8.8"
          fontFamily="var(--font-mono)"
          fontWeight="700"
          letterSpacing="0.08em"
        >
          {mode === 'series' ? 'SERIES LINK' : 'PARALLEL BUS'}
        </text>
      </g>

      {/* 4. Two Horizontal Brass Fuse Clip Slots */}
      {SLOT_RECTS.map((sr, idx) => {
        const slotIdx = idx as 0 | 1;
        const placedCart = config.tray.find((c) => c.id === slots[slotIdx]) ?? null;
        const canDropHere = Boolean(selectedId || draggingId);
        return (
          <g
            key={slotIdx}
            role="button"
            tabIndex={0}
            aria-label={
              placedCart
                ? `Fuse Slot ${slotIdx + 1}: ${placedCart.ohms} Ohms (tap to remove)`
                : `Fuse Slot ${slotIdx + 1}: empty`
            }
            data-fuse-slot={slotIdx}
            className="svg-interactive-control"
            onClick={() => handleSlotTap(slotIdx)}
          >
            <rect
              x={sr.x}
              y={sr.y}
              width={sr.w}
              height={sr.h}
              rx="6"
              fill={canDropHere ? colAmber : 'transparent'}
              fillOpacity={canDropHere ? 0.14 : 0}
              stroke={canDropHere ? colAmber : '#7d868f'}
              strokeOpacity={canDropHere ? 0.88 : placedCart ? 0 : 0.35}
              strokeWidth={canDropHere ? 2 : 1.1}
              strokeDasharray={placedCart ? undefined : '5 4'}
            />
            {placedCart ? (
              renderCylindricalFuse(placedCart, sr.x + 14, sr.y + 7, sr.w - 28, sr.h - 14, false)
            ) : (
              <text
                x={sr.x + sr.w / 2}
                y={sr.y + sr.h / 2 + 4}
                textAnchor="middle"
                fill={colBone}
                fillOpacity="0.62"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fontWeight="600"
              >
                SLOT {slotIdx + 1}
              </text>
            )}
            {blownFlash && placedCart && (
              <rect
                x={sr.x + 12}
                y={sr.y + 4}
                width={sr.w - 24}
                height={sr.h - 8}
                rx="6"
                fill={colAlert}
                fillOpacity="0.45"
                pointerEvents="none"
              />
            )}
          </g>
        );
      })}

      {/* 5. Lower Steel Tray with 5 Cylindrical Ceramic & Brass Cartridges */}
      {config.tray.map((cart, idx) => {
        const installed = slots[0] === cart.id || slots[1] === cart.id;
        const isDragging = draggingId === cart.id;
        const isSelected = selectedId === cart.id;
        const cardW = 132;
        const cardH = 40;
        const x = 132 + idx * 150;
        const y = 468;

        if (installed) {
          return (
            <g key={cart.id} pointerEvents="none" opacity="0.42">
              <ellipse cx={x + cardW / 2} cy={y + cardH - 4} rx="52" ry="4" fill="#06080a" />
              <text
                x={x + cardW / 2}
                y={y + cardH / 2 + 3}
                textAnchor="middle"
                fill={colSteel}
                fontSize="9"
                fontFamily="var(--font-mono)"
              >
                [{cart.ohms} Ω IN SLOT]
              </text>
            </g>
          );
        }

        return (
          <g
            key={cart.id}
            role="button"
            tabIndex={0}
            aria-label={`Fuse cartridge ${cart.ohms} Ohms`}
            data-fuse-cartridge={cart.id}
            data-fuse-ohms={cart.ohms}
            className="svg-interactive-control"
            opacity={isDragging ? 0.3 : powered ? 1 : 0.55}
            onPointerDown={(e) => handleCartridgePointerDown(e, cart)}
            onPointerMove={handleCartridgePointerMove}
            onPointerUp={(e) => handleCartridgePointerUp(e, cart)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (!powered || solved) return;
                setSelectedId((prev) => (prev === cart.id ? null : cart.id));
              }
            }}
          >
            {/* Contact shadow on the brushed steel lower shelf */}
            <ellipse
              cx={x + cardW / 2}
              cy={y + cardH + 1}
              rx={cardW * 0.46}
              ry="4.5"
              fill="#050608"
              fillOpacity="0.7"
            />
            {renderCylindricalFuse(cart, x, y, cardW, cardH, isSelected)}
          </g>
        );
      })}

      {/* Floating cylindrical drag ghost */}
      {activeCart && dragPos && (
        <g pointerEvents="none" opacity="0.95">
          {renderCylindricalFuse(activeCart, dragPos.x - 68, dragPos.y - 20, 136, 40, true)}
        </g>
      )}
    </svg>
  );
}
