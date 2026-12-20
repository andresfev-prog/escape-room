import type { BiologyClueDiagramKind } from '../types';
import { formatConcPct, type BiologyRunConfig, type VialShapeKind } from './rngGenerator';

interface BioClueDiagramProps {
  kind: BiologyClueDiagramKind;
  biologyRun: BiologyRunConfig;
  lightInk: boolean;
}

function ShapeEmblem({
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
      return <circle cx={cx} cy={cy} r={r} fill="none" stroke={stroke} strokeWidth="1.5" />;
    case 'triangle':
      return (
        <polygon
          points={`${cx},${cy - r} ${cx + r},${cy + r * 0.85} ${cx - r},${cy + r * 0.85}`}
          fill="none"
          stroke={stroke}
          strokeWidth="1.5"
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
          strokeWidth="1.5"
        />
      );
    case 'diamond':
      return (
        <polygon
          points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
          fill="none"
          stroke={stroke}
          strokeWidth="1.5"
        />
      );
    case 'hexagon':
      return (
        <polygon
          points={`${cx - r * 0.5},${cy - r * 0.86} ${cx + r * 0.5},${cy - r * 0.86} ${cx + r},${cy} ${cx + r * 0.5},${cy + r * 0.86} ${cx - r * 0.5},${cy + r * 0.86} ${cx - r},${cy}`}
          fill="none"
          stroke={stroke}
          strokeWidth="1.5"
        />
      );
  }
}

/**
 * Hand-inked Biology laboratory drafting diagrams (100% Red/Cyan anaglyph safe —
 * relies strictly on line geometry, hatching, shapes, and typography, zero color dependency).
 */
export function BioClueDiagram({ kind, biologyRun, lightInk }: BioClueDiagramProps) {
  const ink = lightInk ? '#EFECE4' : '#0E1114';
  const muted = lightInk ? '#B0BAC3' : '#32383E';
  const accent = lightInk ? '#DFCFA4' : '#2C241B';
  const isSenior = biologyRun.difficulty === 'senior';

  const hatchId = lightInk ? 'bioHatchLight' : 'bioHatchDark';
  const sharedDefs = (
    <defs>
      <pattern id={hatchId} width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="0" y2="6" stroke={ink} strokeOpacity="0.28" strokeWidth="1" />
      </pattern>
    </defs>
  );

  switch (kind) {
    /* NOTE 0A: Breach Sequence Flowchart (PPE -> 1 Osmosis -> 2 DNA -> 3 Antibiotic -> HEPA Purge) */
    case 'bio_breach_protocol':
      return (
        <svg viewBox="0 0 360 108" className="clue-diagram-svg" role="img" aria-label="Bio-containment C2 emergency sequence diagram">
          {sharedDefs}
          {[
            { x: 10, w: 66, top: 'PPE', sub: 'AIRLOCK' },
            { x: 92, w: 72, top: '1. OSMOSIS', sub: 'WET LAB' },
            { x: 180, w: 72, top: '2. DNA KEY', sub: 'GENETICS' },
            { x: 268, w: 82, top: '3. CANISTER', sub: 'MICRO→HEPA' },
          ].map((box, idx) => (
            <g key={box.top}>
              <rect
                x={box.x}
                y="18"
                width={box.w}
                height="56"
                rx="3"
                fill={idx === 0 ? `url(#${hatchId})` : 'none'}
                stroke={ink}
                strokeWidth="1.6"
              />
              <text
                x={box.x + box.w / 2}
                y="42"
                textAnchor="middle"
                fill={ink}
                fontSize="8.8"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                {box.top}
              </text>
              <text
                x={box.x + box.w / 2}
                y="58"
                textAnchor="middle"
                fill={muted}
                fontSize="7.6"
                fontFamily="var(--font-mono)"
              >
                {box.sub}
              </text>
              {idx < 3 && (
                <path
                  d={`M ${box.x + box.w + 2} 46 H ${box.x + box.w + 13} l -3.5 -3.2 M ${box.x + box.w + 13} 46 l -3.5 3.2`}
                  fill="none"
                  stroke={ink}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              )}
            </g>
          ))}
          <text
            x="180"
            y="95"
            textAnchor="middle"
            fill={ink}
            fontSize="8.6"
            fontFamily="var(--font-mono)"
            fontWeight="700"
          >
            NOTES CROSS-FILED ACROSS LABS · COLLECT KITS IN EACH ROOM
          </text>
        </svg>
      );

    /* NOTE 1A: Hypotonic / Isotonic / Hypertonic RBC Morphology */
    case 'bio_osmosis_cells':
      return (
        <svg viewBox="0 0 360 118" className="clue-diagram-svg" role="img" aria-label="Hypotonic, isotonic, and hypertonic red blood cell states">
          {sharedDefs}
          {/* Hypotonic */}
          <text x="60" y="15" textAnchor="middle" fill={muted} fontSize="9.2" fontFamily="var(--font-mono)" fontWeight="700">
            {'< 0.9% NaCl'}
          </text>
          <circle cx="60" cy="54" r="24" fill="none" stroke={ink} strokeWidth="1.6" strokeDasharray="5 3" />
          <path d="M36 42 L44 47 M84 42 L76 47 M36 66 L44 61 M84 66 L76 61" stroke={ink} strokeWidth="1.5" />
          <text x="60" y="94" textAnchor="middle" fill={muted} fontSize="8.2" fontFamily="var(--font-mono)" fontWeight="700">
            HYPOTONIC (LYSIS)
          </text>

          {/* Isotonic */}
          <rect x="122" y="4" width="116" height="106" rx="4" fill={accent} fillOpacity="0.12" stroke={ink} strokeWidth="1.4" />
          <text x="180" y="17" textAnchor="middle" fill={ink} fontSize="9.8" fontFamily="var(--font-mono)" fontWeight="700">
            0.9% TARGET
          </text>
          <circle cx="180" cy="54" r="20" fill={`url(#${hatchId})`} stroke={ink} strokeWidth="2.1" />
          <ellipse cx="180" cy="54" rx="9" ry="7" fill="none" stroke={ink} strokeWidth="1.4" />
          <text x="180" y="94" textAnchor="middle" fill={ink} fontSize="8.8" fontFamily="var(--font-mono)" fontWeight="700">
            ISOTONIC (OK)
          </text>

          {/* Hypertonic */}
          <text x="300" y="15" textAnchor="middle" fill={muted} fontSize="9.2" fontFamily="var(--font-mono)" fontWeight="700">
            {'> 0.9% NaCl'}
          </text>
          <polygon
            points="300,36 307,44 318,42 312,53 320,61 308,63 304,73 296,65 284,68 289,57 281,48 292,46"
            fill="none"
            stroke={ink}
            strokeWidth="1.7"
          />
          <text x="300" y="94" textAnchor="middle" fill={muted} fontSize="8.2" fontFamily="var(--font-mono)" fontWeight="700">
            HYPERTONIC (SHRINK)
          </text>
        </svg>
      );

    /* NOTE 1B: Senior BUF-I..V Inventory Table (with contaminated stamp) or Junior 1:1 mixing math */
    case 'bio_buffer_log':
      if (!isSenior) {
        return (
          <svg viewBox="0 0 360 96" className="clue-diagram-svg" role="img" aria-label="1 to 1 isotonic mixing equation">
            {sharedDefs}
            <rect x="16" y="12" width="144" height="68" rx="4" fill="none" stroke={ink} strokeWidth="1.6" />
            <text x="88" y="34" textAnchor="middle" fill={ink} fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="700">
              WELL A (15 mL) + WELL B (15 mL)
            </text>
            <text x="88" y="54" textAnchor="middle" fill={ink} fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">
              (A + B) ÷ 2 = 0.9%
            </text>
            <text x="88" y="70" textAnchor="middle" fill={muted} fontSize="8.4" fontFamily="var(--font-mono)">
              SO A + B = 1.8%
            </text>

            <rect x="176" y="12" width="168" height="68" rx="4" fill={`url(#${hatchId})`} stroke={ink} strokeWidth="1.6" />
            <text x="260" y="36" textAnchor="middle" fill={ink} fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="700">
              EXAMPLE: 0.4% + 1.4%
            </text>
            <text x="260" y="54" textAnchor="middle" fill={ink} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700">
              1.8% ÷ 2 = 0.9% OK
            </text>
            <text x="260" y="70" textAnchor="middle" fill={muted} fontSize="8.2" fontFamily="var(--font-mono)">
              NO SINGLE VIAL IS 0.9%
            </text>
          </svg>
        );
      }

      return (
        <svg viewBox="0 0 360 124" className="clue-diagram-svg" role="img" aria-label="Buffer inventory table BUF-I through BUF-V">
          {sharedDefs}
          <rect x="10" y="6" width="340" height="112" rx="3" fill="none" stroke={ink} strokeWidth="1.5" />
          <line x1="10" y1="26" x2="350" y2="26" stroke={ink} strokeWidth="1.3" />
          <text x="38" y="20" fill={ink} fontSize="8.8" fontFamily="var(--font-mono)" fontWeight="700">CODE</text>
          <text x="128" y="20" fill={ink} fontSize="8.8" fontFamily="var(--font-mono)" fontWeight="700">NaCl %</text>
          <text x="228" y="20" fill={ink} fontSize="8.8" fontFamily="var(--font-mono)" fontWeight="700">STERILITY</text>

          {biologyRun.osmosis.vials.map((v, i) => {
            const y = 43 + i * 17.5;
            return (
              <g key={v.id}>
                {i > 0 && <line x1="14" y1={y - 12} x2="346" y2={y - 12} stroke={muted} strokeOpacity="0.45" strokeWidth="0.8" />}
                <ShapeEmblem shape={v.shape} cx={24} cy={y - 3} r={4.5} stroke={ink} />
                <text x="38" y={y} fill={ink} fontSize="9.2" fontFamily="var(--font-mono)" fontWeight="700">
                  {v.code}
                </text>
                <text x="128" y={y} fill={ink} fontSize="9.4" fontFamily="var(--font-mono)" fontWeight="700">
                  {formatConcPct(v.concTenths)}
                </text>
                <text
                  x="228"
                  y={y}
                  fill={v.contaminated ? ink : muted}
                  fontSize="8.8"
                  fontFamily="var(--font-mono)"
                  fontWeight={v.contaminated ? '700' : '500'}
                >
                  {v.contaminated ? '✖ CONTAMINATED' : '✓ STERILE'}
                </text>
              </g>
            );
          })}
        </svg>
      );

    /* NOTE 2A: DNA Base Pairing (Junior) vs DNA -> mRNA Transcription (Senior) */
    case 'bio_dna_rules':
      return (
        <svg viewBox="0 0 360 110" className="clue-diagram-svg" role="img" aria-label={isSenior ? 'DNA to mRNA transcription pairing rules' : 'DNA complementary base pairing rules'}>
          {sharedDefs}
          {(isSenior
            ? [
                { from: 'A', to: 'U', note: 'RNA URACIL' },
                { from: 'T', to: 'A', note: 'ADENINE' },
                { from: 'C', to: 'G', note: 'GUANINE' },
                { from: 'G', to: 'C', note: 'CYTOSINE' },
              ]
            : [
                { from: 'A', to: 'T', note: '2 H-BONDS' },
                { from: 'T', to: 'A', note: '2 H-BONDS' },
                { from: 'C', to: 'G', note: '3 H-BONDS' },
                { from: 'G', to: 'C', note: '3 H-BONDS' },
              ]
          ).map((pair, i) => {
            const x = 14 + i * 86;
            return (
              <g key={pair.from}>
                <rect x={x} y="10" width="76" height="86" rx="4" fill={i === 0 && isSenior ? `url(#${hatchId})` : 'none'} stroke={ink} strokeWidth="1.5" />
                <text x={x + 38} y="34" textAnchor="middle" fill={muted} fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">
                  {pair.from}
                </text>
                <path d={`M ${x + 38} 40 V 56 M ${x + 34} 52 L ${x + 38} 56 L ${x + 42} 52`} fill="none" stroke={ink} strokeWidth="1.6" />
                <text x={x + 38} y="74" textAnchor="middle" fill={ink} fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">
                  {pair.to}
                </text>
                <text x={x + 38} y="89" textAnchor="middle" fill={muted} fontSize="7.4" fontFamily="var(--font-mono)">
                  {pair.note}
                </text>
              </g>
            );
          })}
        </svg>
      );

    /* NOTE 2B: Junior Recovered Smudged Base OR Senior Mini 4-Codon Table */
    case 'bio_codon_sheet':
      if (!isSenior) {
        const idx = biologyRun.dna.smudgedIndex ?? 2;
        return (
          <svg viewBox="0 0 360 100" className="clue-diagram-svg" role="img" aria-label="Recovered smudged DNA base position">
            {sharedDefs}
            <text x="180" y="18" textAnchor="middle" fill={ink} fontSize="9.4" fontFamily="var(--font-mono)" fontWeight="700">
              RECOVERED TEMPLATE STRAND (SLOT #{idx + 1} RESTORED)
            </text>
            {biologyRun.dna.templateBases.map((b, i) => {
              const x = 24 + i * 54;
              const isRestored = i === idx;
              return (
                <g key={i}>
                  <rect
                    x={x}
                    y="28"
                    width="44"
                    height="46"
                    rx="4"
                    fill={isRestored ? `url(#${hatchId})` : 'none'}
                    stroke={ink}
                    strokeWidth={isRestored ? '2.4' : '1.3'}
                  />
                  <text x={x + 22} y="41" textAnchor="middle" fill={muted} fontSize="8" fontFamily="var(--font-mono)">
                    #{i + 1}
                  </text>
                  <text x={x + 22} y="64" textAnchor="middle" fill={ink} fontSize="17" fontFamily="var(--font-mono)" fontWeight="700">
                    {b}
                  </text>
                </g>
              );
            })}
            <text x="180" y="91" textAnchor="middle" fill={muted} fontSize="8.4" fontFamily="var(--font-mono)">
              PAIR COMPLEMENTARY DNA (A↔T · C↔G) ON SEQUENCER
            </text>
          </svg>
        );
      }

      return (
        <svg viewBox="0 0 360 120" className="clue-diagram-svg" role="img" aria-label="Mini 4-codon mRNA reference table">
          {sharedDefs}
          <text x="180" y="15" textAnchor="middle" fill={ink} fontSize="9.2" fontFamily="var(--font-mono)" fontWeight="700">
            MINI mRNA CODON REFERENCE (TARGET: {biologyRun.dna.targetPeptide?.[0]} – {biologyRun.dna.targetPeptide?.[1]})
          </text>
          {biologyRun.dna.codonTable.map((row, i) => {
            const col = i % 2;
            const rIdx = Math.floor(i / 2);
            const x = 14 + col * 172;
            const y = 26 + rIdx * 42;
            return (
              <g key={row.codon}>
                <rect x={x} y={y} width="160" height="34" rx="4" fill="none" stroke={ink} strokeWidth="1.5" />
                <text x={x + 14} y={y + 22} fill={ink} fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">
                  {row.codon}
                </text>
                <text x={x + 62} y={y + 21} fill={muted} fontSize="11" fontFamily="var(--font-mono)">
                  →
                </text>
                <text x={x + 82} y={y + 21} fill={ink} fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">
                  {row.aminoAcid}
                </text>
                <text x={x + 150} y={y + 20} textAnchor="end" fill={muted} fontSize="7.5" fontFamily="var(--font-mono)">
                  {row.fullName.slice(0, 8)}
                </text>
              </g>
            );
          })}
          <text x="180" y="116" textAnchor="middle" fill={muted} fontSize="8" fontFamily="var(--font-mono)">
            FIX POINT MUTATION IN CODON {(biologyRun.dna.mutatedCodonIndex ?? 0) + 1} · TRANSCRIBE A→U
          </text>
        </svg>
      );

    /* NOTE 3A: Kirby-Bauer Petri Dish Diameter Measurement Diagram */
    case 'bio_kirby_bauer':
      return (
        <svg viewBox="0 0 360 112" className="clue-diagram-svg" role="img" aria-label="Kirby-Bauer inhibition halo diameter measurement diagram">
          {sharedDefs}
          {/* Petri dish outer circle */}
          <circle cx="96" cy="56" r="44" fill={`url(#${hatchId})`} stroke={ink} strokeWidth="1.7" />
          {/* Clear inhibition zone */}
          <circle cx="96" cy="56" r="28" fill={lightInk ? '#10151A' : '#ECE4D2'} stroke={ink} strokeWidth="1.6" strokeDasharray="4 2" />
          {/* Paper antibiotic disc */}
          <circle cx="96" cy="56" r="7" fill={ink} />
          {/* Diameter caliper */}
          <line x1="68" y1="56" x2="124" y2="56" stroke={ink} strokeWidth="1.5" />
          <line x1="68" y1="50" x2="68" y2="62" stroke={ink} strokeWidth="1.6" />
          <line x1="124" y1="50" x2="124" y2="62" stroke={ink} strokeWidth="1.6" />

          <text x="166" y="34" fill={ink} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">
            HALO DIAMETER (mm)
          </text>
          <text x="166" y="52" fill={muted} fontSize="8.8" fontFamily="var(--font-mono)">
            • Shaded zone = bacterial lawn
          </text>
          <text x="166" y="68" fill={muted} fontSize="8.8" fontFamily="var(--font-mono)">
            • Clear ring = inhibition halo
          </text>
          <text x="166" y="86" fill={ink} fontSize="8.8" fontFamily="var(--font-mono)" fontWeight="700">
            {isSenior
              ? '• Check NOTE 3B S-cutoffs per drug!'
              : '• Effective if diameter ≥ 18 mm'}
          </text>
        </svg>
      );

    /* NOTE 3B: Clinical Kirby-Bauer Breakpoints Table (Senior) / >= 18mm Scale (Junior) */
    case 'bio_breakpoints':
      if (!isSenior) {
        return (
          <svg viewBox="0 0 360 94" className="clue-diagram-svg" role="img" aria-label="18 millimeter antibiotic threshold ruler">
            {sharedDefs}
            <line x1="26" y1="48" x2="334" y2="48" stroke={ink} strokeWidth="2" />
            {[8, 12, 16, 18, 20, 24, 28].map((mm) => {
              const x = 26 + ((mm - 8) / 20) * 308;
              const isCut = mm === 18;
              return (
                <g key={mm}>
                  <line x1={x} y1={isCut ? 28 : 41} x2={x} y2={isCut ? 62 : 55} stroke={ink} strokeWidth={isCut ? 2.4 : 1.4} />
                  <text x={x} y="74" textAnchor="middle" fill={isCut ? ink : muted} fontSize="8.8" fontFamily="var(--font-mono)" fontWeight={isCut ? '700' : '500'}>
                    {mm}
                  </text>
                </g>
              );
            })}
            <rect x="180" y="24" width="154" height="20" fill={`url(#${hatchId})`} stroke={ink} strokeWidth="1.2" />
            <text x="102" y="38" textAnchor="middle" fill={muted} fontSize="8.6" fontFamily="var(--font-mono)">
              RESISTANT (&lt; 18 mm)
            </text>
            <text x="257" y="38" textAnchor="middle" fill={ink} fontSize="8.8" fontFamily="var(--font-mono)" fontWeight="700">
              EFFECTIVE (≥ 18 mm)
            </text>
          </svg>
        );
      }

      return (
        <svg viewBox="0 0 360 116" className="clue-diagram-svg" role="img" aria-label="CLSI clinical breakpoints table for Strain C2">
          {sharedDefs}
          <rect x="10" y="6" width="340" height="104" rx="3" fill="none" stroke={ink} strokeWidth="1.5" />
          <line x1="10" y1="26" x2="350" y2="26" stroke={ink} strokeWidth="1.3" />
          <text x="36" y="20" fill={ink} fontSize="8.5" fontFamily="var(--font-mono)" fontWeight="700">DRUG</text>
          <text x="150" y="20" fill={ink} fontSize="8.5" fontFamily="var(--font-mono)" fontWeight="700">R (mm)</text>
          <text x="215" y="20" fill={ink} fontSize="8.5" fontFamily="var(--font-mono)" fontWeight="700">I (mm)</text>
          <text x="282" y="20" fill={ink} fontSize="8.5" fontFamily="var(--font-mono)" fontWeight="700">S (VALID)</text>

          {biologyRun.antibiotic.antibiotics.map((abx, i) => {
            const y = 44 + i * 20;
            return (
              <g key={abx.id}>
                {i > 0 && <line x1="14" y1={y - 13} x2="346" y2={y - 13} stroke={muted} strokeOpacity="0.45" strokeWidth="0.8" />}
                <ShapeEmblem shape={abx.shape} cx={22} cy={y - 3} r={4.4} stroke={ink} />
                <text x="34" y={y} fill={ink} fontSize="9.2" fontFamily="var(--font-mono)" fontWeight="700">
                  {abx.code} · {abx.name.slice(0, 8)}
                </text>
                <text x="150" y={y} fill={muted} fontSize="8.8" fontFamily="var(--font-mono)">
                  ≤ {abx.resistantMaxMm}
                </text>
                <text x="215" y={y} fill={muted} fontSize="8.8" fontFamily="var(--font-mono)">
                  {abx.resistantMaxMm + 1}–{abx.susceptibleMinMm - 1}
                </text>
                <text x="282" y={y} fill={ink} fontSize="9.4" fontFamily="var(--font-mono)" fontWeight="700">
                  ≥ {abx.susceptibleMinMm} mm
                </text>
              </g>
            );
          })}
        </svg>
      );
  }
}
