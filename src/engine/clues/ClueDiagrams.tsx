import type { BiologyClueDiagramKind, ClueDiagramKind } from '../../cases/types';
import type { PhysicsRunConfig } from '../../cases/physics-blackout/rngGenerator';
import type { BiologyRunConfig } from '../../cases/biology-outbreak/rngGenerator';
import { BioClueDiagram } from '../../cases/biology-outbreak/BioClueDiagrams';

interface ClueDiagramProps {
  kind: ClueDiagramKind;
  physicsRun: PhysicsRunConfig;
  biologyRun?: BiologyRunConfig;
  /** Light ink on blueprint / readable view; dark graphite ink on parchment paper */
  lightInk: boolean;
}

/**
 * Hand-inked technical engineering drafting schematics (ANSI/IEC zigzag resistors,
 * knife-switch contacts, solder nodes, dimension extension arrows, and cast-iron cross-hatching).
 * Delegates Phase 2 Biology diagrams (`bio_*`) to BioClueDiagram.
 */
export function ClueDiagram({ kind, physicsRun, biologyRun, lightInk }: ClueDiagramProps) {
  if (kind.startsWith('bio_') && biologyRun) {
    return (
      <BioClueDiagram
        kind={kind as BiologyClueDiagramKind}
        biologyRun={biologyRun}
        lightInk={lightInk}
      />
    );
  }

  const ink = lightInk ? '#EFECE4' : '#0E1114';
  const muted = lightInk ? '#B0BAC3' : '#32383E';
  const accent = lightInk ? '#DFCFA4' : '#2C241B';
  const { difficulty } = physicsRun;

  // Standard ANSI zigzag resistor centered horizontally around (cx, cy), spanning 48px wide
  const resistorZigzag = (cx: number, cy: number) =>
    `M ${cx - 24} ${cy} l 4 -6.5 l 8 13 l 8 -13 l 8 13 l 8 -13 l 8 13 l 4 -6.5`;

  // Technical drafting hatching pattern id unique to ink polarity
  const hatchId = lightInk ? 'techHatchLight' : 'techHatchDark';
  const inkFilterId = lightInk ? 'techInkLight' : 'techInkDark';

  const sharedDefs = (
    <defs>
      {/* Subtle organic fountain-pen / technical drafting line jitter (gentle enough for razor legibility) */}
      <filter id={inkFilterId} x="-4%" y="-6%" width="108%" height="112%">
        <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="0.65" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <pattern id={hatchId} width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="0" y2="6" stroke={ink} strokeOpacity="0.32" strokeWidth="1" />
      </pattern>
    </defs>
  );

  switch (kind) {
    /* NOTE 1A: Series vs Parallel Circuit Drafting Sheet (Battery, Knife Switches, Lamps, Break X) */
    case 'series_parallel':
      return (
        <svg viewBox="0 0 360 128" className="clue-diagram-svg" role="img" aria-label="Series versus Parallel circuit technical schematic">
          {sharedDefs}
          {/* Subtle drafting border + vertical divider */}
          <line x1="180" y1="6" x2="180" y2="122" stroke={muted} strokeWidth="0.9" strokeDasharray="4 3" />

          <g filter={`url(#${inkFilterId})`}>
            {/* LEFT PANEL: SERIES (1 PATH) */}
            <text x="90" y="15" textAnchor="middle" fill={ink} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700" letterSpacing="0.06em">
              SERIES (1 LOOP)
            </text>
            {/* Battery cell symbol on left leg */}
            <path d="M26 42 V58 M18 58 H34 M22 64 H30 M26 64 V94 H152 V42" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" />
            <text x="14" y="55" fill={ink} fontSize="9" fontFamily="var(--font-mono)" fontWeight="700">+</text>
            {/* Top conductor with open fault gap + X */}
            <path d="M26 42 H66 M102 42 H152" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" />
            <circle cx="66" cy="42" r="2.6" fill={ink} />
            <circle cx="102" cy="42" r="2.6" fill={ink} />
            {/* Broken switch / snapped wire */}
            <path d="M66 42 L80 31 M86 35 L98 48 M98 35 L86 48" fill="none" stroke={ink} strokeWidth="2.1" strokeLinecap="round" />
            {/* IEC incandescent lamp symbols (circle with X) — unlit */}
            {[62, 118].map((lx) => (
              <g key={lx}>
                <circle cx={lx} cy="94" r="9" fill="none" stroke={muted} strokeWidth="1.7" />
                <path d={`M${lx - 6} 88 L${lx + 6} 100 M${lx + 6} 88 L${lx - 6} 100`} stroke={muted} strokeWidth="1.3" />
              </g>
            ))}
            <text x="90" y="118" textAnchor="middle" fill={muted} fontSize="8.8" fontFamily="var(--font-mono)" fontWeight="600">
              1 BREAK → ALL DEAD
            </text>

            {/* RIGHT PANEL: PARALLEL (SPLIT BRANCHES) */}
            <text x="272" y="15" textAnchor="middle" fill={ink} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700" letterSpacing="0.06em">
              PARALLEL (2 PATHS)
            </text>
            {/* Battery + twin bus rails + solder nodes */}
            <path d="M204 38 V56 M196 56 H212 M200 62 H208 M204 62 V94" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" />
            <path d="M204 38 H222 V94 H204 M332 38 V94" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" />
            {/* Solder junction dots */}
            <circle cx="222" cy="44" r="2.8" fill={ink} />
            <circle cx="222" cy="84" r="2.8" fill={ink} />
            <circle cx="332" cy="44" r="2.8" fill={ink} />
            <circle cx="332" cy="84" r="2.8" fill={ink} />
            {/* Upper branch broken */}
            <path d="M222 44 H260 M292 44 H332" fill="none" stroke={muted} strokeWidth="1.6" />
            <path d="M270 38 L283 50 M283 38 L270 50" stroke={ink} strokeWidth="2.1" strokeLinecap="round" />
            {/* Lower branch healthy closed knife switch + energized lamp with glow rays */}
            <path d="M222 84 H266 M288 84 H332" fill="none" stroke={ink} strokeWidth="2.1" strokeLinecap="round" />
            <circle cx="277" cy="84" r="10" fill={accent} fillOpacity="0.26" stroke={ink} strokeWidth="2" />
            <path d="M271 78 L283 90 M283 78 L271 90" stroke={ink} strokeWidth="1.4" />
            {/* Radiating ink dashes denoting lit bulb */}
            <path d="M277 69 V64 M264 73 L260 69 M290 73 L294 69" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
            <text x="272" y="118" textAnchor="middle" fill={ink} fontSize="8.8" fontFamily="var(--font-mono)" fontWeight="700">
              HEALTHY BRANCH LIVES
            </text>
          </g>
        </svg>
      );

    /* NOTE 1B: Breaker Schedule Table (Technical Engineering Log) */
    case 'breaker_log': {
      const activeBays = physicsRun.breaker.bays.filter((b) => b.active);
      const cols = difficulty === 'junior' ? 2 : 3;
      const cellW = cols === 2 ? 162 : 108;
      return (
        <svg viewBox="0 0 360 112" className="clue-diagram-svg" role="img" aria-label="Breaker panel live bay schedule">
          {sharedDefs}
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
                  fill={isClose ? `url(#${hatchId})` : 'none'}
                  stroke={ink}
                  strokeWidth={isClose ? 2 : 1.15}
                  strokeDasharray={isClose ? undefined : '4 2.5'}
                />
                {/* Tiny knife switch glyph on right */}
                <circle cx={x + cellW - 22} cy={y + 13} r="2" fill={ink} />
                <circle cx={x + cellW - 10} cy={y + 13} r="2" fill={ink} />
                <line
                  x1={x + cellW - 22}
                  y1={y + 13}
                  x2={isClose ? x + cellW - 10 : x + cellW - 13}
                  y2={isClose ? y + 13 : y + 6}
                  stroke={ink}
                  strokeWidth="1.8"
                />
                <text x={x + 7} y={y + 17} fill={ink} fontSize="10.2" fontFamily="var(--font-mono)" fontWeight="700">
                  {b.id} · {stateTag}
                </text>
                <text x={x + 7} y={y + 33} fill={muted} fontSize="8.8" fontFamily="var(--font-mono)">
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>
      );
    }

    /* NOTE 2A: Ohm's Law & High-Contrast ANSI Zigzag Series/Parallel Resistors */
    case 'ohm_rules':
      return (
        <svg viewBox="0 0 360 128" className="clue-diagram-svg" role="img" aria-label="Two-slot Series and Parallel ANSI resistor schematic">
          {sharedDefs}
          <line x1="176" y1="6" x2="176" y2="88" stroke={muted} strokeWidth="1" strokeDasharray="3 3" />

          {/* Hand-inked schematic wire geometry */}
          <g filter={`url(#${inkFilterId})`}>
            {/* LEFT: SERIES ZIGZAG RESISTORS */}
            <path
              d={`M 14 48 H 34 ${resistorZigzag(58, 48)} H 94 ${resistorZigzag(118, 48)} H 162`}
              fill="none"
              stroke={ink}
              strokeWidth="2.3"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle cx="14" cy="48" r="3" fill={ink} />
            <circle cx="162" cy="48" r="3" fill={ink} />
            <path d="M70 67 H106 M100 63 L106 67 L100 71" fill="none" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />

            {/* RIGHT: PARALLEL ZIGZAG RESISTORS */}
            <path
              d={`M 192 54 H 218 M 218 39 V 70 M 218 39 H 244 ${resistorZigzag(268, 39)} H 318 M 218 70 H 244 ${resistorZigzag(268, 70)} H 318 M 318 39 V 70 M 318 54 H 346`}
              fill="none"
              stroke={ink}
              strokeWidth="2.35"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle cx="218" cy="54" r="3" fill={ink} />
            <circle cx="318" cy="54" r="3" fill={ink} />

            {/* Hand-ruled Ohm's Law Box */}
            <path d="M40 96 H320 V124 H40 Z" fill={accent} fillOpacity="0.18" stroke={ink} strokeWidth="1.9" />
            <path d="M43 99 H317 V121 H43 Z" fill="none" stroke={muted} strokeWidth="0.8" />
          </g>

          {/* Crisp high-contrast formula typography rendered outside displacement filter for mobile clarity */}
          <g>
            <text x="88" y="14.5" textAnchor="middle" fill={ink} fontSize="10.4" fontFamily="var(--font-mono)" fontWeight="700">
              SERIES: R = R1 + R2
            </text>
            <text x="58" y="34" textAnchor="middle" fill={ink} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">R1</text>
            <text x="118" y="34" textAnchor="middle" fill={ink} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">R2</text>
            <text x="88" y="81.5" textAnchor="middle" fill={ink} fontSize="9" fontFamily="var(--font-mono)" fontWeight="700">SAME CURRENT</text>

            <text x="268" y="14.5" textAnchor="middle" fill={ink} fontSize="10.2" fontFamily="var(--font-mono)" fontWeight="700">
              {difficulty === 'junior' ? 'PARALLEL: R = R ÷ 2' : 'PARALLEL: (R1×R2)/(R1+R2)'}
            </text>
            <text x="268" y="29" textAnchor="middle" fill={ink} fontSize="9.4" fontFamily="var(--font-mono)" fontWeight="700">R1</text>
            <text x="268" y="87" textAnchor="middle" fill={ink} fontSize="9.4" fontFamily="var(--font-mono)" fontWeight="700">R2</text>

            <text x="180" y="114" textAnchor="middle" fill={ink} fontSize="11.8" fontFamily="var(--font-mono)" fontWeight="700">
              OHM’S LAW:  I = V ÷ R_total
            </text>
          </g>
        </svg>
      );

    /* NOTE 2B: Analog Calibration Dial Sketch with Highlighted Target Sector */
    case 'safe_current': {
      const targetA = physicsRun.fuse.targetCurrent;
      const targetText = `${targetA.toFixed(1)} A`;
      const angleRad = (((targetA / 12) * 90 - 45 - 90) * Math.PI) / 180;
      const tipX = 180 + Math.cos(angleRad) * 74;
      const tipY = 98 + Math.sin(angleRad) * 74;
      return (
        <svg viewBox="0 0 360 116" className="clue-diagram-svg" role="img" aria-label={`Safe target current ${targetText}`}>
          {sharedDefs}
          <g filter={`url(#${inkFilterId})`}>
            <path d="M74 96 A106 106 0 0 1 286 96" fill="none" stroke={ink} strokeWidth="2.4" />
            <path d="M84 96 A96 96 0 0 1 276 96" fill="none" stroke={muted} strokeWidth="1" strokeDasharray="3 3" />
            {[0, 3, 6, 9, 12].map((v) => {
              const r = (((v / 12) * 90 - 45 - 90) * Math.PI) / 180;
              return (
                <line
                  key={v}
                  x1={180 + Math.cos(r) * 96}
                  y1={96 + Math.sin(r) * 96}
                  x2={180 + Math.cos(r) * 107}
                  y2={96 + Math.sin(r) * 107}
                  stroke={ink}
                  strokeWidth="1.8"
                />
              );
            })}
            <line x1="180" y1="98" x2={tipX} y2={tipY} stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="180" cy="98" r="5.5" fill={ink} />
            <text x="66" y="110" fill={muted} fontSize="9.5" fontFamily="var(--font-mono)">0 A</text>
            <text x="180" y="13" textAnchor="middle" fill={muted} fontSize="9.5" fontFamily="var(--font-mono)">6 A</text>
            <text x="294" y="110" textAnchor="end" fill={muted} fontSize="9.5" fontFamily="var(--font-mono)">12 A</text>
            <rect x="112" y="54" width="136" height="27" fill={accent} fillOpacity="0.2" stroke={ink} strokeWidth="1.7" />
            <text x="180" y="71.5" textAnchor="middle" fill={ink} fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">
              TARGET: {targetText}
            </text>
          </g>
        </svg>
      );
    }

    /* NOTE 2C (Senior): Unequal Parallel ANSI Resistor Formula */
    case 'senior_parallel':
      return (
        <svg viewBox="0 0 360 118" className="clue-diagram-svg" role="img" aria-label="Unequal parallel ANSI resistors formula">
          {sharedDefs}
          <g filter={`url(#${inkFilterId})`}>
            <path
              d={`M 20 48 H 56 M 56 26 V 70 M 56 26 H 96 ${resistorZigzag(120, 26)} H 184 M 56 70 H 96 ${resistorZigzag(120, 70)} H 184 M 184 26 V 70 M 184 48 H 216`}
              fill="none"
              stroke={ink}
              strokeWidth="2.35"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle cx="56" cy="48" r="3" fill={ink} />
            <circle cx="184" cy="48" r="3" fill={ink} />
            <line x1="238" y1="48" x2="338" y2="48" stroke={ink} strokeWidth="2.3" />
          </g>
          {/* Crisp high-contrast formula labels */}
          <g>
            <text x="120" y="15" textAnchor="middle" fill={ink} fontSize="10.4" fontFamily="var(--font-mono)" fontWeight="700">R1 = 6 Ω</text>
            <text x="120" y="88" textAnchor="middle" fill={ink} fontSize="10.4" fontFamily="var(--font-mono)" fontWeight="700">R2 = 3 Ω</text>
            <text x="288" y="40" textAnchor="middle" fill={ink} fontSize="12.2" fontFamily="var(--font-mono)" fontWeight="700">R1 × R2</text>
            <text x="288" y="66" textAnchor="middle" fill={ink} fontSize="12.2" fontFamily="var(--font-mono)" fontWeight="700">R1 + R2</text>
            <text x="180" y="108" textAnchor="middle" fill={ink} fontSize="10.8" fontFamily="var(--font-mono)" fontWeight="700">
              EX: (6 × 3) ÷ (6 + 3) = 2.0 Ω
            </text>
          </g>
        </svg>
      );

    /* NOTE 3A: Mechanical Torque Drafting Schematic (Fulcrum Pin, Dimension Arrows dL/dR, Force Vectors, Hatched Masses) */
    case 'torque_rule':
      return (
        <svg viewBox="0 0 360 126" className="clue-diagram-svg" role="img" aria-label="Mechanical torque lever equilibrium drafting schematic">
          {sharedDefs}
          <g filter={`url(#${inkFilterId})`}>
            {/* Dimension extension lines & double-headed arrows for d_L and d_R */}
            <path d="M92 14 V38 M180 14 V38 M268 14 V38" stroke={muted} strokeWidth="1" strokeDasharray="2 2" />
            <path d="M95 20 H177 M101 17 L95 20 L101 23 M171 17 L177 20 L171 23" fill="none" stroke={ink} strokeWidth="1.3" />
            <text x="136" y="15" textAnchor="middle" fill={ink} fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="700">d_L</text>
            <path d="M183 20 H265 M189 17 L183 20 L189 23 M259 17 L265 20 L259 23" fill="none" stroke={ink} strokeWidth="1.3" />
            <text x="224" y="15" textAnchor="middle" fill={ink} fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="700">d_R</text>

            {/* Forged steel lever beam with notch ticks */}
            <rect x="34" y="41" width="292" height="8" fill={`url(#${hatchId})`} stroke={ink} strokeWidth="1.8" />
            {[-3, -2, -1, 1, 2, 3].map((n) => {
              const nx = 180 + n * 44;
              return (
                <g key={n}>
                  <line x1={nx} y1="38" x2={nx} y2="51" stroke={ink} strokeWidth="1.8" />
                  <text x={nx} y="34" textAnchor="middle" fill={muted} fontSize="8.8" fontFamily="var(--font-mono)">
                    {Math.abs(n)}
                  </text>
                </g>
              );
            })}

            {/* Pin-joint fulcrum triangle with ground hatching */}
            <polygon points="180,49 164,82 196,82" fill="none" stroke={ink} strokeWidth="2" />
            <circle cx="180" cy="45" r="4.2" fill={ink} />
            <line x1="154" y1="82" x2="206" y2="82" stroke={ink} strokeWidth="1.8" />
            <path d="M158 82 L153 88 M168 82 L163 88 M178 82 L173 88 M188 82 L183 88 M198 82 L193 88" stroke={muted} strokeWidth="1.2" />

            {/* Left hanging cast-iron mass mL + downward gravity force vector */}
            <line x1="92" y1="49" x2="92" y2="58" stroke={ink} strokeWidth="1.8" />
            <circle cx="92" cy="59" r="3" fill="none" stroke={ink} strokeWidth="1.4" />
            <path d="M77 62 H107 L111 85 H73 Z" fill={`url(#${hatchId})`} stroke={ink} strokeWidth="1.8" />
            <text x="92" y="77.5" textAnchor="middle" fill={ink} fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="700">mL</text>
            <path d="M92 85 V97 M88.5 93 L92 97 L95.5 93" fill="none" stroke={ink} strokeWidth="1.6" />

            {/* Right hanging cast-iron mass mR + downward gravity force vector */}
            <line x1="268" y1="49" x2="268" y2="58" stroke={ink} strokeWidth="1.8" />
            <circle cx="268" cy="59" r="3" fill="none" stroke={ink} strokeWidth="1.4" />
            <path d="M253 62 H283 L287 85 H249 Z" fill={`url(#${hatchId})`} stroke={ink} strokeWidth="1.8" />
            <text x="268" y="77.5" textAnchor="middle" fill={ink} fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="700">mR</text>
            <path d="M268 85 V97 M264.5 93 L268 97 L271.5 93" fill="none" stroke={ink} strokeWidth="1.6" />

            {/* Equilibrium formula footer */}
            <text x="180" y="117" textAnchor="middle" fill={ink} fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700">
              Σ(m × d)_LEFT  =  Σ(m × d)_RIGHT
            </text>
          </g>
        </svg>
      );

    /* NOTE 3B: Blueprint Counterweight Mass Table (Senior) / Beam Spacing Drawing (Junior) */
    case 'weight_blueprint': {
      const tbl = physicsRun.counterweight.stampTable;
      if (difficulty === 'senior') {
        return (
          <svg viewBox="0 0 360 116" className="clue-diagram-svg" role="img" aria-label="Stamped weight mass conversion blueprint table">
            {sharedDefs}
            <rect x="14" y="10" width="332" height="96" fill="none" stroke={ink} strokeWidth="1.8" />
            <rect x="17" y="13" width="326" height="90" fill="none" stroke={muted} strokeWidth="0.7" />
            <line x1="14" y1="38" x2="346" y2="38" stroke={ink} strokeWidth="1.4" />
            <line x1="125" y1="10" x2="125" y2="106" stroke={muted} strokeWidth="1.2" />
            <line x1="235" y1="10" x2="235" y2="106" stroke={muted} strokeWidth="1.2" />
            <text x="70" y="29" textAnchor="middle" fill={ink} fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">MK-I</text>
            <text x="180" y="29" textAnchor="middle" fill={ink} fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">MK-II</text>
            <text x="290" y="29" textAnchor="middle" fill={ink} fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="700">MK-III</text>
            <text x="70" y="74" textAnchor="middle" fill={ink} fontSize="18" fontFamily="var(--font-mono)" fontWeight="700">
              {tbl['MK-I']} kg
            </text>
            <text x="180" y="74" textAnchor="middle" fill={ink} fontSize="18" fontFamily="var(--font-mono)" fontWeight="700">
              {tbl['MK-II']} kg
            </text>
            <text x="290" y="74" textAnchor="middle" fill={ink} fontSize="18" fontFamily="var(--font-mono)" fontWeight="700">
              {tbl['MK-III']} kg
            </text>
            <text x="180" y="97" textAnchor="middle" fill={muted} fontSize="8.2" fontFamily="var(--font-mono)" letterSpacing="0.06em">
              SECTOR B4-01 STAMPED COUNTERWEIGHT SPECIFICATION
            </text>
          </svg>
        );
      }
      return (
        <svg viewBox="0 0 360 112" className="clue-diagram-svg" role="img" aria-label="Airlock counterweight notch spacing schematic">
          {sharedDefs}
          <g filter={`url(#${inkFilterId})`}>
            <rect x="28" y="44" width="304" height="7" fill={`url(#${hatchId})`} stroke={ink} strokeWidth="1.8" />
            <polygon points="180,51 164,82 196,82" fill="none" stroke={ink} strokeWidth="2" />
            <circle cx="180" cy="47.5" r="3.8" fill={ink} />
            {[-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6].map((n) => {
              const x = 180 + n * 23;
              return (
                <g key={n}>
                  <line x1={x} y1="41" x2={x} y2="54" stroke={ink} strokeWidth="1.6" />
                  <text x={x} y="34" textAnchor="middle" fill={muted} fontSize="8.5" fontFamily="var(--font-mono)">
                    {Math.abs(n)}
                  </text>
                </g>
              );
            })}
            <text x="180" y="102" textAnchor="middle" fill={ink} fontSize="10" fontFamily="var(--font-mono)" fontWeight="700">
              CENTER ALIGNMENT PIN AT 0 TO RELEASE BOLT
            </text>
          </g>
        </svg>
      );
    }
  }
}
