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
const SLOT_RECTS: readonly [{ x: number; y: number; w: number; h: number }, { x: number; y: number; w: number; h: number }] = [
  { x: 254, y: 332, w: 182, h: 52 }, // Slot 1 spanning brass clips 1 & 2
  { x: 564, y: 332, w: 182, h: 52 }, // Slot 2 spanning brass clips 3 & 4
];

const AMMETER_PIVOT = { x: 325, y: 202 };

function ampsToDeg(amps: number): number {
  const clamped = Math.max(0, Math.min(12.4, amps));
  return -44 + (clamped / 12) * 88;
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

    // Tap-to-Select toggle (also supports instant placement if user taps a slot next)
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
    // Tap installed cartridge to return it cleanly to the steel tray
    if (slots[slotIdx]) {
      audioEngine.play('click_metal');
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
      audioEngine.play('click_metal');
      setScreenStatus(`WEAK: ${current.toFixed(1)} A (NEED MORE)`);
      onStatusChange(
        `UNDERLOAD (${current.toFixed(1)} A) — Lower total resistance to raise current.`
      );
      window.setTimeout(() => setNeedleAmps(0), 1400);
      return;
    }

    // Over-current: fuse trips violently + emits loud noise for ThreatDirector!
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

  const renderCartridgeGraphic = (
    cart: FuseCartridgeSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    isSelected: boolean
  ) => {
    const capW = w * 0.2;
    return (
      <g>
        {/* Ceramic core */}
        <rect
          x={x + capW - 2}
          y={y + 4}
          width={w - capW * 2 + 4}
          height={h - 8}
          rx="4"
          fill="#d2cbbd"
          stroke={isSelected ? colAmber : '#2c3136'}
          strokeWidth={isSelected ? 2.6 : 1.4}
        />
        {/* Left & right brass endcaps */}
        <rect
          x={x}
          y={y + 2}
          width={capW}
          height={h - 4}
          rx="3"
          fill={colCopper}
          stroke="#191d21"
          strokeWidth="1.2"
        />
        <rect
          x={x + w - capW}
          y={y + 2}
          width={capW}
          height={h - 4}
          rx="3"
          fill={colCopper}
          stroke="#191d21"
          strokeWidth="1.2"
        />
        {/* Geometric resistance bands (color-independent) */}
        {Array.from({ length: cart.bands }).map((_, bi) => (
          <rect
            key={bi}
            x={x + capW + 6 + bi * 5}
            y={y + 6}
            width="2.6"
            height={h - 12}
            fill="#2b3036"
            fillOpacity="0.6"
          />
        ))}
        {/* Stamped Ohms value */}
        <text
          x={x + w * 0.56}
          y={y + h / 2 + 5.5}
          textAnchor="middle"
          fill="#15181b"
          fontSize="15"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {cart.ohms} Ω
        </text>
      </g>
    );
  };

  const activeCart = draggingId ? config.tray.find((c) => c.id === draggingId) : null;
  const targetMarkerDeg = ampsToDeg(config.targetCurrent);
  const targetRad = ((targetMarkerDeg - 90) * Math.PI) / 180;
  const markerX = AMMETER_PIVOT.x + Math.cos(targetRad) * 90;
  const markerY = AMMETER_PIVOT.y + Math.sin(targetRad) * 90;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1000 562.5"
      className="machine-svg-overlay"
      aria-label="High-Load Fuse Console Interactive Controls"
    >
      {/* 1. Analog Ammeter Scale Labels, Target Triangle & Spring Needle */}
      <g pointerEvents="none">
        {[0, 3, 6, 9, 12].map((val) => {
          const rad = ((ampsToDeg(val) - 90) * Math.PI) / 180;
          const lx = AMMETER_PIVOT.x + Math.cos(rad) * 70;
          const ly = AMMETER_PIVOT.y + Math.sin(rad) * 70;
          return (
            <text
              key={val}
              x={lx}
              y={ly + 3}
              textAnchor="middle"
              fill="#1f2326"
              fontSize="10"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              {val}
            </text>
          );
        })}
        <text
          x={AMMETER_PIVOT.x}
          y={AMMETER_PIVOT.y - 34}
          textAnchor="middle"
          fill="#30353a"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          AMPS
        </text>

        {/* Subtle mechanical target notch on outer dial rim */}
        <circle cx={markerX} cy={markerY} r="4.2" fill="#181c20" stroke={colAmber} strokeWidth="1.5" />

        {/* Physics-damped analog needle */}
        <g
          className="ammeter-needle-pivot"
          style={{
            transformOrigin: `${AMMETER_PIVOT.x}px ${AMMETER_PIVOT.y}px`,
            transform: `rotate(${ampsToDeg(needleAmps).toFixed(1)}deg)`,
          }}
        >
          <line
            x1={AMMETER_PIVOT.x}
            y1={AMMETER_PIVOT.y + 8}
            x2={AMMETER_PIVOT.x}
            y2={AMMETER_PIVOT.y - 84}
            stroke="#16191c"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx={AMMETER_PIVOT.x} cy={AMMETER_PIVOT.y} r="7" fill="#1b1f23" stroke={colSteel} strokeWidth="1.4" />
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
          fillOpacity={powered ? 0.86 : 0.92}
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
                audioEngine.play('click_metal');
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
                audioEngine.play('click_metal');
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

      {/* 3. Dynamic Copper Wiring Trace Highlight (Series vs Parallel) */}
      <g pointerEvents="none" opacity={powered ? 0.85 : 0.18}>
        {mode === 'series' ? (
          <path
            d="M 244 358 H 264 M 426 358 H 458 V 408 H 542 V 358 H 574 M 736 358 H 766"
            fill="none"
            stroke={blownFlash ? colAlert : colPhosphor}
            strokeWidth="2.8"
            strokeDasharray={solved ? undefined : '6 4'}
          />
        ) : (
          <path
            d="M 244 358 H 264 M 244 358 V 414 H 550 V 358 H 574 M 426 358 H 458 V 400 H 756 V 358 H 736"
            fill="none"
            stroke={blownFlash ? colAlert : colAmber}
            strokeWidth="2.8"
            strokeDasharray={solved ? undefined : '6 4'}
          />
        )}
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
              fillOpacity={canDropHere ? 0.12 : 0}
              stroke={canDropHere ? colAmber : colSteel}
              strokeOpacity={canDropHere ? 0.85 : 0.3}
              strokeWidth={canDropHere ? 2 : 1.2}
              strokeDasharray={placedCart ? undefined : '5 4'}
            />
            {placedCart ? (
              renderCartridgeGraphic(placedCart, sr.x + 16, sr.y + 8, sr.w - 32, sr.h - 16, false)
            ) : (
              <text
                x={sr.x + sr.w / 2}
                y={sr.y + sr.h / 2 + 4}
                textAnchor="middle"
                fill={colBone}
                fillOpacity="0.65"
                fontSize="11"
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
                fillOpacity="0.42"
                pointerEvents="none"
              />
            )}
          </g>
        );
      })}

      {/* 5. Lower Steel Tray with 5 Ceramic & Brass Cartridges */}
      {config.tray.map((cart, idx) => {
        const installed = slots[0] === cart.id || slots[1] === cart.id;
        const isDragging = draggingId === cart.id;
        const isSelected = selectedId === cart.id;
        const cardW = 132;
        const cardH = 40;
        const x = 132 + idx * 150;
        const y = 468;

        if (installed) {
          // Subtle ghost outline showing slot where cartridge came from
          return (
            <rect
              key={cart.id}
              x={x}
              y={y}
              width={cardW}
              height={cardH}
              rx="5"
              fill="none"
              stroke={colSteel}
              strokeOpacity="0.24"
              strokeDasharray="4 4"
              pointerEvents="none"
            />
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
            opacity={isDragging ? 0.35 : powered ? 1 : 0.55}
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
            {renderCartridgeGraphic(cart, x, y, cardW, cardH, isSelected)}
          </g>
        );
      })}

      {/* Floating drag ghost */}
      {activeCart && dragPos && (
        <g pointerEvents="none" opacity="0.94">
          {renderCartridgeGraphic(activeCart, dragPos.x - 68, dragPos.y - 20, 136, 40, true)}
        </g>
      )}
    </svg>
  );
}
