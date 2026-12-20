import { useRef, useState } from 'preact/hooks';
import {
  evaluateOsmosisMixture,
  formatConcPct,
  type OsmosisPuzzleConfig,
  type OsmosisVialSpec,
  type VialShapeKind,
} from '../rngGenerator';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../../../engine/renderer/duboisColor';
import { audioEngine } from '../../../engine/audio/OfflineAudioEngine';

interface OsmosisStabilizerViewProps {
  config: OsmosisPuzzleConfig;
  storageCollected: boolean;
  solved: boolean;
  wells: [string | null, string | null];
  anaglyphEnabled: boolean;
  onSetWell: (wellIndex: 0 | 1, vialId: string | null) => void;
  onSolve: () => void;
  onNoise: (kind: 'bio_contaminant', intensity?: number) => void;
  onStatusChange: (msg: string) => void;
}

// Visually calibrated on bio_06_closeup_osmosis_rgb.webp (1600 x 900)
const VIEWPORT = { cx: 522, cy: 371, r: 184 };
const LCD_RECT = { x: 836, y: 162, w: 436, h: 164 };
const WELL_CENTERS: readonly [{ cx: number; cy: number; r: number }, { cx: number; cy: number; r: number }] = [
  { cx: 918, cy: 514, r: 66 },
  { cx: 1194, cy: 514, r: 66 },
];
const RACK_SLOTS_X = [419, 608, 800, 992, 1181] as const;

function VialShape({
  shape,
  cx,
  cy,
  r,
  stroke,
}: {
  shape: VialShapeKind;
  cx: number;
  cy: number;
  r: number;
  stroke: string;
}) {
  switch (shape) {
    case 'circle':
      return <circle cx={cx} cy={cy} r={r} fill="none" stroke={stroke} strokeWidth="2.2" />;
    case 'triangle':
      return (
        <polygon
          points={`${cx},${cy - r} ${cx + r},${cy + r * 0.85} ${cx - r},${cy + r * 0.85}`}
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
        />
      );
    case 'square':
      return (
        <rect
          x={cx - r * 0.85}
          y={cy - r * 0.85}
          width={r * 1.7}
          height={r * 1.7}
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
        />
      );
    case 'diamond':
      return (
        <polygon
          points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
        />
      );
    case 'hexagon':
      return (
        <polygon
          points={`${cx - r * 0.5},${cy - r * 0.86} ${cx + r * 0.5},${cy - r * 0.86} ${cx + r},${cy} ${cx + r * 0.5},${cy + r * 0.86} ${cx - r * 0.5},${cy + r * 0.86} ${cx - r},${cy}`}
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
        />
      );
  }
}

export function OsmosisStabilizerView({
  config,
  storageCollected,
  solved,
  wells,
  anaglyphEnabled,
  onSetWell,
  onSolve,
  onNoise,
  onStatusChange,
}: OsmosisStabilizerViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [contamAlert, setContamAlert] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; id: string; moved: boolean } | null>(null);

  const colBone = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);
  const colAmber = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const colPhosphor = toDuboisOverlayColor(DIEGETIC_PALETTE.phosphorSoft, anaglyphEnabled);
  const colSteel = toDuboisOverlayColor(DIEGETIC_PALETTE.steelLight, anaglyphEnabled);
  const colAlert = toDuboisOverlayColor(DIEGETIC_PALETTE.alertMuted, anaglyphEnabled);

  const vialA = wells[0] ? config.vials.find((v) => v.id === wells[0]) ?? null : null;
  const vialB = wells[1] ? config.vials.find((v) => v.id === wells[1]) ?? null : null;
  const liveEval = vialA && vialB ? evaluateOsmosisMixture(vialA, vialB, config.mixMode) : null;

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 800, y: 450 };
    const r = svg.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * 1600,
      y: ((clientY - r.top) / Math.max(1, r.height)) * 900,
    };
  };

  const findWellAt = (x: number, y: number): 0 | 1 | null => {
    for (let i = 0; i < 2; i++) {
      const w = WELL_CENTERS[i];
      if (Math.hypot(x - w.cx, y - w.cy) <= w.r + 34) {
        return i as 0 | 1;
      }
    }
    return null;
  };

  const placeInWell = (wellIdx: 0 | 1, vialId: string) => {
    if (solved || !storageCollected) return;
    setContamAlert(false);
    audioEngine.play('vial_clink', wellIdx === 0 ? -0.15 : 0.15);
    onSetWell(wellIdx, vialId);
    setSelectedId(null);
    const v = config.vials.find((x) => x.id === vialId);
    if (v) {
      onStatusChange(
        `Loaded ${v.displayLabel} into Well ${wellIdx === 0 ? 'A' : 'B'} (${config.wellVolumesMl[wellIdx]} mL).`
      );
    }
  };

  const handleVialPointerDown = (e: PointerEvent, vial: OsmosisVialSpec) => {
    if (solved || !storageCollected) return;
    e.stopPropagation();
    const p = clientToSvg(e.clientX, e.clientY);
    dragStartRef.current = { x: p.x, y: p.y, id: vial.id, moved: false };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handleVialPointerMove = (e: PointerEvent) => {
    const ds = dragStartRef.current;
    if (!ds) return;
    const p = clientToSvg(e.clientX, e.clientY);
    if (!ds.moved && Math.hypot(p.x - ds.x, p.y - ds.y) > 10) {
      ds.moved = true;
      setDraggingId(ds.id);
      setSelectedId(ds.id);
    }
    if (ds.moved) {
      setDragPos(p);
    }
  };

  const handleVialPointerUp = (e: PointerEvent, vial: OsmosisVialSpec) => {
    const ds = dragStartRef.current;
    dragStartRef.current = null;
    if ((e.currentTarget as Element).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    }

    if (ds?.moved) {
      const p = clientToSvg(e.clientX, e.clientY);
      const hitWell = findWellAt(p.x, p.y);
      setDraggingId(null);
      setDragPos(null);
      if (hitWell !== null) {
        placeInWell(hitWell, vial.id);
      }
      return;
    }

    // Tap-to-Select / Tap-to-Place fallback
    setDraggingId(null);
    setDragPos(null);
    audioEngine.play('vial_clink');
    if (selectedId === vial.id) {
      setSelectedId(null);
    } else {
      setSelectedId(vial.id);
      onStatusChange(
        `Selected ${vial.displayLabel}. Tap Mixing Well A (${config.wellVolumesMl[0]} mL) or Well B (${config.wellVolumesMl[1]} mL).`
      );
    }
  };

  const handleWellClick = (wellIdx: 0 | 1) => {
    if (solved) return;
    if (!storageCollected) {
      audioEngine.play('click_metal');
      onStatusChange('TRAY EMPTY — Collect the 5-vial rack from the Wet Lab refrigerator first.');
      return;
    }
    if (selectedId) {
      placeInWell(wellIdx, selectedId);
      return;
    }
    if (wells[wellIdx]) {
      audioEngine.play('vial_clink');
      setContamAlert(false);
      onSetWell(wellIdx, null);
      onStatusChange(`Removed vial from Well ${wellIdx === 0 ? 'A' : 'B'}.`);
    }
  };

  const handleStabilize = () => {
    if (solved) return;
    if (!storageCollected) {
      audioEngine.play('click_metal');
      onStatusChange('TRAY EMPTY — Collect the 5-vial rack from the Wet Lab refrigerator first.');
      return;
    }
    if (!vialA || !vialB || !liveEval) {
      audioEngine.play('click_metal');
      onStatusChange('Load 2 buffer vials into Mixing Wells A and B before stabilizing.');
      return;
    }

    if (liveEval.contaminated) {
      setContamAlert(true);
      audioEngine.play('spark_short');
      onNoise('bio_contaminant', 0.36);
      onStatusChange('BIO-CONTAMINATION DETECTED — One vial failed sterility! Check NOTE 1B in Genetics Lab.');
      return;
    }

    if (!liveEval.exactIsotonic) {
      audioEngine.play('spark_short');
      onNoise('bio_contaminant', 0.22);
      const hint =
        liveEval.tonicity === 'hypotonic'
          ? `Mixture ${liveEval.displayPct} is HYPOTONIC (< 0.90%) — cells bursting! Increase NaCl.`
          : `Mixture ${liveEval.displayPct} is HYPERTONIC (> 0.90%) — cells shriveling! Lower NaCl.`;
      onStatusChange(hint);
      return;
    }

    audioEngine.play('latch_unlock');
    onStatusChange('ISOTONIC 0.90% NaCl LOCKED — Stage 01 complete! Proceed to Genetics Lab.');
    onSolve();
  };

  // Cell state for circular microscope visualization
  const cellMode: 'idle' | 'hypotonic' | 'hypertonic' | 'isotonic' | 'contaminated' = solved
    ? 'isotonic'
    : contamAlert || (liveEval?.exactIsotonic && liveEval.contaminated)
      ? 'contaminated'
      : liveEval
        ? liveEval.tonicity
        : 'idle';

  const cellPositions = [
    { x: 455, y: 318 },
    { x: 582, y: 306 },
    { x: 522, y: 374 },
    { x: 462, y: 432 },
    { x: 586, y: 426 },
  ];

  const draggedVial = draggingId ? config.vials.find((v) => v.id === draggingId) ?? null : null;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1600 900"
      className="machine-svg-overlay"
      role="group"
      aria-label="Osmosis Cell Stabilizer interactive panel"
    >
      <defs>
        <clipPath id="bioOsmosisLensClip">
          <circle cx={VIEWPORT.cx} cy={VIEWPORT.cy} r={VIEWPORT.r} />
        </clipPath>
      </defs>

      {/* 1. Circular Microscope Live Cell Viewport */}
      <g clipPath="url(#bioOsmosisLensClip)">
        <circle cx={VIEWPORT.cx} cy={VIEWPORT.cy} r={VIEWPORT.r} fill="#0b1113" fillOpacity="0.82" />
        {/* Optical reticle crosshairs & ring */}
        <line x1={VIEWPORT.cx - 170} y1={VIEWPORT.cy} x2={VIEWPORT.cx + 170} y2={VIEWPORT.cy} stroke={colSteel} strokeOpacity="0.2" strokeWidth="1.2" />
        <line x1={VIEWPORT.cx} y1={VIEWPORT.cy - 170} x2={VIEWPORT.cx} y2={VIEWPORT.cy + 170} stroke={colSteel} strokeOpacity="0.2" strokeWidth="1.2" />
        <circle cx={VIEWPORT.cx} cy={VIEWPORT.cy} r="118" fill="none" stroke={colSteel} strokeOpacity="0.18" strokeDasharray="6 5" />

        {cellPositions.map((pos, idx) => {
          if (cellMode === 'hypotonic') {
            return (
              <g key={idx}>
                <circle cx={pos.x} cy={pos.y} r="36" fill={colAlert} fillOpacity="0.16" stroke={colAlert} strokeWidth="2.8" strokeDasharray="10 6" />
                <circle cx={pos.x} cy={pos.y} r="22" fill="none" stroke={colBone} strokeOpacity="0.45" strokeWidth="1.4" />
              </g>
            );
          }
          if (cellMode === 'hypertonic') {
            const pts = Array.from({ length: 12 }, (_, k) => {
              const ang = (k * Math.PI) / 6;
              const rad = k % 2 === 0 ? 27 : 15;
              return `${(pos.x + Math.cos(ang) * rad).toFixed(1)},${(pos.y + Math.sin(ang) * rad).toFixed(1)}`;
            }).join(' ');
            return (
              <polygon key={idx} points={pts} fill={colAmber} fillOpacity="0.22" stroke={colAmber} strokeWidth="2.4" />
            );
          }
          if (cellMode === 'contaminated') {
            return (
              <g key={idx}>
                <circle cx={pos.x} cy={pos.y} r="26" fill={colAlert} fillOpacity="0.2" stroke={colAlert} strokeWidth="2.2" />
                <line x1={pos.x - 16} y1={pos.y - 12} x2={pos.x + 16} y2={pos.y + 12} stroke={colAlert} strokeWidth="3" />
                <line x1={pos.x + 16} y1={pos.y - 12} x2={pos.x - 16} y2={pos.y + 12} stroke={colAlert} strokeWidth="3" />
              </g>
            );
          }
          if (cellMode === 'isotonic') {
            return (
              <g key={idx}>
                <circle cx={pos.x} cy={pos.y} r="29" fill={colPhosphor} fillOpacity="0.22" stroke={colPhosphor} strokeWidth="2.8" />
                <ellipse cx={pos.x} cy={pos.y} rx="13" ry="10" fill="none" stroke={colBone} strokeOpacity="0.72" strokeWidth="1.8" />
              </g>
            );
          }
          return (
            <g key={idx} opacity="0.45">
              <circle cx={pos.x} cy={pos.y} r="25" fill="none" stroke={colSteel} strokeWidth="1.8" />
              <circle cx={pos.x} cy={pos.y} r="10" fill="none" stroke={colSteel} strokeWidth="1.2" />
            </g>
          );
        })}

        {/* Status badge anchored cleanly at bottom of microscope lens */}
        <rect x={VIEWPORT.cx - 142} y={VIEWPORT.cy + 114} width="284" height="34" rx="5" fill="#090e10" fillOpacity="0.88" stroke={cellMode === 'isotonic' ? colPhosphor : cellMode === 'idle' ? colSteel : colAlert} strokeWidth="1.6" />
        <text
          x={VIEWPORT.cx}
          y={VIEWPORT.cy + 136}
          textAnchor="middle"
          fill={cellMode === 'isotonic' ? colPhosphor : cellMode === 'idle' ? colBone : colAlert}
          fontSize="16"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {cellMode === 'isotonic'
            ? 'ISOTONIC 0.90% · STABLE'
            : cellMode === 'hypotonic'
              ? 'HYPOTONIC · CELL LYSIS'
              : cellMode === 'hypertonic'
                ? 'HYPERTONIC · CRENATION'
                : cellMode === 'contaminated'
                  ? 'CONTAMINATION REJECTED'
                  : 'CELL SAMPLE · STANDBY'}
        </text>
      </g>

      {/* 2. Top-Right LCD Readout + STABILIZE Action Button */}
      <g>
        <rect
          x={LCD_RECT.x}
          y={LCD_RECT.y}
          width={LCD_RECT.w}
          height={LCD_RECT.h}
          rx="6"
          fill="#091012"
          fillOpacity="0.88"
          stroke={solved ? colPhosphor : colSteel}
          strokeOpacity="0.55"
          strokeWidth="2"
        />
        <text x={LCD_RECT.x + 18} y={LCD_RECT.y + 30} fill={colSteel} fontSize="15" fontFamily="var(--font-mono)" fontWeight="600">
          TARGET: 0.90% NaCl · {config.mixMode === '1:1' ? 'RATIO 1:1 (15+15 mL)' : 'WEIGHTED 20 mL : 10 mL'}
        </text>

        <text
          x={LCD_RECT.x + 18}
          y={LCD_RECT.y + 78}
          fill={
            solved
              ? colPhosphor
              : contamAlert
                ? colAlert
                : liveEval?.exactIsotonic && !liveEval.contaminated
                  ? colPhosphor
                  : colBone
          }
          fontSize="30"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {solved
            ? '0.90% LOCKED'
            : !storageCollected
              ? 'NO VIALS'
              : liveEval
                ? `MIX: ${liveEval.displayPct}`
                : 'LOAD 2 VIALS'}
        </text>

        <text x={LCD_RECT.x + 18} y={LCD_RECT.y + 114} fill={colAmber} fontSize="15" fontFamily="var(--font-mono)">
          A: {vialA ? vialA.displayLabel : '---'} · B: {vialB ? vialB.displayLabel : '---'}
        </text>
        <text x={LCD_RECT.x + 18} y={LCD_RECT.y + 144} fill={colSteel} fontSize="13.5" fontFamily="var(--font-mono)">
          {!storageCollected
            ? 'OPEN WET LAB FRIDGE FOR RACK'
            : config.codedVials
              ? 'CODES BUF-I..V LOGGED IN NOTE 1B'
              : 'AVG = (WELL A + WELL B) ÷ 2'}
        </text>

        {/* Tactile STABILIZE trigger button inside right side of LCD */}
        <g
          role="button"
          tabIndex={0}
          aria-label="Stabilize cell osmosis mixture"
          style={{ cursor: solved ? 'default' : 'pointer' }}
          onClick={handleStabilize}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleStabilize();
            }
          }}
        >
          <rect
            x={LCD_RECT.x + 286}
            y={LCD_RECT.y + 44}
            width="134"
            height="72"
            rx="6"
            fill={solved ? colPhosphor : liveEval ? colAmber : '#1b2327'}
            fillOpacity={solved ? 0.24 : liveEval ? 0.25 : 0.85}
            stroke={solved ? colPhosphor : liveEval ? colAmber : colSteel}
            strokeWidth="2.4"
          />
          <text
            x={LCD_RECT.x + 353}
            y={LCD_RECT.y + 86}
            textAnchor="middle"
            fill={solved ? colPhosphor : liveEval ? colBone : colSteel}
            fontSize="18"
            fontFamily="var(--font-mono)"
            fontWeight="700"
          >
            {solved ? 'ONLINE ✓' : 'STABILIZE'}
          </text>
        </g>
      </g>

      {/* 3. Mixing Wells A & B */}
      {WELL_CENTERS.map((w, idx) => {
        const wellIdx = idx as 0 | 1;
        const seated = wellIdx === 0 ? vialA : vialB;
        const highlighted = Boolean(selectedId) && !solved;
        return (
          <g
            key={idx}
            role="button"
            tabIndex={0}
            aria-label={`Mixing Well ${wellIdx === 0 ? 'A' : 'B'}, ${config.wellVolumesMl[wellIdx]} milliliters${seated ? `, loaded with ${seated.displayLabel}` : ', empty'}`}
            style={{ cursor: solved ? 'default' : 'pointer' }}
            onClick={() => handleWellClick(wellIdx)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleWellClick(wellIdx);
              }
            }}
          >
            <circle
              cx={w.cx}
              cy={w.cy}
              r={w.r}
              fill={seated ? '#121d20' : '#0b1012'}
              fillOpacity={seated ? 0.85 : 0.42}
              stroke={seated ? (solved ? colPhosphor : colAmber) : highlighted ? colBone : colSteel}
              strokeWidth={highlighted || seated ? 3.2 : 1.8}
              strokeDasharray={seated ? undefined : '8 6'}
            />
            {/* Volume & Well plate label above well */}
            <rect x={w.cx - 72} y={w.cy - 102} width="144" height="26" rx="4" fill="#0d1316" fillOpacity="0.88" stroke={colSteel} strokeOpacity="0.6" />
            <text
              x={w.cx}
              y={w.cy - 84}
              textAnchor="middle"
              fill={colBone}
              fontSize="15"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              WELL {wellIdx === 0 ? 'A' : 'B'} · {config.wellVolumesMl[wellIdx]} mL
            </text>

            {seated ? (
              <g>
                <VialShape shape={seated.shape} cx={w.cx} cy={w.cy - 14} r={15} stroke={solved ? colPhosphor : colAmber} />
                <text
                  x={w.cx}
                  y={w.cy + 26}
                  textAnchor="middle"
                  fill={colBone}
                  fontSize="18"
                  fontFamily="var(--font-mono)"
                  fontWeight="700"
                >
                  {config.codedVials ? seated.code : formatConcPct(seated.concTenths)}
                </text>
                {!solved && (
                  <text x={w.cx} y={w.cy + 46} textAnchor="middle" fill={colSteel} fontSize="11.5" fontFamily="var(--font-mono)">
                    TAP TO REMOVE
                  </text>
                )}
              </g>
            ) : (
              <text
                x={w.cx}
                y={w.cy + 6}
                textAnchor="middle"
                fill={highlighted ? colBone : colSteel}
                fontSize="15"
                fontFamily="var(--font-mono)"
                fontWeight="600"
              >
                {highlighted ? 'DROP / TAP' : 'EMPTY'}
              </text>
            )}
          </g>
        );
      })}

      {/* 4. Bottom Recessed 5-Vial Rack (Empty until Wet Lab Refrigerator is collected!) */}
      {!storageCollected ? (
        <g>
          <rect x="315" y="704" width="970" height="72" rx="6" fill="#0c1113" fillOpacity="0.82" stroke={colAmber} strokeWidth="2" strokeDasharray="8 6" />
          <text x="800" y="747" textAnchor="middle" fill={colAmber} fontSize="22" fontFamily="var(--font-mono)" fontWeight="700">
            TRAY EMPTY — COLLECT 5-VIAL RACK FROM WET LAB REFRIGERATOR
          </text>
        </g>
      ) : (
        config.vials.map((vial, idx) => {
          const cx = RACK_SLOTS_X[idx];
          const cy = 742;
          const isSeated = wells[0] === vial.id || wells[1] === vial.id;
          const isSelected = selectedId === vial.id;
          const isDragging = draggingId === vial.id;

          if (isSeated || isDragging) {
            return (
              <g key={vial.id} opacity="0.38">
                <ellipse cx={cx} cy={782} rx="48" ry="12" fill="none" stroke={colSteel} strokeDasharray="4 4" strokeWidth="1.6" />
                <text x={cx} y={760} textAnchor="middle" fill={colSteel} fontSize="14" fontFamily="var(--font-mono)">
                  {isSeated ? 'IN WELL' : '...'}
                </text>
              </g>
            );
          }

          return (
            <g
              key={vial.id}
              role="button"
              tabIndex={0}
              aria-label={`Buffer vial ${vial.displayLabel}`}
              aria-pressed={isSelected}
              style={{ cursor: solved ? 'default' : 'grab', touchAction: 'none' }}
              onPointerDown={(e) => handleVialPointerDown(e, vial)}
              onPointerMove={handleVialPointerMove}
              onPointerUp={(e) => handleVialPointerUp(e, vial)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedId(isSelected ? null : vial.id);
                }
              }}
            >
              {/* Tactile borosilicate vial silhouette */}
              <rect
                x={cx - 46}
                y={cy - 68}
                width="92"
                height="120"
                rx="14"
                fill="#141e22"
                fillOpacity="0.92"
                stroke={isSelected ? colBone : colAmber}
                strokeWidth={isSelected ? 3.6 : 2.1}
              />
              {/* Metallic cap */}
              <rect x={cx - 32} y={cy - 82} width="64" height="18" rx="4" fill="#3a454a" stroke={colSteel} strokeWidth="1.5" />
              {/* Liquid meniscus band */}
              <rect x={cx - 40} y={cy - 8} width="80" height="52" rx="8" fill={colSteel} fillOpacity="0.22" />
              <VialShape shape={vial.shape} cx={cx} cy={cy - 36} r={13} stroke={isSelected ? colBone : colAmber} />
              <text
                x={cx}
                y={cy + 20}
                textAnchor="middle"
                fill={colBone}
                fontSize={config.codedVials ? '19' : '18'}
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {config.codedVials ? vial.code : formatConcPct(vial.concTenths)}
              </text>
              <text x={cx} y={cy + 40} textAnchor="middle" fill={colSteel} fontSize="11.5" fontFamily="var(--font-mono)">
                {config.codedVials ? 'SEE NOTE 1B' : 'NaCl'}
              </text>
            </g>
          );
        })
      )}

      {/* Dragging ghost vial */}
      {draggedVial && dragPos && (
        <g pointerEvents="none" opacity="0.92">
          <rect
            x={dragPos.x - 46}
            y={dragPos.y - 60}
            width="92"
            height="112"
            rx="14"
            fill="#141e22"
            stroke={colBone}
            strokeWidth="3.2"
          />
          <VialShape shape={draggedVial.shape} cx={dragPos.x} cy={dragPos.y - 26} r={13} stroke={colBone} />
          <text x={dragPos.x} y={dragPos.y + 24} textAnchor="middle" fill={colBone} fontSize="18" fontFamily="var(--font-mono)" fontWeight="700">
            {config.codedVials ? draggedVial.code : formatConcPct(draggedVial.concTenths)}
          </text>
        </g>
      )}
    </svg>
  );
}
