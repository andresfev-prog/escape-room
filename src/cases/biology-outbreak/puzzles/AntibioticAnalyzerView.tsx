import { useRef, useState } from 'preact/hooks';
import type { AntibioticPuzzleConfig, AntibioticSpec, VialShapeKind } from '../rngGenerator';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../../../engine/renderer/duboisColor';
import { audioEngine } from '../../../engine/audio/OfflineAudioEngine';

interface AntibioticAnalyzerViewProps {
  config: AntibioticPuzzleConfig;
  dnaSolved: boolean;
  storageCollected: boolean;
  solved: boolean;
  ports: [string | null, string | null];
  anaglyphEnabled: boolean;
  onSetPort: (portIndex: 0 | 1, abxId: string | null) => void;
  onSolve: () => void;
  onNoise: (kind: 'bio_antibiotic_error', intensity?: number) => void;
  onStatusChange: (msg: string) => void;
}

// Visually calibrated on bio_08_closeup_antibiotic_rgb.webp (1600 x 900)
const PETRI = { cx: 618, cy: 371, r: 204 };
const DISC_OFFSETS = [
  { dx: -82, dy: -76 },
  { dx: 82, dy: -76 },
  { dx: -82, dy: 72 },
  { dx: 82, dy: 72 },
] as const;
const PORT_CENTERS: readonly [{ cx: number; cy: number; r: number }, { cx: number; cy: number; r: number }] = [
  { cx: 1205, cy: 171, r: 54 },
  { cx: 1205, cy: 320, r: 54 },
];
const TRAY_WELLS_X = [344, 525, 704, 883] as const;
const CHAMBER_RECT = { x: 1068, y: 468, w: 234, h: 316 };

function AbxShape({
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
      return <circle cx={cx} cy={cy} r={r} fill="none" stroke={stroke} strokeWidth="2.1" />;
    case 'triangle':
      return (
        <polygon
          points={`${cx},${cy - r} ${cx + r},${cy + r * 0.85} ${cx - r},${cy + r * 0.85}`}
          fill="none"
          stroke={stroke}
          strokeWidth="2.1"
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
          strokeWidth="2.1"
        />
      );
    case 'diamond':
      return (
        <polygon
          points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
          fill="none"
          stroke={stroke}
          strokeWidth="2.1"
        />
      );
    case 'hexagon':
      return (
        <polygon
          points={`${cx - r * 0.5},${cy - r * 0.86} ${cx + r * 0.5},${cy - r * 0.86} ${cx + r},${cy} ${cx + r * 0.5},${cy + r * 0.86} ${cx - r * 0.5},${cy + r * 0.86} ${cx - r},${cy}`}
          fill="none"
          stroke={stroke}
          strokeWidth="2.1"
        />
      );
  }
}

export function AntibioticAnalyzerView({
  config,
  dnaSolved,
  storageCollected,
  solved,
  ports,
  anaglyphEnabled,
  onSetPort,
  onSolve,
  onNoise,
  onStatusChange,
}: AntibioticAnalyzerViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [failedAttempt, setFailedAttempt] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; id: string; moved: boolean } | null>(null);

  const colBone = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);
  const colAmber = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const colPhosphor = toDuboisOverlayColor(DIEGETIC_PALETTE.phosphorSoft, anaglyphEnabled);
  const colSteel = toDuboisOverlayColor(DIEGETIC_PALETTE.steelLight, anaglyphEnabled);
  const colAlert = toDuboisOverlayColor(DIEGETIC_PALETTE.alertMuted, anaglyphEnabled);

  const isLocked = !dnaSolved;
  const canOperate = dnaSolved && storageCollected && !solved;

  const port1 = ports[0] ? config.antibiotics.find((a) => a.id === ports[0]) ?? null : null;
  const port2 = ports[1] ? config.antibiotics.find((a) => a.id === ports[1]) ?? null : null;

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 800, y: 450 };
    const r = svg.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * 1600,
      y: ((clientY - r.top) / Math.max(1, r.height)) * 900,
    };
  };

  const findPortAt = (x: number, y: number): 0 | 1 | null => {
    for (let i = 0; i < 2; i++) {
      const pt = PORT_CENTERS[i];
      if (Math.hypot(x - pt.cx, y - pt.cy) <= pt.r + 36) return i as 0 | 1;
    }
    return null;
  };

  const seatVial = (portIdx: 0 | 1, abxId: string) => {
    if (!canOperate) return;
    setFailedAttempt(false);
    audioEngine.play('vial_clink', 0.25);
    onSetPort(portIdx, abxId);
    setSelectedId(null);
    const abx = config.antibiotics.find((a) => a.id === abxId);
    if (abx) {
      onStatusChange(`Loaded ${abx.code} (${abx.name}) into Intake Port #${portIdx + 1}.`);
    }
  };

  const handleVialPointerDown = (e: PointerEvent, abx: AntibioticSpec) => {
    if (!canOperate) {
      if (isLocked) {
        audioEngine.play('click_metal');
        onStatusChange('STAGE 02 LOCKED — Verify DNA Bio-Key in Genetics Lab first.');
      }
      return;
    }
    e.stopPropagation();
    const p = clientToSvg(e.clientX, e.clientY);
    dragStartRef.current = { x: p.x, y: p.y, id: abx.id, moved: false };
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
    if (ds.moved) setDragPos(p);
  };

  const handleVialPointerUp = (e: PointerEvent, abx: AntibioticSpec) => {
    const ds = dragStartRef.current;
    dragStartRef.current = null;
    if ((e.currentTarget as Element).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    }

    if (ds?.moved) {
      const p = clientToSvg(e.clientX, e.clientY);
      const hitPort = findPortAt(p.x, p.y);
      setDraggingId(null);
      setDragPos(null);
      if (hitPort !== null) seatVial(hitPort, abx.id);
      return;
    }

    setDraggingId(null);
    setDragPos(null);
    audioEngine.play('vial_clink');
    if (selectedId === abx.id) {
      setSelectedId(null);
    } else {
      setSelectedId(abx.id);
      onStatusChange(`Selected ${abx.code} (${abx.haloMm} mm halo). Tap Intake Port #1 or #2.`);
    }
  };

  const handlePortClick = (portIdx: 0 | 1) => {
    if (solved) return;
    if (isLocked) {
      audioEngine.play('click_metal');
      onStatusChange('STAGE 02 LOCKED — Complete DNA Bio-Key Sequencer in Genetics Lab first.');
      return;
    }
    if (!storageCollected) {
      audioEngine.play('click_metal');
      onStatusChange('TRAY EMPTY — Collect the 4 antibiotic vials from the Micro Lab incubator first.');
      return;
    }
    if (selectedId) {
      seatVial(portIdx, selectedId);
      return;
    }
    if (ports[portIdx]) {
      audioEngine.play('vial_clink');
      setFailedAttempt(false);
      onSetPort(portIdx, null);
      onStatusChange(`Removed vial from Intake Port #${portIdx + 1}.`);
    }
  };

  const handleSynthesize = () => {
    if (solved) return;
    if (isLocked) {
      audioEngine.play('bolt_clang');
      onStatusChange('STAGE 02 LOCKED — Complete DNA Bio-Key Sequencer in Genetics Lab first.');
      return;
    }
    if (!storageCollected) {
      audioEngine.play('click_metal');
      onStatusChange('TRAY EMPTY — Retrieve the 4 antibiotic vials from the Incubator first.');
      return;
    }
    if (!port1 || !port2) {
      audioEngine.play('click_metal');
      onStatusChange('Load 2 effective antibiotic vials into Upper Ports #1 and #2 first.');
      return;
    }

    if (!port1.effective || !port2.effective) {
      setFailedAttempt(true);
      audioEngine.play('spark_short');
      onNoise('bio_antibiotic_error', 0.3);
      const usedTrap = port1.isSizeTrap || port2.isSizeTrap;
      if (config.difficulty === 'senior' && usedTrap) {
        onStatusChange(
          'SYNTHESIS FAILED — Wide halo did NOT meet its Susceptible cutoff! Check NOTE 3B in Wet Lab.'
        );
      } else if (config.difficulty === 'senior') {
        onStatusChange(
          'SYNTHESIS FAILED — Strain C2 resisted selection. Match both drugs to Susceptible (S) in NOTE 3B.'
        );
      } else {
        onStatusChange(
          `SYNTHESIS FAILED — Both antibiotics must have inhibition halos ≥ ${config.juniorThresholdMm} mm.`
        );
      }
      return;
    }

    setFailedAttempt(false);
    audioEngine.play('canister_synthesize');
    onStatusChange('C2 NEUTRALIZING CANISTER SYNTHESIZED — Take it to the Airlock HEPA Console!');
    onSolve();
  };

  const draggedAbx = draggingId ? config.antibiotics.find((a) => a.id === draggingId) ?? null : null;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1600 900"
      className="machine-svg-overlay"
      role="group"
      aria-label="Antibiotic Bio-Seal Analyzer interactive panel"
    >
      <defs>
        <clipPath id="bioPetriClip">
          <circle cx={PETRI.cx} cy={PETRI.cy} r={PETRI.r} />
        </clipPath>
        <pattern id="bioAgarLawn" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="4" r="1.4" fill={colSteel} fillOpacity="0.22" />
          <circle cx="9" cy="9" r="1.1" fill={colSteel} fillOpacity="0.18" />
        </pattern>
      </defs>

      {/* 1. Circular Kirby-Bauer Petri Dish Viewport */}
      <g clipPath="url(#bioPetriClip)">
        <circle cx={PETRI.cx} cy={PETRI.cy} r={PETRI.r} fill="#10181b" fillOpacity="0.86" />
        <circle cx={PETRI.cx} cy={PETRI.cy} r={PETRI.r} fill="url(#bioAgarLawn)" />

        {isLocked ? (
          <g>
            <rect x={PETRI.cx - 175} y={PETRI.cy - 44} width="350" height="88" rx="8" fill="#0b1012" fillOpacity="0.92" stroke={colAlert} strokeWidth="2.4" />
            <text x={PETRI.cx} y={PETRI.cy - 8} textAnchor="middle" fill={colAlert} fontSize="20" fontFamily="var(--font-mono)" fontWeight="700">
              STAGE 02 REQUIRED
            </text>
            <text x={PETRI.cx} y={PETRI.cy + 22} textAnchor="middle" fill={colBone} fontSize="14.5" fontFamily="var(--font-mono)">
              VERIFY DNA BIO-KEY IN GENETICS LAB
            </text>
          </g>
        ) : (
          <g>
            {/* Subtle quadrant axes */}
            <line x1={PETRI.cx - 196} y1={PETRI.cy} x2={PETRI.cx + 196} y2={PETRI.cy} stroke={colSteel} strokeOpacity="0.18" />
            <line x1={PETRI.cx} y1={PETRI.cy - 196} x2={PETRI.cx} y2={PETRI.cy + 196} stroke={colSteel} strokeOpacity="0.18" />

            {/* 4 Kirby-Bauer inhibition halos scaled cleanly to haloMm */}
            {config.antibiotics.map((abx, idx) => {
              const cx = PETRI.cx + DISC_OFFSETS[idx].dx;
              const cy = PETRI.cy + DISC_OFFSETS[idx].dy;
              // Proportional radius: 8 mm -> 22 px, 25 mm -> 66 px (never overlaps neighboring quadrant)
              const haloR = Math.max(20, Math.min(68, abx.haloMm * 2.55));
              const isSelected = selectedId === abx.id || ports.includes(abx.id);
              return (
                <g key={abx.id}>
                  {/* Clear inhibition zone */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={haloR}
                    fill="#080d0f"
                    fillOpacity="0.88"
                    stroke={isSelected ? colAmber : colBone}
                    strokeOpacity={isSelected ? 0.95 : 0.65}
                    strokeWidth={isSelected ? 2.6 : 1.6}
                    strokeDasharray="6 4"
                  />
                  {/* Diameter caliper line */}
                  <line x1={cx - haloR} y1={cy} x2={cx + haloR} y2={cy} stroke={colSteel} strokeOpacity="0.5" strokeWidth="1.2" />
                  {/* Central paper antibiotic disc */}
                  <circle cx={cx} cy={cy} r="16" fill="#232d31" stroke={colBone} strokeWidth="1.8" />
                  <AbxShape shape={abx.shape} cx={cx} cy={cy} r={7.5} stroke={colBone} />

                  {/* Crisp drug code + mm diameter tag */}
                  <rect x={cx - 50} y={cy + 20} width="100" height="24" rx="4" fill="#090f11" fillOpacity="0.92" stroke={isSelected ? colAmber : colSteel} strokeWidth="1.2" />
                  <text x={cx} y={cy + 37} textAnchor="middle" fill={colBone} fontSize="14.5" fontFamily="var(--font-mono)" fontWeight="700">
                    {abx.code} · {abx.haloMm}mm
                  </text>
                </g>
              );
            })}

            {/* Bottom Petri millimeter scale bar */}
            <rect x={PETRI.cx - 108} y={PETRI.cy + 152} width="216" height="24" rx="4" fill="#080d0f" fillOpacity="0.9" stroke={colSteel} strokeOpacity="0.45" />
            <text x={PETRI.cx} y={PETRI.cy + 169} textAnchor="middle" fill={colSteel} fontSize="13" fontFamily="var(--font-mono)" fontWeight="600">
              {config.difficulty === 'senior' ? 'COMPARE CUTOFFS (NOTE 3B)' : 'KIRBY-BAUER · SCALE mm'}
            </text>
          </g>
        )}
      </g>

      {/* 2. Top-Right 2 Circular Antibiotic Intake Ports */}
      {PORT_CENTERS.map((pt, idx) => {
        const portIdx = idx as 0 | 1;
        const seated = portIdx === 0 ? port1 : port2;
        const highlighted = Boolean(selectedId) && canOperate;

        return (
          <g
            key={idx}
            role="button"
            tabIndex={0}
            aria-label={`Antibiotic intake port ${portIdx + 1}${seated ? `, loaded with ${seated.code}` : ', empty'}`}
            style={{ cursor: canOperate ? 'pointer' : 'default' }}
            onClick={() => handlePortClick(portIdx)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handlePortClick(portIdx);
              }
            }}
          >
            <circle
              cx={pt.cx}
              cy={pt.cy}
              r={pt.r}
              fill={seated ? '#121d20' : '#090e10'}
              fillOpacity={seated ? 0.9 : 0.45}
              stroke={
                solved
                  ? colPhosphor
                  : failedAttempt && seated && !seated.effective
                    ? colAlert
                    : seated
                      ? colAmber
                      : highlighted
                        ? colBone
                        : colSteel
              }
              strokeWidth={highlighted || seated ? 3.2 : 1.8}
              strokeDasharray={seated ? undefined : '7 5'}
            />
            {seated ? (
              <g>
                <AbxShape shape={seated.shape} cx={pt.cx} cy={pt.cy - 14} r={12} stroke={solved ? colPhosphor : colAmber} />
                <text x={pt.cx} y={pt.cy + 18} textAnchor="middle" fill={colBone} fontSize="20" fontFamily="var(--font-mono)" fontWeight="700">
                  {seated.code}
                </text>
                <text x={pt.cx} y={pt.cy + 36} textAnchor="middle" fill={colSteel} fontSize="12" fontFamily="var(--font-mono)">
                  {seated.haloMm} mm
                </text>
              </g>
            ) : (
              <text x={pt.cx} y={pt.cy + 5} textAnchor="middle" fill={highlighted ? colBone : colSteel} fontSize="14.5" fontFamily="var(--font-mono)" fontWeight="700">
                {highlighted ? `PORT ${portIdx + 1}` : `PORT ${portIdx + 1}`}
              </text>
            )}
          </g>
        );
      })}

      {/* 3. Bottom-Right Cylindrical Synthesis Chamber & C2 Canister */}
      <g>
        {solved ? (
          <g>
            {/* Synthesized C2 Neutralizing Canister glowing inside transparent glass chamber */}
            <rect
              x={CHAMBER_RECT.x + 48}
              y={CHAMBER_RECT.y + 42}
              width="138"
              height="196"
              rx="18"
              fill="#17282b"
              fillOpacity="0.92"
              stroke={colPhosphor}
              strokeWidth="3.2"
            />
            <rect x={CHAMBER_RECT.x + 76} y={CHAMBER_RECT.y + 26} width="82" height="22" rx="5" fill="#2d3b3f" stroke={colPhosphor} strokeWidth="2" />
            <rect x={CHAMBER_RECT.x + 64} y={CHAMBER_RECT.y + 84} width="106" height="92" rx="6" fill={colPhosphor} fillOpacity="0.24" stroke={colPhosphor} strokeWidth="1.6" />
            <text x={CHAMBER_RECT.x + 117} y={CHAMBER_RECT.y + 124} textAnchor="middle" fill={colBone} fontSize="24" fontFamily="var(--font-mono)" fontWeight="700">
              C2
            </text>
            <text x={CHAMBER_RECT.x + 117} y={CHAMBER_RECT.y + 150} textAnchor="middle" fill={colPhosphor} fontSize="13.5" fontFamily="var(--font-mono)" fontWeight="700">
              CANISTER
            </text>
            <text x={CHAMBER_RECT.x + 117} y={CHAMBER_RECT.y + 276} textAnchor="middle" fill={colPhosphor} fontSize="15.5" fontFamily="var(--font-mono)" fontWeight="700">
              SYNTHESIZED ✓
            </text>
            <text x={CHAMBER_RECT.x + 117} y={CHAMBER_RECT.y + 298} textAnchor="middle" fill={colBone} fontSize="12.5" fontFamily="var(--font-mono)">
              TAKE TO AIRLOCK HEPA
            </text>
          </g>
        ) : (
          <g
            role="button"
            tabIndex={0}
            aria-label="Synthesize C2 Neutralizing Canister"
            style={{ cursor: canOperate ? 'pointer' : 'default' }}
            onClick={handleSynthesize}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleSynthesize();
              }
            }}
          >
            <rect
              x={CHAMBER_RECT.x + 22}
              y={CHAMBER_RECT.y + 188}
              width="190"
              height="74"
              rx="8"
              fill={port1 && port2 && canOperate ? colAmber : '#131b1f'}
              fillOpacity={port1 && port2 && canOperate ? 0.28 : 0.86}
              stroke={failedAttempt ? colAlert : port1 && port2 && canOperate ? colAmber : colSteel}
              strokeWidth="2.6"
            />
            <text
              x={CHAMBER_RECT.x + 117}
              y={CHAMBER_RECT.y + 222}
              textAnchor="middle"
              fill={failedAttempt ? colAlert : port1 && port2 && canOperate ? colBone : colSteel}
              fontSize="19"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              SYNTHESIZE
            </text>
            <text
              x={CHAMBER_RECT.x + 117}
              y={CHAMBER_RECT.y + 246}
              textAnchor="middle"
              fill={colSteel}
              fontSize="13"
              fontFamily="var(--font-mono)"
            >
              C2 CANISTER
            </text>
          </g>
        )}
      </g>

      {/* 4. Bottom-Left 4-Vial Tray (Empty until Micro Lab Incubator is collected!) */}
      {!storageCollected ? (
        <g>
          <rect x="242" y="756" width="738" height="62" rx="6" fill="#0c1113" fillOpacity="0.88" stroke={colAmber} strokeWidth="2" strokeDasharray="8 6" />
          <text x="611" y="794" textAnchor="middle" fill={colAmber} fontSize="19" fontFamily="var(--font-mono)" fontWeight="700">
            TRAY EMPTY — COLLECT 4 ANTIBIOTIC VIALS FROM INCUBATOR
          </text>
        </g>
      ) : (
        config.antibiotics.map((abx, idx) => {
          const cx = TRAY_WELLS_X[idx];
          const cy = 768;
          const isSeated = ports[0] === abx.id || ports[1] === abx.id;
          const isSelected = selectedId === abx.id;
          const isDragging = draggingId === abx.id;

          if (isSeated || isDragging) {
            return (
              <g key={abx.id} opacity="0.4">
                <ellipse cx={cx} cy={796} rx="52" ry="12" fill="none" stroke={colSteel} strokeDasharray="4 4" strokeWidth="1.6" />
                <text x={cx} y={778} textAnchor="middle" fill={colSteel} fontSize="13.5" fontFamily="var(--font-mono)">
                  {isSeated ? 'LOADED' : '...'}
                </text>
              </g>
            );
          }

          return (
            <g
              key={abx.id}
              role="button"
              tabIndex={0}
              aria-label={`Antibiotic vial ${abx.code} ${abx.name}, halo ${abx.haloMm} millimeters`}
              aria-pressed={isSelected}
              style={{ cursor: canOperate ? 'grab' : 'not-allowed', touchAction: 'none' }}
              opacity={isLocked ? 0.45 : 1}
              onPointerDown={(e) => handleVialPointerDown(e, abx)}
              onPointerMove={handleVialPointerMove}
              onPointerUp={(e) => handleVialPointerUp(e, abx)}
              onKeyDown={(e) => {
                if (canOperate && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  setSelectedId(isSelected ? null : abx.id);
                }
              }}
            >
              <rect
                x={cx - 52}
                y={cy - 54}
                width="104"
                height="98"
                rx="12"
                fill="#151f23"
                fillOpacity="0.94"
                stroke={isSelected ? colBone : colAmber}
                strokeWidth={isSelected ? 3.5 : 2}
              />
              <rect x={cx - 32} y={cy - 66} width="64" height="14" rx="3" fill="#3a454a" stroke={colSteel} strokeWidth="1.4" />
              <AbxShape shape={abx.shape} cx={cx} cy={cy - 28} r={11} stroke={isSelected ? colBone : colAmber} />
              <text x={cx} y={cy + 8} textAnchor="middle" fill={colBone} fontSize="22" fontFamily="var(--font-mono)" fontWeight="700">
                {abx.code}
              </text>
              <text x={cx} y={cy + 30} textAnchor="middle" fill={colSteel} fontSize="13.5" fontFamily="var(--font-mono)">
                {abx.haloMm} mm
              </text>
            </g>
          );
        })
      )}

      {/* Dragging ghost vial */}
      {draggedAbx && dragPos && (
        <g pointerEvents="none" opacity="0.92">
          <rect
            x={dragPos.x - 52}
            y={dragPos.y - 48}
            width="104"
            height="94"
            rx="12"
            fill="#151f23"
            stroke={colBone}
            strokeWidth="3.2"
          />
          <AbxShape shape={draggedAbx.shape} cx={dragPos.x} cy={dragPos.y - 22} r={11} stroke={colBone} />
          <text x={dragPos.x} y={dragPos.y + 18} textAnchor="middle" fill={colBone} fontSize="22" fontFamily="var(--font-mono)" fontWeight="700">
            {draggedAbx.code}
          </text>
        </g>
      )}
    </svg>
  );
}
