import type { ClueDiagramKind, Difficulty } from '../../cases/types';

interface ClueDiagramProps {
  kind: ClueDiagramKind;
  difficulty: Difficulty;
  /** Light ink on blueprint / readable view; dark graphite ink on parchment paper */
  lightInk: boolean;
}

/**
 * Crisp, color-blind & Red/Cyan-anaglyph-safe SVG physics diagrams rendered inside
 * the real Google Flow clue sheets (or in Readable View). Zero reliance on color coding:
 * everything is conveyed with lines, labels, breaks, arrows, and numbers.
 */
export function ClueDiagram({ kind, difficulty, lightInk }: ClueDiagramProps) {
  const stroke = lightInk ? '#E4DFD4' : '#1E2124';
  const muted = lightInk ? '#A5B0BA' : '#555B60';
  const accent = lightInk ? '#D8C89E' : '#3C352A';

  switch (kind) {
    case 'series_parallel':
      return (
        <svg viewBox="0 0 360 132" className="clue-diagram-svg" role="img" aria-label="Series versus Parallel circuit schematic">
          {/* SERIES BOX */}
          <text x="88" y="16" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="monospace" fontWeight="700">
            SERIES (1 PATH)
          </text>
          <rect x="14" y="24" width="148" height="96" fill="none" stroke={muted} strokeDasharray="3 3" />
          <path d="M32 48 H72 M98 48 H144 V96 H32 V48" fill="none" stroke={stroke} strokeWidth="2" />
          {/* Break X */}
          <path d="M76 41 L94 55 M94 41 L76 55" stroke={stroke} strokeWidth="2.5" />
          <circle cx="62" cy="96" r="9" fill="none" stroke={muted} strokeWidth="2" />
          <circle cx="114" cy="96" r="9" fill="none" stroke={muted} strokeWidth="2" />
          <text x="88" y="114" textAnchor="middle" fill={muted} fontSize="9.5" fontFamily="monospace">
            1 BREAK = ALL OFF
          </text>

          {/* PARALLEL BOX */}
          <text x="272" y="16" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="monospace" fontWeight="700">
            PARALLEL (SPLIT)
          </text>
          <rect x="198" y="24" width="148" height="96" fill="none" stroke={muted} strokeDasharray="3 3" />
          <path d="M214 44 V100 M330 44 V100" fill="none" stroke={stroke} strokeWidth="2.2" />
          {/* Broken top branch */}
          <path d="M214 48 H258 M286 48 H330" fill="none" stroke={muted} strokeWidth="1.8" />
          <path d="M264 42 L280 54 M280 42 L264 54" stroke={stroke} strokeWidth="2.2" />
          {/* Healthy bottom branch */}
          <path d="M214 86 H330" fill="none" stroke={stroke} strokeWidth="2.2" />
          <circle cx="272" cy="86" r="10" fill={accent} fillOpacity="0.22" stroke={stroke} strokeWidth="2.2" />
          <text x="272" y="90" textAnchor="middle" fill={stroke} fontSize="9" fontFamily="monospace" fontWeight="700">
            ON
          </text>
          <text x="272" y="114" textAnchor="middle" fill={stroke} fontSize="9.5" fontFamily="monospace" fontWeight="700">
            OTHER PATH LIVES
          </text>
        </svg>
      );

    case 'breaker_log': {
      const bays =
        difficulty === 'junior'
          ? [
              { id: 'S1', role: 'PUMP A', state: 'CLOSE' },
              { id: 'S2', role: 'PUMP B', state: 'CLOSE' },
              { id: 'S3', role: 'BUS C [CUT]', state: 'OPEN' },
              { id: 'S4', role: 'AUX BUS', state: 'OPEN' },
            ]
          : [
              { id: 'S1', role: 'COOLING A', state: 'CLOSE' },
              { id: 'S2', role: 'COOLING B', state: 'CLOSE' },
              { id: 'S3', role: 'GND SHORT', state: 'FAULT' },
              { id: 'S4', role: 'WORKSHOP', state: 'CLOSE' },
              { id: 'S5', role: 'OVLD TRAP', state: 'AVOID' },
              { id: 'S6', role: 'SPARE', state: 'OPEN' },
            ];
      const cols = difficulty === 'junior' ? 2 : 3;
      return (
        <svg viewBox="0 0 360 124" className="clue-diagram-svg" role="img" aria-label="Breaker bay relay status chart">
          {bays.map((b, i) => {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const cellW = cols === 2 ? 162 : 108;
            const x = 14 + col * (cellW + 8);
            const y = 10 + row * 54;
            const isClose = b.state === 'CLOSE';
            return (
              <g key={b.id}>
                <rect
                  x={x}
                  y={y}
                  width={cellW}
                  height="44"
                  fill={isClose ? accent : 'none'}
                  fillOpacity={isClose ? 0.16 : 0}
                  stroke={stroke}
                  strokeWidth={isClose ? 2 : 1.2}
                  strokeDasharray={isClose ? undefined : '4 2'}
                />
                <text x={x + 8} y={y + 18} fill={stroke} fontSize="11" fontFamily="monospace" fontWeight="700">
                  {b.id} · {b.state}
                </text>
                <text x={x + 8} y={y + 34} fill={muted} fontSize="9.5" fontFamily="monospace">
                  {b.role}
                </text>
              </g>
            );
          })}
        </svg>
      );
    }

    case 'ohm_rules':
      return (
        <svg viewBox="0 0 360 128" className="clue-diagram-svg" role="img" aria-label="Two-slot Series and Parallel resistance diagram">
          {/* Series 2-slot */}
          <text x="90" y="16" textAnchor="middle" fill={stroke} fontSize="10.5" fontFamily="monospace" fontWeight="700">
            SERIES: R1 + R2
          </text>
          <path d="M18 46 H42 M92 46 H108 M158 46 H172" stroke={stroke} strokeWidth="2" />
          <rect x="42" y="34" width="50" height="24" fill="none" stroke={stroke} strokeWidth="2" />
          <rect x="108" y="34" width="50" height="24" fill="none" stroke={stroke} strokeWidth="2" />
          <text x="67" y="50" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="monospace" fontWeight="700">R1</text>
          <text x="133" y="50" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="monospace" fontWeight="700">R2</text>

          {/* Parallel 2-slot */}
          <text x="272" y="16" textAnchor="middle" fill={stroke} fontSize="10.5" fontFamily="monospace" fontWeight="700">
            PARALLEL (SPLIT)
          </text>
          <path d="M202 52 H224 M224 34 V70 M224 34 H246 M298 34 H320 M224 70 H246 M298 70 H320 M320 34 V70 M320 52 H342" fill="none" stroke={stroke} strokeWidth="2" />
          <rect x="246" y="24" width="52" height="20" fill="none" stroke={stroke} strokeWidth="2" />
          <rect x="246" y="60" width="52" height="20" fill="none" stroke={stroke} strokeWidth="2" />
          <text x="272" y="38" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="monospace" fontWeight="700">R1</text>
          <text x="272" y="74" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="monospace" fontWeight="700">R2</text>

          {/* Ohm's law box */}
          <rect x="52" y="92" width="256" height="28" fill={accent} fillOpacity="0.16" stroke={stroke} strokeWidth="1.8" />
          <text x="180" y="110" textAnchor="middle" fill={stroke} fontSize="12" fontFamily="monospace" fontWeight="700">
            OHM'S LAW:  I = V ÷ R_total
          </text>
        </svg>
      );

    case 'safe_current': {
      const targetText = difficulty === 'junior' ? '4.0 A' : '6.0 A';
      return (
        <svg viewBox="0 0 360 124" className="clue-diagram-svg" role="img" aria-label="Safe target current gauge mark">
          <path d="M62 104 A118 118 0 0 1 298 104" fill="none" stroke={muted} strokeWidth="3" />
          {/* Safe tick mark */}
          <line x1="180" y1="104" x2="198" y2="30" stroke={stroke} strokeWidth="3" />
          <circle cx="180" cy="104" r="7" fill={stroke} />
          <polygon points="199,14 192,26 206,26" fill={stroke} />
          <text x="64" y="118" fill={muted} fontSize="10" fontFamily="monospace">0 A (WEAK)</text>
          <text x="296" y="118" textAnchor="end" fill={muted} fontSize="10" fontFamily="monospace">12 A (BLOWN)</text>
          <rect x="112" y="56" width="136" height="30" fill={accent} fillOpacity="0.2" stroke={stroke} strokeWidth="1.8" />
          <text x="180" y="75" textAnchor="middle" fill={stroke} fontSize="12.5" fontFamily="monospace" fontWeight="700">
            TARGET: {targetText}
          </text>
        </svg>
      );
    }

    case 'senior_parallel':
      return (
        <svg viewBox="0 0 360 124" className="clue-diagram-svg" role="img" aria-label="Unequal parallel resistors formula">
          <path d="M26 52 H60 M60 30 V74 M60 30 H96 M160 30 H196 M60 74 H96 M160 74 H196 M196 30 V74 M196 52 H230" fill="none" stroke={stroke} strokeWidth="2" />
          <rect x="96" y="18" width="64" height="24" fill="none" stroke={stroke} strokeWidth="2" />
          <rect x="96" y="62" width="64" height="24" fill="none" stroke={stroke} strokeWidth="2" />
          <text x="128" y="34" textAnchor="middle" fill={stroke} fontSize="10.5" fontFamily="monospace" fontWeight="700">R1 = 6 Ω</text>
          <text x="128" y="78" textAnchor="middle" fill={stroke} fontSize="10.5" fontFamily="monospace" fontWeight="700">R2 = 3 Ω</text>
          <text x="292" y="45" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="monospace" fontWeight="700">R1 × R2</text>
          <line x1="246" y1="53" x2="338" y2="53" stroke={stroke} strokeWidth="2" />
          <text x="292" y="70" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="monospace" fontWeight="700">R1 + R2</text>
          <text x="180" y="110" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="monospace" fontWeight="700">
            (6 × 3) ÷ (6 + 3) = 2.0 Ω
          </text>
        </svg>
      );

    case 'torque_rule':
      return (
        <svg viewBox="0 0 360 124" className="clue-diagram-svg" role="img" aria-label="Torque lever equilibrium diagram">
          {/* Beam */}
          <line x1="34" y1="52" x2="326" y2="52" stroke={stroke} strokeWidth="4" />
          {/* Fulcrum */}
          <polygon points="180,54 162,92 198,92" fill="none" stroke={stroke} strokeWidth="2.4" />
          {/* Notches */}
          {[-3, -2, -1, 1, 2, 3].map((n) => {
            const nx = 180 + n * 44;
            return (
              <g key={n}>
                <line x1={nx} y1="45" x2={nx} y2="59" stroke={stroke} strokeWidth="2" />
                <text x={nx} y="38" textAnchor="middle" fill={muted} fontSize="9.5" fontFamily="monospace">
                  {Math.abs(n)}
                </text>
              </g>
            );
          })}
          {/* Left weight */}
          <rect x="74" y="60" width="36" height="24" fill={accent} fillOpacity="0.25" stroke={stroke} strokeWidth="1.8" />
          <text x="92" y="76" textAnchor="middle" fill={stroke} fontSize="9.5" fontFamily="monospace" fontWeight="700">mL</text>
          {/* Right weight */}
          <rect x="250" y="60" width="36" height="24" fill={accent} fillOpacity="0.25" stroke={stroke} strokeWidth="1.8" />
          <text x="268" y="76" textAnchor="middle" fill={stroke} fontSize="9.5" fontFamily="monospace" fontWeight="700">mR</text>
          <text x="180" y="114" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="monospace" fontWeight="700">
            Σ(m × d)_LEFT  =  Σ(m × d)_RIGHT
          </text>
        </svg>
      );

    case 'weight_blueprint':
      if (difficulty === 'senior') {
        return (
          <svg viewBox="0 0 360 120" className="clue-diagram-svg" role="img" aria-label="Stamped weight mass conversion table">
            <rect x="16" y="12" width="328" height="96" fill="none" stroke={stroke} strokeWidth="1.8" />
            <line x1="16" y1="40" x2="344" y2="40" stroke={stroke} strokeWidth="1.4" />
            <line x1="125" y1="12" x2="125" y2="108" stroke={muted} strokeWidth="1.2" />
            <line x1="235" y1="12" x2="235" y2="108" stroke={muted} strokeWidth="1.2" />
            <text x="70" y="30" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="monospace" fontWeight="700">MK-I</text>
            <text x="180" y="30" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="monospace" fontWeight="700">MK-II</text>
            <text x="290" y="30" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="monospace" fontWeight="700">MK-III</text>
            <text x="70" y="74" textAnchor="middle" fill={stroke} fontSize="16" fontFamily="monospace" fontWeight="700">4 kg</text>
            <text x="180" y="74" textAnchor="middle" fill={stroke} fontSize="16" fontFamily="monospace" fontWeight="700">6 kg</text>
            <text x="290" y="74" textAnchor="middle" fill={stroke} fontSize="16" fontFamily="monospace" fontWeight="700">9 kg</text>
            <text x="180" y="98" textAnchor="middle" fill={muted} fontSize="9" fontFamily="monospace">
              STAMPED STEEL COUNTERWEIGHT SPEC · ZERO FRICTION OFFSET
            </text>
          </svg>
        );
      }
      return (
        <svg viewBox="0 0 360 120" className="clue-diagram-svg" role="img" aria-label="Airlock counterweight notch spacing schematic">
          <line x1="28" y1="54" x2="332" y2="54" stroke={stroke} strokeWidth="3" />
          <polygon points="180,56 164,88 196,88" fill="none" stroke={stroke} strokeWidth="2" />
          {[-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6].map((n) => {
            const x = 180 + n * 23;
            return (
              <g key={n}>
                <line x1={x} y1="48" x2={x} y2="60" stroke={stroke} strokeWidth="1.6" />
                <text x={x} y="41" textAnchor="middle" fill={muted} fontSize="8.5" fontFamily="monospace">
                  {Math.abs(n)}
                </text>
              </g>
            );
          })}
          <text x="180" y="108" textAnchor="middle" fill={stroke} fontSize="10.5" fontFamily="monospace" fontWeight="700">
            CENTER ALIGNMENT NEEDLE = 0 TO RELEASE BOLT
          </text>
        </svg>
      );
  }
}
