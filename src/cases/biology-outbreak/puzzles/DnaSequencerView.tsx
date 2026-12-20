import { useRef, useState } from 'preact/hooks';
import type { DnaCartridgeSpec, DnaPuzzleConfig } from '../rngGenerator';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../../../engine/renderer/duboisColor';
import { audioEngine } from '../../../engine/audio/OfflineAudioEngine';

interface DnaSequencerViewProps {
  config: DnaPuzzleConfig;
  osmosisSolved: boolean;
  storageCollected: boolean;
  solved: boolean;
  slots: Array<string | null>;
  anaglyphEnabled: boolean;
  onSetSlot: (slotIndex: number, cartridgeId: string | null) => void;
  onClearSlots: () => void;
  onSolve: () => void;
  onNoise: (kind: 'bio_sequence_error', intensity?: number) => void;
  onStatusChange: (msg: string) => void;
}

// Visually calibrated on bio_07_closeup_dna_rgb.webp (1600 x 900)
const DISPLAY_RECT = { x: 148, y: 112, w: 1304, h: 254 };
const SLOT_CENTERS_X = [238, 462, 686, 911, 1137, 1361] as const;
const SLOT_Y = 482;
const SLOT_W = 152;
const SLOT_H = 66;
const VERIFY_RECT = { x: 1284, y: 626, w: 220, h: 208 };

export function DnaSequencerView({
  config,
  osmosisSolved,
  storageCollected,
  solved,
  slots,
  anaglyphEnabled,
  onSetSlot,
  onClearSlots,
  onSolve,
  onNoise,
  onStatusChange,
}: DnaSequencerViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [errorMask, setErrorMask] = useState<boolean[]>([false, false, false, false, false, false]);
  const dragStartRef = useRef<{ x: number; y: number; id: string; moved: boolean } | null>(null);

  const colBone = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);
  const colAmber = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const colPhosphor = toDuboisOverlayColor(DIEGETIC_PALETTE.phosphorSoft, anaglyphEnabled);
  const colSteel = toDuboisOverlayColor(DIEGETIC_PALETTE.steelLight, anaglyphEnabled);
  const colAlert = toDuboisOverlayColor(DIEGETIC_PALETTE.alertMuted, anaglyphEnabled);

  const isLocked = !osmosisSolved;
  const canOperate = osmosisSolved && storageCollected && !solved;

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 800, y: 450 };
    const r = svg.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * 1600,
      y: ((clientY - r.top) / Math.max(1, r.height)) * 900,
    };
  };

  const findSlotAt = (x: number, y: number): number | null => {
    if (y < SLOT_Y - 40 || y > SLOT_Y + SLOT_H + 40) return null;
    for (let i = 0; i < 6; i++) {
      if (Math.abs(x - SLOT_CENTERS_X[i]) <= SLOT_W * 0.65) return i;
    }
    return null;
  };

  const seatCartridge = (slotIdx: number, cartId: string) => {
    if (!canOperate) return;
    setErrorMask([false, false, false, false, false, false]);
    audioEngine.play('bio_cartridge', (slotIdx - 2.5) * 0.14);
    onSetSlot(slotIdx, cartId);
    setSelectedId(null);
    const c = config.cartridges.find((x) => x.id === cartId);
    if (c) {
      onStatusChange(`Inserted base [${c.base}] into Sequencer Slot #${slotIdx + 1}.`);
    }
  };

  const handleCartPointerDown = (e: PointerEvent, cart: DnaCartridgeSpec) => {
    if (!canOperate) {
      if (isLocked) {
        audioEngine.play('click_metal');
        onStatusChange('STAGE 01 LOCKED — Stabilize Cell Osmosis in Wet Lab before sequencing DNA.');
      }
      return;
    }
    e.stopPropagation();
    const p = clientToSvg(e.clientX, e.clientY);
    dragStartRef.current = { x: p.x, y: p.y, id: cart.id, moved: false };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handleCartPointerMove = (e: PointerEvent) => {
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

  const handleCartPointerUp = (e: PointerEvent, cart: DnaCartridgeSpec) => {
    const ds = dragStartRef.current;
    dragStartRef.current = null;
    if ((e.currentTarget as Element).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    }

    if (ds?.moved) {
      const p = clientToSvg(e.clientX, e.clientY);
      const hitSlot = findSlotAt(p.x, p.y);
      setDraggingId(null);
      setDragPos(null);
      if (hitSlot !== null) seatCartridge(hitSlot, cart.id);
      return;
    }

    setDraggingId(null);
    setDragPos(null);
    audioEngine.play('bio_cartridge');
    if (selectedId === cart.id) {
      setSelectedId(null);
    } else {
      setSelectedId(cart.id);
      onStatusChange(`Selected base [${cart.base}]. Tap Sequencer Slot #1–#6 to insert.`);
    }
  };

  const handleSlotClick = (slotIdx: number) => {
    if (solved) return;
    if (isLocked) {
      audioEngine.play('click_metal');
      onStatusChange('STAGE 01 LOCKED — Complete Osmosis Cell Stabilizer in Wet Lab first.');
      return;
    }
    if (!storageCollected) {
      audioEngine.play('click_metal');
      onStatusChange('TRAY EMPTY — Collect nucleotide cartridges from the Genetics Cryo Drawer first.');
      return;
    }
    if (selectedId) {
      seatCartridge(slotIdx, selectedId);
      return;
    }
    if (slots[slotIdx]) {
      audioEngine.play('bio_cartridge');
      setErrorMask([false, false, false, false, false, false]);
      onSetSlot(slotIdx, null);
      onStatusChange(`Removed cartridge from Slot #${slotIdx + 1}.`);
    }
  };

  const handleVerify = () => {
    if (solved) return;
    if (isLocked) {
      audioEngine.play('bolt_clang');
      onStatusChange('STAGE 01 LOCKED — Complete Osmosis Cell Stabilizer in Wet Lab first.');
      return;
    }
    if (!storageCollected) {
      audioEngine.play('click_metal');
      onStatusChange('TRAY EMPTY — Retrieve base cartridges from the Cryogenic Drawer first.');
      return;
    }
    const loadedBases = slots.map((id) =>
      id ? config.cartridges.find((c) => c.id === id)?.base ?? null : null
    );
    if (loadedBases.some((b) => b === null)) {
      audioEngine.play('click_metal');
      onStatusChange('Fill all 6 sequencer slots before pressing VERIFY.');
      return;
    }

    const errs = loadedBases.map((b, i) => b !== config.targetSequence[i]);
    const wrongCount = errs.filter(Boolean).length;
    if (wrongCount > 0) {
      setErrorMask(errs);
      audioEngine.play('spark_short');
      onNoise('bio_sequence_error', 0.28);
      if (config.mode === 'mrna_transcription' && loadedBases.includes('T')) {
        onStatusChange('SEQUENCE REJECTED — mRNA replaces Thymine (T) with Uracil (U)! Check NOTE 2A.');
      } else if (config.mode === 'mrna_transcription') {
        onStatusChange(
          `${wrongCount} base mismatch(es) — Check point mutation & 4-codon table in NOTE 2B (Micro Lab).`
        );
      } else {
        onStatusChange(
          `${wrongCount} base mismatch(es) — Pair A↔T, C↔G & check smudged slot in NOTE 2B (Micro Lab).`
        );
      }
      return;
    }

    setErrorMask([false, false, false, false, false, false]);
    audioEngine.play('latch_unlock');
    onStatusChange('DNA BIO-KEY VERIFIED — Stage 02 complete! Microbiology Analyzer unlocked.');
    onSolve();
  };

  const draggedCart = draggingId ? config.cartridges.find((c) => c.id === draggingId) ?? null : null;
  const loadedCount = slots.filter(Boolean).length;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1600 900"
      className="machine-svg-overlay"
      role="group"
      aria-label="DNA Bio-Key Sequencer interactive panel"
    >
      {/* 1. Top Dark Glass Display Screen */}
      <g>
        <rect
          x={DISPLAY_RECT.x}
          y={DISPLAY_RECT.y}
          width={DISPLAY_RECT.w}
          height={DISPLAY_RECT.h}
          rx="6"
          fill="#091012"
          fillOpacity="0.84"
          stroke={solved ? colPhosphor : isLocked ? colAlert : colSteel}
          strokeOpacity="0.55"
          strokeWidth="2"
        />

        {isLocked ? (
          <g>
            <text x="800" y="218" textAnchor="middle" fill={colAlert} fontSize="28" fontFamily="var(--font-mono)" fontWeight="700">
              INTERLOCK ACTIVE · STAGE 01 REQUIRED
            </text>
            <text x="800" y="262" textAnchor="middle" fill={colBone} fontSize="20" fontFamily="var(--font-mono)">
              STABILIZE CELL OSMOSIS (0.9% NaCl) IN WET LAB FIRST
            </text>
          </g>
        ) : (
          <g>
            {/* Header strip */}
            <text x="176" y="148" fill={colSteel} fontSize="16" fontFamily="var(--font-mono)" fontWeight="700">
              {config.mode === 'mrna_transcription'
                ? `DNA TEMPLATE → mRNA TRANSCRIPTION · TARGET PEPTIDE: ${config.targetPeptide?.[0]} – ${config.targetPeptide?.[1]}`
                : 'DNA TEMPLATE STRAND (PAIR COMPLEMENTARY A↔T · C↔G)'}
            </text>
            <text x="1424" y="148" textAnchor="end" fill={solved ? colPhosphor : colAmber} fontSize="16" fontFamily="var(--font-mono)" fontWeight="700">
              {solved ? 'BIO-KEY AUTHENTICATED ✓' : `${loadedCount}/6 LOADED`}
            </text>

            {/* Senior Codon 1 & Codon 2 brackets */}
            {config.mode === 'mrna_transcription' &&
              ([0, 1] as const).map((codonIdx) => {
                const x1 = SLOT_CENTERS_X[codonIdx * 3] - 68;
                const x2 = SLOT_CENTERS_X[codonIdx * 3 + 2] + 68;
                const isMut = config.mutatedCodonIndex === codonIdx;
                return (
                  <g key={codonIdx}>
                    <rect
                      x={x1}
                      y="162"
                      width={x2 - x1}
                      height="188"
                      rx="6"
                      fill={isMut ? colAlert : colSteel}
                      fillOpacity={isMut ? 0.08 : 0.05}
                      stroke={isMut ? colAlert : colSteel}
                      strokeOpacity="0.45"
                      strokeDasharray={isMut ? '8 5' : undefined}
                      strokeWidth="1.6"
                    />
                    <text
                      x={(x1 + x2) / 2}
                      y="184"
                      textAnchor="middle"
                      fill={isMut ? colAlert : colBone}
                      fontSize="14.5"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      CODON {codonIdx + 1}: {config.targetPeptide?.[codonIdx]}
                      {isMut ? ' [POINT MUTATION — FIX VIA NOTE 2B]' : ' [INTACT]'}
                    </text>
                  </g>
                );
              })}

            {/* 6 aligned base columns matching the 6 physical cartridge bays below */}
            {SLOT_CENTERS_X.map((cx, idx) => {
              const tpl = config.screenTemplate[idx];
              const isSmudge = tpl === '?';
              const isMutSite = config.mutationSiteIndex === idx;
              const seatedCart = slots[idx]
                ? config.cartridges.find((c) => c.id === slots[idx]) ?? null
                : null;
              const hasErr = errorMask[idx];

              return (
                <g key={idx}>
                  <text x={cx} y="210" textAnchor="middle" fill={colSteel} fontSize="13.5" fontFamily="var(--font-mono)">
                    #{idx + 1}
                  </text>
                  <rect
                    x={cx - 40}
                    y="218"
                    width="80"
                    height="56"
                    rx="6"
                    fill="#121b1e"
                    stroke={isSmudge || isMutSite ? colAlert : colSteel}
                    strokeWidth={isSmudge || isMutSite ? 2.6 : 1.6}
                    strokeDasharray={isSmudge ? '6 4' : undefined}
                  />
                  <text
                    x={cx}
                    y="257"
                    textAnchor="middle"
                    fill={isSmudge || isMutSite ? colAlert : colBone}
                    fontSize="32"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                  >
                    {tpl}
                  </text>
                  <text x={cx} y="294" textAnchor="middle" fill={colSteel} fontSize="16" fontFamily="var(--font-mono)">
                    ↓
                  </text>
                  <rect
                    x={cx - 34}
                    y="302"
                    width="68"
                    height="40"
                    rx="4"
                    fill={solved ? colPhosphor : hasErr ? colAlert : '#0d1518'}
                    fillOpacity={solved || hasErr ? 0.22 : 0.9}
                    stroke={solved ? colPhosphor : hasErr ? colAlert : seatedCart ? colAmber : colSteel}
                    strokeWidth="2"
                  />
                  <text
                    x={cx}
                    y="330"
                    textAnchor="middle"
                    fill={solved ? colPhosphor : hasErr ? colAlert : seatedCart ? colBone : colSteel}
                    fontSize="24"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                  >
                    {seatedCart ? seatedCart.base : '_'}
                  </text>
                </g>
              );
            })}
          </g>
        )}
      </g>

      {/* 2. 6 Physical Sequencer Cartridge Slots */}
      {SLOT_CENTERS_X.map((cx, idx) => {
        const seatedCart = slots[idx]
          ? config.cartridges.find((c) => c.id === slots[idx]) ?? null
          : null;
        const highlighted = Boolean(selectedId) && canOperate;
        const hasErr = errorMask[idx];

        return (
          <g
            key={idx}
            role="button"
            tabIndex={0}
            aria-label={`Sequencer slot ${idx + 1}${seatedCart ? `, loaded with ${seatedCart.base}` : ', empty'}`}
            style={{ cursor: canOperate ? 'pointer' : 'default' }}
            onClick={() => handleSlotClick(idx)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleSlotClick(idx);
              }
            }}
          >
            <rect
              x={cx - SLOT_W / 2}
              y={SLOT_Y}
              width={SLOT_W}
              height={SLOT_H}
              rx="6"
              fill={seatedCart ? '#172226' : '#090e10'}
              fillOpacity={seatedCart ? 0.94 : 0.55}
              stroke={
                solved
                  ? colPhosphor
                  : hasErr
                    ? colAlert
                    : seatedCart
                      ? colAmber
                      : highlighted
                        ? colBone
                        : colSteel
              }
              strokeWidth={highlighted || seatedCart ? 3 : 1.6}
            />
            {seatedCart ? (
              <g>
                <text
                  x={cx}
                  y={SLOT_Y + 42}
                  textAnchor="middle"
                  fill={solved ? colPhosphor : colBone}
                  fontSize="30"
                  fontFamily="var(--font-mono)"
                  fontWeight="700"
                >
                  {seatedCart.base}
                </text>
                {/* Geometric notch markers (0 color dependency) */}
                {Array.from({ length: seatedCart.notches }, (_, n) => (
                  <rect
                    key={n}
                    x={cx - 56}
                    y={SLOT_Y + 12 + n * 12}
                    width="12"
                    height="6"
                    rx="1"
                    fill={colAmber}
                  />
                ))}
              </g>
            ) : (
              <text
                x={cx}
                y={SLOT_Y + 39}
                textAnchor="middle"
                fill={highlighted ? colBone : colSteel}
                fontSize="15"
                fontFamily="var(--font-mono)"
                fontWeight="600"
              >
                {highlighted ? `PUT #${idx + 1}` : `SLOT #${idx + 1}`}
              </text>
            )}
          </g>
        );
      })}

      {/* 3. Bottom-Left Recessed Cartridge Tray (Empty until Cryo Drawer collected!) */}
      {!storageCollected ? (
        <g>
          <rect x="132" y="684" width="1048" height="84" rx="6" fill="#0c1113" fillOpacity="0.86" stroke={colAmber} strokeWidth="2" strokeDasharray="8 6" />
          <text x="656" y="734" textAnchor="middle" fill={colAmber} fontSize="22" fontFamily="var(--font-mono)" fontWeight="700">
            TRAY EMPTY — RETRIEVE BASE CARTRIDGES FROM CRYOGENIC DRAWER
          </text>
        </g>
      ) : (
        <g>
          {/* Optional CLEAR ALL button tucked neatly top-right of tray */}
          {!solved && loadedCount > 0 && osmosisSolved && (
            <g
              role="button"
              tabIndex={0}
              aria-label="Clear all sequencer slots"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                audioEngine.play('click_metal');
                setErrorMask([false, false, false, false, false, false]);
                onClearSlots();
                onStatusChange('Cleared all sequencer slots.');
              }}
            >
              <rect x="1088" y="636" width="106" height="30" rx="4" fill="#131c20" stroke={colSteel} strokeWidth="1.4" />
              <text x="1141" y="656" textAnchor="middle" fill={colBone} fontSize="13.5" fontFamily="var(--font-mono)" fontWeight="700">
                CLEAR ALL
              </text>
            </g>
          )}

          {config.cartridges.map((cart, idx) => {
            const x = 132 + idx * 132;
            const y = 678;
            const isPlaced = slots.includes(cart.id);
            const isSelected = selectedId === cart.id;
            const isDragging = draggingId === cart.id;

            if (isPlaced || isDragging) {
              return (
                <rect
                  key={cart.id}
                  x={x}
                  y={y}
                  width="116"
                  height="116"
                  rx="8"
                  fill="none"
                  stroke={colSteel}
                  strokeOpacity="0.35"
                  strokeDasharray="5 5"
                  strokeWidth="1.6"
                />
              );
            }

            return (
              <g
                key={cart.id}
                role="button"
                tabIndex={0}
                aria-label={`Nucleotide base cartridge ${cart.base}`}
                aria-pressed={isSelected}
                style={{ cursor: canOperate ? 'grab' : 'not-allowed', touchAction: 'none' }}
                opacity={isLocked ? 0.45 : 1}
                onPointerDown={(e) => handleCartPointerDown(e, cart)}
                onPointerMove={handleCartPointerMove}
                onPointerUp={(e) => handleCartPointerUp(e, cart)}
                onKeyDown={(e) => {
                  if (canOperate && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setSelectedId(isSelected ? null : cart.id);
                  }
                }}
              >
                <rect
                  x={x}
                  y={y}
                  width="116"
                  height="116"
                  rx="8"
                  fill="#172226"
                  fillOpacity="0.94"
                  stroke={isSelected ? colBone : colAmber}
                  strokeWidth={isSelected ? 3.5 : 2}
                />
                {/* Top metallic grip rib */}
                <rect x={x + 18} y={y + 8} width="80" height="8" rx="3" fill={colSteel} fillOpacity="0.55" />
                <text
                  x={x + 58}
                  y={y + 72}
                  textAnchor="middle"
                  fill={colBone}
                  fontSize="44"
                  fontFamily="var(--font-mono)"
                  fontWeight="700"
                >
                  {cart.base}
                </text>
                {/* Bottom geometric notch dots */}
                {Array.from({ length: cart.notches }, (_, n) => (
                  <rect
                    key={n}
                    x={x + 58 - ((cart.notches - 1) * 16) / 2 + n * 16 - 4}
                    y={y + 92}
                    width="8"
                    height="8"
                    rx="1"
                    fill={colAmber}
                  />
                ))}
              </g>
            );
          })}
        </g>
      )}

      {/* 4. Bottom-Right Square VERIFY Pad */}
      <g
        role="button"
        tabIndex={0}
        aria-label="Verify DNA Bio-Key sequence"
        style={{ cursor: solved ? 'default' : 'pointer' }}
        onClick={handleVerify}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleVerify();
          }
        }}
      >
        <rect
          x={VERIFY_RECT.x}
          y={VERIFY_RECT.y}
          width={VERIFY_RECT.w}
          height={VERIFY_RECT.h}
          rx="10"
          fill={solved ? colPhosphor : loadedCount === 6 && canOperate ? colAmber : '#151e22'}
          fillOpacity={solved ? 0.24 : loadedCount === 6 && canOperate ? 0.24 : 0.86}
          stroke={solved ? colPhosphor : isLocked ? colAlert : loadedCount === 6 ? colAmber : colSteel}
          strokeWidth="3"
        />
        <text
          x={VERIFY_RECT.x + VERIFY_RECT.w / 2}
          y={VERIFY_RECT.y + 96}
          textAnchor="middle"
          fill={solved ? colPhosphor : isLocked ? colAlert : colBone}
          fontSize="24"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {solved ? 'VERIFIED ✓' : isLocked ? 'LOCKED' : 'VERIFY'}
        </text>
        <text
          x={VERIFY_RECT.x + VERIFY_RECT.w / 2}
          y={VERIFY_RECT.y + 132}
          textAnchor="middle"
          fill={colSteel}
          fontSize="14"
          fontFamily="var(--font-mono)"
        >
          {solved ? 'STAGE 03 OPEN' : isLocked ? 'NEED STAGE 01' : `${loadedCount}/6 SLOTS`}
        </text>
      </g>

      {/* Dragging ghost cartridge */}
      {draggedCart && dragPos && (
        <g pointerEvents="none" opacity="0.92">
          <rect
            x={dragPos.x - 54}
            y={dragPos.y - 54}
            width="108"
            height="108"
            rx="8"
            fill="#172226"
            stroke={colBone}
            strokeWidth="3.2"
          />
          <text x={dragPos.x} y={dragPos.y + 15} textAnchor="middle" fill={colBone} fontSize="42" fontFamily="var(--font-mono)" fontWeight="700">
            {draggedCart.base}
          </text>
        </g>
      )}
    </svg>
  );
}
