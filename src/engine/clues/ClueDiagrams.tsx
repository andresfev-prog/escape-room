import type { ClueDiagramKind } from '../../cases/types';
import type { PhysicsRunConfig } from '../../cases/physics-blackout/rngGenerator';

interface ClueDiagramProps {
  kind: ClueDiagramKind;
  physicsRun: PhysicsRunConfig;
  /** Light ink on blueprint / readable view; dark graphite ink on parchment paper */
  lightInk: boolean;
}

/**
 * Crisp, Red/Cyan-anaglyph-safe SVG physics diagrams driven directly by the live
 * session's PhysicsRunConfig (zero dev strings, zero color-only encodings).
 */
export function ClueDiagram({ kind, physicsRun, lightInk }: ClueDiagramProps) {
  const stroke = lightInk ? '#E4DFD4' : '#1E2124';
  const muted = lightInk ? '#A5B0BA' : '#555B60';
  const accent = lightInk ? '#D8C89E' : '#3C352A';
  const { difficulty } = physicsRun;

  switch (kind) {
    case 'series_parallel':
      return (
        <svg viewBox="0 0 360 124" className="clue-diagram-svg" role="img" aria-label="Series versus Parallel circuit schematic">
          <text x="88" y="15" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="var(--font-mono)" fontWeight="700">
            SERIES (1 PATH)
          </text>
          <rect x="14" y="22" width="148" height="92" fill="none" stroke={muted} strokeDasharray="3 3" />
          <path d="M32 46 H72 M98 46 H144 V92 H32 V46" fill="none" stroke={stroke} strokeWidth="2" />
          <path d="M76 39 L94 53 M94 39 L76 53" stroke={stroke} strokeWidth="2.4" />
          <circle cx="62" cy="92" r="8.5" fill="none" stroke={muted} strokeWidth="2" />
          <circle cx="114" cy="92" r="8.5" fill="none" stroke={muted} strokeWidth="2" />
          <text x="88" y="109" textAnchor="middle" fill={muted} fontSize="9" fontFamily="var(--font-mono)">
            1 BREAK = ALL OFF
          </text>

          <text x="272" y="15" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="var(--font-mono)" fontWeight="700">
            PARALLEL (SPLIT)
          </text>
          <rect x="198" y="22" width="148" height="92" fill="none" stroke={muted} strokeDasharray="3 3" />
          <path d="M214 42 V96 M330 42 V96" fill="none" stroke={stroke} strokeWidth="2.2" />
          <path d="M214 46 H258 M286 46 H330" fill="none" stroke={muted} strokeWidth="1.8" />
          <path d="M264 40 L280 52 M280 40 L264 52" stroke={stroke} strokeWidth="2.2" />
          <path d="M214 82 H330" fill="none" stroke={stroke} strokeWidth="2.2" />
          <circle cx="272" cy="82" r="9.5" fill={accent} fillOpacity="0.22" stroke={stroke} strokeWidth="2.2" />
          <text x="272" y="85.5" textAnchor="middle" fill={stroke} fontSize="8.5" fontFamily="var(--font-mono)" fontWeight="700">
            ON
          </text>
          <text x="272" y="109" textAnchor="middle" fill={stroke} fontSize="9" fontFamily="var(--font-mono)" fontWeight="700">
            OTHER PATH LIVES
          </text>
        </svg>
      );

    case 'breaker_log': {
      const activeBays = physicsRun.breaker.bays.filter((b) => b.active);
      const cols = difficulty === 'junior' ? 2 : 3;
      const cellW = cols === 2 ? 162 : 108;
      return (
        <svg viewBox="0 0 360 112" className="clue-diagram-svg" role="img" aria-label="Breaker panel live bay schedule">
          {activeBays.map((b, i) => {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const x = 14 + col * (cellW + 8);
            const y = 8 + row * 50;
            const isClose = b.role === 'required';
            const stateTag =
              b.role === 'required'
                ? 'CLOSE'
                : b.role === 'short'
                  ? 'FAULT'
                  : b.role === 'trap'
                    ? 'TRAP'
                    : 'OPEN';
            return (
              <g key={b.id}>
                <rect
                  x={x}
                  y={y}
                  width={cellW}
                  height="42"
                  fill={isClose ? accent : 'none'}
                  fillOpacity={isClose ? 0.16 : 0}
                  stroke={stroke}
                  strokeWidth={isClose ? 2 : 1.2}
                  strokeDasharray={isClose ? undefined : '4 2'}
                />
                <text x={x + 8} y={y + 17} fill={stroke} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700">
                  {b.id} · {stateTag}
                </text>
                <text x={x + 8} y={y + 33} fill={muted} fontSize="9" fontFamily="var(--font-mono)">
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>
      );
    }

    case 'ohm_rules':
      return (
        <svg viewBox="0 0 360 120" className="clue-diagram-svg" role="img" aria-label="Two-slot Series and Parallel resistance diagram">
          <text x="90" y="14" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">
            SERIES: R1 + R2
          </text>
          <path d="M18 42 H42 M92 42 H108 M158 42 H172" stroke={stroke} strokeWidth="2" />
          <rect x="42" y="30" width="50" height="24" fill="none" stroke={stroke} strokeWidth="2" />
          <rect x="108" y="30" width="50" height="24" fill="none" stroke={stroke} strokeWidth="2" />
          <text x="67" y="46" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">R1</text>
          <text x="133" y="46" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">R2</text>

          <text x="272" y="14" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">
            PARALLEL (SPLIT)
          </text>
          <path d="M202 48 H224 M224 30 V66 M224 30 H246 M298 30 H320 M224 66 H246 M298 66 H320 M320 30 V66 M320 48 H342" fill="none" stroke={stroke} strokeWidth="2" />
          <rect x="246" y="20" width="52" height="20" fill="none" stroke={stroke} strokeWidth="2" />
          <rect x="246" y="56" width="52" height="20" fill="none" stroke={stroke} strokeWidth="2" />
          <text x="272" y="34" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">R1</text>
          <text x="272" y="70" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">R2</text>

          <rect x="52" y="86" width="256" height="26" fill={accent} fillOpacity="0.16" stroke={stroke} strokeWidth="1.8" />
          <text x="180" y="103" textAnchor="middle" fill={stroke} fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">
            OHM’S LAW:  I = V ÷ R_total
          </text>
        </svg>
      );

    case 'safe_current': {
      const targetA = physicsRun.fuse.targetCurrent;
      const targetText = `${targetA.toFixed(1)} A`;
      // Map 0..12 A to -45°..+45° on gauge arc
      const angleRad = (((targetA / 12) * 90 - 45 - 90) * Math.PI) / 180;
      const tipX = 180 + Math.cos(angleRad) * 74;
      const tipY = 98 + Math.sin(angleRad) * 74;
      return (
        <svg viewBox="0 0 360 116" className="clue-diagram-svg" role="img" aria-label={`Safe target current ${targetText}`}>
          <path d="M72 98 A108 108 0 0 1 288 98" fill="none" stroke={muted} strokeWidth="2.8" />
          <line x1="180" y1="98" x2={tipX} y2={tipY} stroke={stroke} strokeWidth="2.8" />
          <circle cx="180" cy="98" r="6" fill={stroke} />
          <text x="68" y="112" fill={muted} fontSize="9.5" fontFamily="var(--font-mono)">0 A</text>
          <text x="180" y="14" textAnchor="middle" fill={muted} fontSize="9.5" fontFamily="var(--font-mono)">6 A</text>
          <text x="292" y="112" textAnchor="end" fill={muted} fontSize="9.5" fontFamily="var(--font-mono)">12 A</text>
          <rect x="114" y="54" width="132" height="28" fill={accent} fillOpacity="0.2" stroke={stroke} strokeWidth="1.8" />
          <text x="180" y="72" textAnchor="middle" fill={stroke} fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">
            TARGET: {targetText}
          </text>
        </svg>
      );
    }

    case 'senior_parallel':
      return (
        <svg viewBox="0 0 360 116" className="clue-diagram-svg" role="img" aria-label="Unequal parallel resistors formula">
          <path d="M22 48 H56 M56 26 V70 M56 26 H92 M156 26 H192 M56 70 H92 M156 70 H192 M192 26 V70 M192 48 H226" fill="none" stroke={stroke} strokeWidth="2" />
          <rect x="92" y="14" width="64" height="24" fill="none" stroke={stroke} strokeWidth="2" />
          <rect x="92" y="58" width="64" height="24" fill="none" stroke={stroke} strokeWidth="2" />
          <text x="124" y="30" textAnchor="middle" fill={stroke} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700">R1 = 6 Ω</text>
          <text x="124" y="74" textAnchor="middle" fill={stroke} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700">R2 = 3 Ω</text>
          <text x="290" y="42" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="var(--font-mono)" fontWeight="700">R1 × R2</text>
          <line x1="244" y1="50" x2="336" y2="50" stroke={stroke} strokeWidth="2" />
          <text x="290" y="67" textAnchor="middle" fill={stroke} fontSize="11" fontFamily="var(--font-mono)" fontWeight="700">R1 + R2</text>
          <text x="180" y="104" textAnchor="middle" fill={stroke} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700">
            EX: (6 × 3) ÷ (6 + 3) = 2.0 Ω
          </text>
        </svg>
      );

    case 'torque_rule':
      return (
        <svg viewBox="0 0 360 116" className="clue-diagram-svg" role="img" aria-label="Torque lever equilibrium diagram">
          <line x1="34" y1="48" x2="326" y2="48" stroke={stroke} strokeWidth="3.6" />
          <polygon points="180,50 162,86 198,86" fill="none" stroke={stroke} strokeWidth="2.2" />
          {[-3, -2, -1, 1, 2, 3].map((n) => {
            const nx = 180 + n * 44;
            return (
              <g key={n}>
                <line x1={nx} y1="41" x2={nx} y2="55" stroke={stroke} strokeWidth="2" />
                <text x={nx} y="34" textAnchor="middle" fill={muted} fontSize="9.5" fontFamily="var(--font-mono)">
                  {Math.abs(n)}
                </text>
              </g>
            );
          })}
          <rect x="74" y="56" width="36" height="22" fill={accent} fillOpacity="0.24" stroke={stroke} strokeWidth="1.8" />
          <text x="92" y="71" textAnchor="middle" fill={stroke} fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="700">mL</text>
          <rect x="250" y="56" width="36" height="22" fill={accent} fillOpacity="0.24" stroke={stroke} strokeWidth="1.8" />
          <text x="268" y="71" textAnchor="middle" fill={stroke} fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="700">mR</text>
          <text x="180" y="108" textAnchor="middle" fill={stroke} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700">
            Σ(m × d)_LEFT  =  Σ(m × d)_RIGHT
          </text>
        </svg>
      );

    case 'weight_blueprint': {
      const tbl = physicsRun.counterweight.stampTable;
      if (difficulty === 'senior') {
        return (
          <svg viewBox="0 0 360 116" className="clue-diagram-svg" role="img" aria-label="Stamped weight mass conversion table">
            <rect x="14" y="10" width="332" height="96" fill="none" stroke={stroke} strokeWidth="1.8" />
            <line x1="14" y1="38" x2="346" y2="38" stroke={stroke} strokeWidth="1.4" />
            <line x1="125" y1="10" x2="125" y2="106" stroke={muted} strokeWidth="1.2" />
            <line x1="235" y1="10" x2="235" y2="106" stroke={muted} strokeWidth="1.2" />
            <text x="70" y="29" textAnchor="middle" fill={stroke} fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">MK-I</text>
            <text x="180" y="29" textAnchor="middle" fill={stroke} fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">MK-II</text>
            <text x="290" y="29" textAnchor="middle" fill={stroke} fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">MK-III</text>
            <text x="70" y="75" textAnchor="middle" fill={stroke} fontSize="18" fontFamily="var(--font-mono)" fontWeight="700">
              {tbl['MK-I']} kg
            </text>
            <text x="180" y="75" textAnchor="middle" fill={stroke} fontSize="18" fontFamily="var(--font-mono)" fontWeight="700">
              {tbl['MK-II']} kg
            </text>
            <text x="290" y="75" textAnchor="middle" fill={stroke} fontSize="18" fontFamily="var(--font-mono)" fontWeight="700">
              {tbl['MK-III']} kg
            </text>
            <text x="180" y="98" textAnchor="middle" fill={muted} fontSize="8.5" fontFamily="var(--font-mono)">
              SECTOR B4-01 STAMPED COUNTERWEIGHT TABLE
            </text>
          </svg>
        );
      }
      return (
        <svg viewBox="0 0 360 112" className="clue-diagram-svg" role="img" aria-label="Airlock counterweight notch spacing schematic">
          <line x1="28" y1="48" x2="332" y2="48" stroke={stroke} strokeWidth="3" />
          <polygon points="180,50 164,82 196,82" fill="none" stroke={stroke} strokeWidth="2" />
          {[-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6].map((n) => {
            const x = 180 + n * 23;
            return (
              <g key={n}>
                <line x1={x} y1="42" x2={x} y2="54" stroke={stroke} strokeWidth="1.6" />
                <text x={x} y="35" textAnchor="middle" fill={muted} fontSize="8.5" fontFamily="var(--font-mono)">
                  {Math.abs(n)}
                </text>
              </g>
            );
          })}
          <text x="180" y="102" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">
            CENTER ALIGNMENT NEEDLE AT 0 TO RELEASE BOLT
          </text>
        </svg>
      );
    }
  }
}
