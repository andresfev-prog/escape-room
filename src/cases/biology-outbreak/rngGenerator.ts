import type { Difficulty } from '../types';

export type VialShapeKind = 'circle' | 'triangle' | 'square' | 'diamond' | 'hexagon';

export interface OsmosisVialSpec {
  id: string;
  /** Visible code on vial (Junior: e.g. "0.3% NaCl"; Senior: "BUF-I".."BUF-V") */
  displayLabel: string;
  /** Short serial code used in Senior Note 1B ("BUF-I".."BUF-V") or Junior ("V1".."V5") */
  code: string;
  /** Exact integer tenths of % NaCl (e.g. 9 = 0.9%, 15 = 1.5%). Never 9. */
  concTenths: number;
  /** True only for the 1 contaminated Senior vial flagged in NOTE 1B */
  contaminated: boolean;
  /** Geometric emblem (0 color dependency under red-cyan anaglyph glasses) */
  shape: VialShapeKind;
}

export interface OsmosisPuzzleConfig {
  difficulty: Difficulty;
  /** Exact target isotonic concentration in tenths of % NaCl (always 9 => 0.9%) */
  targetTenths: 9;
  /** Junior: 1:1 equal 15mL+15mL; Senior: 20mL (Well A) + 10mL (Well B) */
  mixMode: '1:1' | '20:10';
  wellVolumesMl: [number, number];
  /** True in Senior when vials show BUF-I..V codes instead of raw % */
  codedVials: boolean;
  vials: OsmosisVialSpec[];
  /** Exact clean solution [wellAId, wellBId] (order matters in Senior 20:10) */
  solutionPairIds: [string, string];
  /** Senior contaminated vial id (null in Junior) */
  contaminatedVialId: string | null;
  /** Senior trap pair [wellAId, wellBId] that hits 0.9% using the contaminated vial (null in Junior) */
  contaminatedTrapPairIds: [string, string] | null;
}

export type BaseLetter = 'A' | 'T' | 'C' | 'G' | 'U';

export interface DnaCartridgeSpec {
  id: string;
  base: BaseLetter;
  /** Distinct geometric notch count/mark for zero-color readability */
  notches: number;
}

export interface CodonTableRow {
  codon: string; // 3-letter mRNA codon (e.g. "AUG")
  aminoAcid: string; // 3-letter amino acid code (e.g. "MET")
  fullName: string; // e.g. "Methionine"
}

export interface DnaPuzzleConfig {
  difficulty: Difficulty;
  mode: 'dna_complement' | 'mrna_transcription';
  /** Full true 6-base DNA template before smudge (Junior) or damaged mutant DNA template (Senior) */
  templateBases: BaseLetter[];
  /** What the machine screen renders (Junior has '?' at smudgedIndex; Senior shows the damaged DNA template) */
  screenTemplate: Array<BaseLetter | '?'>;
  /** Junior only: index (1..4) smudged on screen and recovered in NOTE 2B */
  smudgedIndex: number | null;
  /** Junior only: the hidden base recovered in NOTE 2B */
  smudgedBase: BaseLetter | null;
  /** Senior only: which codon (0 or 1) has the point mutation */
  mutatedCodonIndex: 0 | 1 | null;
  /** Senior only: exact base index (0..5) mutated in templateBases */
  mutationSiteIndex: number | null;
  /** Senior only: required target amino acids for Codon 1 and Codon 2 */
  targetPeptide: [string, string] | null;
  /** Senior only: mini 4-codon reference table printed in NOTE 2B */
  codonTable: CodonTableRow[];
  /** Exact 6-base solution sequence (DNA complement in Junior, corrected mRNA in Senior) */
  targetSequence: BaseLetter[];
  /** 8 physical cartridges collected from Cryo Drawer (6 required + 2 distractors, shuffled) */
  cartridges: DnaCartridgeSpec[];
}

export type ClinicalCategory = 'S' | 'I' | 'R';

export interface AntibioticSpec {
  id: string;
  code: string; // e.g. "VAN", "GEN", "CIP"
  name: string; // e.g. "Vancomycin"
  /** Measured inhibition zone diameter in mm on Petri dish */
  haloMm: number;
  /** Clinical Susceptible breakpoint (>= susceptibleMinMm => S) */
  susceptibleMinMm: number;
  /** Clinical Resistant cutoff (<= resistantMaxMm => R) */
  resistantMaxMm: number;
  /** True classification */
  category: ClinicalCategory;
  /** True iff effective (Junior: >= 18 mm; Senior: category === 'S') */
  effective: boolean;
  /** True for Senior high-breakpoint trap with large halo that is NOT susceptible */
  isSizeTrap: boolean;
  /** Distinct geometric icon on vial and disc */
  shape: VialShapeKind;
}

export interface AntibioticPuzzleConfig {
  difficulty: Difficulty;
  /** Junior uses fixed 18 mm threshold; Senior uses per-drug breakpoints from NOTE 3B */
  juniorThresholdMm: number;
  antibiotics: AntibioticSpec[];
  /** Exact 2 effective antibiotic IDs required to synthesize C2 Neutralizing Canister */
  solutionIds: [string, string];
}

export interface BiologyRunConfig {
  seed: string;
  difficulty: Difficulty;
  osmosis: OsmosisPuzzleConfig;
  dna: DnaPuzzleConfig;
  antibiotic: AntibioticPuzzleConfig;
}

// ---------- Deterministic Seeded PRNG (FNV-1a + Mulberry32) ----------
function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seedStr: string): () => number {
  let a = hashSeed(seedStr) || 0x9e3779b9;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatConcPct(tenths: number): string {
  const sign = tenths < 0 ? '-' : '';
  const abs = Math.abs(Math.round(tenths));
  const whole = Math.floor(abs / 10);
  const frac = abs % 10;
  return `${sign}${whole}.${frac}%`;
}

/**
 * Exact integer-scaled mixture tonicity evaluator (no floating-point equality traps).
 * Returns exact resulting concentration in hundredths of % NaCl (90 => 0.90% isotonic)
 * plus exact isotonic boolean check.
 */
export function evaluateOsmosisMixture(
  vialA: OsmosisVialSpec,
  vialB: OsmosisVialSpec,
  mixMode: '1:1' | '20:10'
): {
  exactIsotonic: boolean;
  displayPct: string;
  tonicity: 'hypotonic' | 'isotonic' | 'hypertonic';
  contaminated: boolean;
} {
  const contaminated = vialA.contaminated || vialB.contaminated;
  if (mixMode === '1:1') {
    const sum = vialA.concTenths + vialB.concTenths;
    const exactIsotonic = sum === 18;
    const avgHundredths = sum * 5; // (sum / 2) * 10 = sum * 5 hundredths
    const tonicity = sum < 18 ? 'hypotonic' : sum > 18 ? 'hypertonic' : 'isotonic';
    return {
      exactIsotonic,
      displayPct: `${(avgHundredths / 100).toFixed(2)}%`,
      tonicity,
      contaminated,
    };
  }
  // Senior 20 mL (Well A) + 10 mL (Well B) => (2*cA + cB) / 3
  const weighted = 2 * vialA.concTenths + vialB.concTenths;
  const exactIsotonic = weighted === 27;
  const tonicity = weighted < 27 ? 'hypotonic' : weighted > 27 ? 'hypertonic' : 'isotonic';
  const pct = weighted / 30;
  return {
    exactIsotonic,
    displayPct: `${pct.toFixed(2)}%`,
    tonicity,
    contaminated,
  };
}

const VIAL_SHAPES: readonly VialShapeKind[] = ['circle', 'triangle', 'square', 'diamond', 'hexagon'];
const SENIOR_BUF_CODES = ['BUF-I', 'BUF-II', 'BUF-III', 'BUF-IV', 'BUF-V'] as const;

// ---------- Puzzle 1: Osmosis Cell Stabilizer ----------
function generateOsmosisConfig(difficulty: Difficulty, rng: () => number): OsmosisPuzzleConfig {
  if (difficulty === 'junior') {
    const solutionPairs: ReadonlyArray<[number, number]> = [
      [2, 16],
      [3, 15],
      [4, 14],
      [5, 13],
      [6, 12],
      [7, 11],
    ];
    const [solA, solB] = solutionPairs[Math.floor(rng() * solutionPairs.length)];
    const candidatePool = shuffle(
      [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18].filter(
        (c) => c !== solA && c !== solB
      ),
      rng
    );

    const distractors: number[] = [];
    for (const c of candidatePool) {
      // Ensure NO distractor forms another valid 1:1 isotonic pair (sum === 18) with any selected vial
      const existing = [solA, solB, ...distractors];
      if (existing.some((e) => e + c === 18)) continue;
      distractors.push(c);
      if (distractors.length === 3) break;
    }

    const ordered = shuffle([solA, solB, ...distractors], rng);
    const shapes = shuffle(VIAL_SHAPES, rng);
    const vials: OsmosisVialSpec[] = ordered.map((concTenths, idx) => ({
      id: `vial_${idx + 1}`,
      code: `V${idx + 1}`,
      displayLabel: `${formatConcPct(concTenths)} NaCl`,
      concTenths,
      contaminated: false,
      shape: shapes[idx],
    }));

    const idA = vials.find((v) => v.concTenths === solA)!.id;
    const idB = vials.find((v) => v.concTenths === solB)!.id;

    return {
      difficulty,
      targetTenths: 9,
      mixMode: '1:1',
      wellVolumesMl: [15, 15],
      codedVials: false,
      vials,
      solutionPairIds: [idA, idB],
      contaminatedVialId: null,
      contaminatedTrapPairIds: null,
    };
  }

  // Senior: 20 mL (Well A) + 10 mL (Well B) => 2*cA + cB = 27 (0.9% NaCl)
  // Pick 2 completely disjoint valid pairs: 1 clean unique solution + 1 contaminated trap pair
  const seniorPairs: ReadonlyArray<[number, number]> = [
    [4, 19],
    [5, 17],
    [6, 15],
    [7, 13],
    [8, 11],
    [10, 7],
    [11, 5],
    [12, 3],
    [13, 1],
  ];

  // Find all disjoint pairs (cleanA, cleanB) and (trapA, trapB) whose 4 concentrations are all distinct
  // and where clean vials cannot combine with trap's clean partner to form a second clean solution!
  const pairCombos: Array<{
    clean: [number, number];
    trap: [number, number];
    contamConc: number;
  }> = [];

  for (const clean of seniorPairs) {
    for (const trap of seniorPairs) {
      const vals = [clean[0], clean[1], trap[0], trap[1]];
      if (new Set(vals).size !== 4) continue;
      for (const contamSlot of [0, 1] as const) {
        const contamConc = trap[contamSlot];
        const partnerConc = trap[contamSlot === 0 ? 1 : 0];
        // Clean set is {clean[0], clean[1], partnerConc}: verify ONLY (clean[0], clean[1]) hits 2*a + b === 27
        const cleanSet = [clean[0], clean[1], partnerConc];
        let cleanSolutionCount = 0;
        for (const a of cleanSet) {
          for (const b of cleanSet) {
            if (a !== b && 2 * a + b === 27) cleanSolutionCount += 1;
          }
        }
        if (cleanSolutionCount === 1) {
          pairCombos.push({ clean: [clean[0], clean[1]], trap: [trap[0], trap[1]], contamConc });
        }
      }
    }
  }

  const picked = pairCombos[Math.floor(rng() * pairCombos.length)];
  const used4 = new Set([picked.clean[0], picked.clean[1], picked.trap[0], picked.trap[1]]);
  const clean3 = [
    picked.clean[0],
    picked.clean[1],
    picked.trap[0] === picked.contamConc ? picked.trap[1] : picked.trap[0],
  ];

  const extraPool = shuffle(
    [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].filter(
      (c) => !used4.has(c)
    ),
    rng
  );

  let extraConc = extraPool[0];
  for (const cand of extraPool) {
    const cleanWithExtra = [...clean3, cand];
    let cleanSolutions = 0;
    for (const a of cleanWithExtra) {
      for (const b of cleanWithExtra) {
        if (a !== b && 2 * a + b === 27) cleanSolutions += 1;
      }
    }
    if (cleanSolutions === 1) {
      extraConc = cand;
      break;
    }
  }

  const allFiveConcs = shuffle(
    [picked.clean[0], picked.clean[1], picked.trap[0], picked.trap[1], extraConc],
    rng
  );
  const shapes = shuffle(VIAL_SHAPES, rng);
  const vials: OsmosisVialSpec[] = allFiveConcs.map((concTenths, idx) => {
    const code = SENIOR_BUF_CODES[idx];
    return {
      id: `vial_${idx + 1}`,
      code,
      displayLabel: code,
      concTenths,
      contaminated: concTenths === picked.contamConc,
      shape: shapes[idx],
    };
  });

  const findId = (c: number) => vials.find((v) => v.concTenths === c)!.id;

  return {
    difficulty,
    targetTenths: 9,
    mixMode: '20:10',
    wellVolumesMl: [20, 10],
    codedVials: true,
    vials,
    solutionPairIds: [findId(picked.clean[0]), findId(picked.clean[1])],
    contaminatedVialId: findId(picked.contamConc),
    contaminatedTrapPairIds: [findId(picked.trap[0]), findId(picked.trap[1])],
  };
}

// ---------- Puzzle 2: DNA Bio-Key Sequencer ----------
const DNA_COMPLEMENT: Record<'A' | 'T' | 'C' | 'G', 'A' | 'T' | 'C' | 'G'> = {
  A: 'T',
  T: 'A',
  C: 'G',
  G: 'C',
};

const MRNA_TO_DNA_TEMPLATE: Record<'A' | 'U' | 'C' | 'G', 'A' | 'T' | 'C' | 'G'> = {
  A: 'T',
  U: 'A',
  C: 'G',
  G: 'C',
};

const DNA_TO_MRNA: Record<'A' | 'T' | 'C' | 'G', 'A' | 'U' | 'C' | 'G'> = {
  A: 'U',
  T: 'A',
  C: 'G',
  G: 'C',
};

const BASE_NOTCHES: Record<BaseLetter, number> = {
  A: 1,
  T: 2,
  U: 2,
  C: 3,
  G: 4,
};

// Authentic standard genetic code codons (distinct amino acids, each containing clear base contrast)
const SENIOR_CODON_POOL: readonly CodonTableRow[] = [
  { codon: 'AUG', aminoAcid: 'MET', fullName: 'Methionine' },
  { codon: 'GUC', aminoAcid: 'VAL', fullName: 'Valine' },
  { codon: 'UUC', aminoAcid: 'PHE', fullName: 'Phenylalanine' },
  { codon: 'UGG', aminoAcid: 'TRP', fullName: 'Tryptophan' },
  { codon: 'GAU', aminoAcid: 'ASP', fullName: 'Aspartate' },
  { codon: 'AAG', aminoAcid: 'LYS', fullName: 'Lysine' },
  { codon: 'CAC', aminoAcid: 'HIS', fullName: 'Histidine' },
  { codon: 'CAG', aminoAcid: 'GLN', fullName: 'Glutamine' },
  { codon: 'GGC', aminoAcid: 'GLY', fullName: 'Glycine' },
  { codon: 'ACC', aminoAcid: 'THR', fullName: 'Threonine' },
];

function generateDnaConfig(difficulty: Difficulty, rng: () => number): DnaPuzzleConfig {
  if (difficulty === 'junior') {
    const allBases: Array<'A' | 'T' | 'C' | 'G'> = ['A', 'T', 'C', 'G'];
    // Guarantee all 4 bases appear across 6 slots, no triple repeats
    let template: Array<'A' | 'T' | 'C' | 'G'> = ['A', 'T', 'C', 'G', 'A', 'C'];
    for (let attempt = 0; attempt < 40; attempt++) {
      const extra1 = allBases[Math.floor(rng() * 4)];
      const extra2 = allBases[Math.floor(rng() * 4)];
      const candidate = shuffle([...allBases, extra1, extra2], rng);
      let triple = false;
      for (let i = 0; i < 4; i++) {
        if (candidate[i] === candidate[i + 1] && candidate[i + 1] === candidate[i + 2]) {
          triple = true;
          break;
        }
      }
      if (!triple) {
        template = candidate;
        break;
      }
    }

    const smudgedIndex = 1 + Math.floor(rng() * 4); // positions 1..4 (human 2..5)
    const smudgedBase = template[smudgedIndex];
    const screenTemplate: Array<BaseLetter | '?'> = template.map((b, i) =>
      i === smudgedIndex ? '?' : b
    );
    const targetSequence: BaseLetter[] = template.map((b) => DNA_COMPLEMENT[b]);

    // 8 cartridges = exact 6 target bases + 2 distractor bases
    const d1 = allBases[Math.floor(rng() * 4)];
    const d2 = allBases[(allBases.indexOf(d1) + 1 + Math.floor(rng() * 3)) % 4];
    const cartBases = shuffle([...targetSequence, d1, d2], rng);
    const cartridges: DnaCartridgeSpec[] = cartBases.map((base, i) => ({
      id: `cart_${i + 1}`,
      base,
      notches: BASE_NOTCHES[base],
    }));

    return {
      difficulty,
      mode: 'dna_complement',
      templateBases: template,
      screenTemplate,
      smudgedIndex,
      smudgedBase,
      mutatedCodonIndex: null,
      mutationSiteIndex: null,
      targetPeptide: null,
      codonTable: [],
      targetSequence,
      cartridges,
    };
  }

  // Senior: DNA -> mRNA transcription (A -> U) + 1 point mutation resolved via 4-codon table in NOTE 2B
  const uCodons = SENIOR_CODON_POOL.filter((r) => r.codon.includes('U'));
  const shuffledU = shuffle(uCodons, rng);
  const firstCodon = shuffledU[0]; // Guarantees at least one 'U' in the 6-base mRNA target!
  const remainingPool = shuffle(
    SENIOR_CODON_POOL.filter((r) => r.codon !== firstCodon.codon),
    rng
  );
  const secondCodon = remainingPool[0];
  const distractors = remainingPool.slice(1, 3);
  const codonTable = shuffle([firstCodon, secondCodon, ...distractors], rng);

  const orderedTargets: [CodonTableRow, CodonTableRow] =
    rng() < 0.5 ? [firstCodon, secondCodon] : [secondCodon, firstCodon];

  const targetMrnaStr = `${orderedTargets[0].codon}${orderedTargets[1].codon}`;
  const targetSequence = targetMrnaStr.split('') as Array<'A' | 'U' | 'C' | 'G'>;
  const healthyTemplate = targetSequence.map((b) => MRNA_TO_DNA_TEMPLATE[b]);

  // Introduce 1 clean point mutation in either Codon 1 (0..2) or Codon 2 (3..5)
  const mutatedCodonIndex: 0 | 1 = rng() < 0.5 ? 0 : 1;
  const offset = mutatedCodonIndex * 3;
  const localPos = Math.floor(rng() * 3);
  const mutationSiteIndex = offset + localPos;
  const origDna = healthyTemplate[mutationSiteIndex];
  const altDnaChoices = (['A', 'T', 'C', 'G'] as const).filter((b) => {
    if (b === origDna) return false;
    // Ensure mutated mRNA codon does NOT match the target codon (trivial)
    const testMrna = targetSequence.slice(offset, offset + 3);
    testMrna[localPos] = DNA_TO_MRNA[b];
    return testMrna.join('') !== orderedTargets[mutatedCodonIndex].codon;
  });
  const mutatedDna = altDnaChoices[Math.floor(rng() * altDnaChoices.length)];
  const damagedTemplate = [...healthyTemplate];
  damagedTemplate[mutationSiteIndex] = mutatedDna;

  // 8 cartridges = exact 6 target mRNA bases + 1 'T' DNA-trap distractor + 1 extra mRNA distractor
  const mrnaPool: Array<'A' | 'U' | 'C' | 'G'> = ['A', 'U', 'C', 'G'];
  const extraMrna = mrnaPool[Math.floor(rng() * mrnaPool.length)];
  const cartBases = shuffle<BaseLetter>([...targetSequence, 'T', extraMrna], rng);
  const cartridges: DnaCartridgeSpec[] = cartBases.map((base, i) => ({
    id: `cart_${i + 1}`,
    base,
    notches: BASE_NOTCHES[base],
  }));

  return {
    difficulty,
    mode: 'mrna_transcription',
    templateBases: damagedTemplate,
    screenTemplate: damagedTemplate,
    smudgedIndex: null,
    smudgedBase: null,
    mutatedCodonIndex,
    mutationSiteIndex,
    targetPeptide: [orderedTargets[0].aminoAcid, orderedTargets[1].aminoAcid],
    codonTable,
    targetSequence,
    cartridges,
  };
}

// ---------- Puzzle 3: Antibiotic Bio-Seal Analyzer (Kirby-Bauer) ----------
interface DrugBreakpointTemplate {
  code: string;
  name: string;
  susceptibleMinMm: number;
  resistantMaxMm: number;
  tier: 'low_cutoff' | 'high_cutoff';
}

const CLINICAL_DRUG_POOL: readonly DrugBreakpointTemplate[] = [
  // Low diffusion-rate drugs (heavy molecules -> smaller halo is already Susceptible!)
  { code: 'VAN', name: 'Vancomycin', susceptibleMinMm: 15, resistantMaxMm: 12, tier: 'low_cutoff' },
  { code: 'GEN', name: 'Gentamicin', susceptibleMinMm: 15, resistantMaxMm: 12, tier: 'low_cutoff' },
  { code: 'DOX', name: 'Doxycycline', susceptibleMinMm: 16, resistantMaxMm: 12, tier: 'low_cutoff' },
  { code: 'AZM', name: 'Azithromycin', susceptibleMinMm: 18, resistantMaxMm: 13, tier: 'low_cutoff' },
  // High diffusion-rate drugs (fast diffusion -> even 20-23 mm halo is NOT Susceptible!)
  { code: 'CIP', name: 'Ciprofloxacin', susceptibleMinMm: 26, resistantMaxMm: 21, tier: 'high_cutoff' },
  { code: 'FEP', name: 'Cefepime', susceptibleMinMm: 25, resistantMaxMm: 18, tier: 'high_cutoff' },
  { code: 'AMP', name: 'Ampicillin', susceptibleMinMm: 24, resistantMaxMm: 17, tier: 'high_cutoff' },
  { code: 'ERY', name: 'Erythromycin', susceptibleMinMm: 23, resistantMaxMm: 13, tier: 'high_cutoff' },
];

const ANTIBIOTIC_SHAPES: readonly VialShapeKind[] = ['circle', 'triangle', 'square', 'diamond'];

function generateAntibioticConfig(difficulty: Difficulty, rng: () => number): AntibioticPuzzleConfig {
  const shapes = shuffle(ANTIBIOTIC_SHAPES, rng);

  if (difficulty === 'junior') {
    const picked = shuffle(CLINICAL_DRUG_POOL, rng).slice(0, 4);
    const effHalos = shuffle([19, 20, 21, 22, 23, 24, 25], rng).slice(0, 2);
    const failHalos = shuffle([8, 9, 10, 11, 12, 13, 14, 15], rng).slice(0, 2);

    const raw: Array<Omit<AntibioticSpec, 'id' | 'shape'>> = [
      {
        code: picked[0].code,
        name: picked[0].name,
        haloMm: effHalos[0],
        susceptibleMinMm: 18,
        resistantMaxMm: 17,
        category: 'S',
        effective: true,
        isSizeTrap: false,
      },
      {
        code: picked[1].code,
        name: picked[1].name,
        haloMm: effHalos[1],
        susceptibleMinMm: 18,
        resistantMaxMm: 17,
        category: 'S',
        effective: true,
        isSizeTrap: false,
      },
      {
        code: picked[2].code,
        name: picked[2].name,
        haloMm: failHalos[0],
        susceptibleMinMm: 18,
        resistantMaxMm: 17,
        category: 'R',
        effective: false,
        isSizeTrap: false,
      },
      {
        code: picked[3].code,
        name: picked[3].name,
        haloMm: failHalos[1],
        susceptibleMinMm: 18,
        resistantMaxMm: 17,
        category: 'R',
        effective: false,
        isSizeTrap: false,
      },
    ];

    const shuffled = shuffle(raw, rng);
    const antibiotics: AntibioticSpec[] = shuffled.map((item, idx) => ({
      ...item,
      id: `abx_${idx + 1}`,
      shape: shapes[idx],
    }));
    const sol = antibiotics.filter((a) => a.effective).map((a) => a.id);

    return {
      difficulty,
      juniorThresholdMm: 18,
      antibiotics,
      solutionIds: [sol[0], sol[1]],
    };
  }

  // Senior: Real Kirby-Bauer breakpoints + guaranteed Anti-Size Trap
  // 2 low-cutoff drugs are truly Susceptible (S), 1 high-cutoff drug has the LARGEST halo on the plate
  // yet still falls below its high susceptibleMinMm (Intermediate/Resistant trap!), plus 1 clearly Resistant drug.
  const lowDrugs = shuffle(
    CLINICAL_DRUG_POOL.filter((d) => d.tier === 'low_cutoff'),
    rng
  );
  const highDrugs = shuffle(
    CLINICAL_DRUG_POOL.filter((d) => d.tier === 'high_cutoff'),
    rng
  );

  const valid1 = lowDrugs[0];
  const valid2 = lowDrugs[1];
  const trapDrug = highDrugs[0];
  const resDrug = highDrugs[1];

  // Ensure both valid drugs hit Susceptible (S) with halo <= 20 mm so trapDrug (21..susceptibleMinMm-1) is strictly larger!
  const v1Halo = valid1.susceptibleMinMm + Math.floor(rng() * 3); // e.g. 15..17 or 18..20
  let v2Halo = valid2.susceptibleMinMm + Math.floor(rng() * 3);
  if (v2Halo === v1Halo) {
    v2Halo = valid2.susceptibleMinMm + ((v2Halo - valid2.susceptibleMinMm + 1) % 3);
  }

  // Trap halo strictly > highestValid AND strictly < trapDrug.susceptibleMinMm!
  // Let's guarantee trapDrug has susceptibleMinMm >= maxValidHalo + 2 (always true if valid halos <= 20 and trap >= 23)
  const safeV1 = Math.min(v1Halo, trapDrug.susceptibleMinMm - 3);
  const safeV2 = Math.min(
    v2Halo === safeV1 ? valid2.susceptibleMinMm + 1 : v2Halo,
    trapDrug.susceptibleMinMm - 2
  );
  // Make sure safeV1 >= valid1.susceptibleMinMm and safeV2 >= valid2.susceptibleMinMm
  const finalV1 = Math.max(valid1.susceptibleMinMm, safeV1);
  const finalV2 = Math.max(valid2.susceptibleMinMm, safeV2);
  const highestValid = Math.max(finalV1, finalV2);

  // Trap halo strictly bigger than BOTH valid drugs, yet strictly < trapDrug.susceptibleMinMm!
  const trapMin = Math.max(highestValid + 1, trapDrug.resistantMaxMm + 1);
  const trapMax = trapDrug.susceptibleMinMm - 1;
  const trapHalo =
    trapMin <= trapMax
      ? trapMin + Math.floor(rng() * (trapMax - trapMin + 1))
      : trapDrug.susceptibleMinMm - 1;
  const trapCat: ClinicalCategory = trapHalo <= trapDrug.resistantMaxMm ? 'R' : 'I';

  // Resistant 4th drug clearly <= resistantMaxMm
  const resHalo = Math.max(8, resDrug.resistantMaxMm - 2 - Math.floor(rng() * 4));

  const raw: Array<Omit<AntibioticSpec, 'id' | 'shape'>> = [
    {
      code: valid1.code,
      name: valid1.name,
      haloMm: finalV1,
      susceptibleMinMm: valid1.susceptibleMinMm,
      resistantMaxMm: valid1.resistantMaxMm,
      category: 'S',
      effective: true,
      isSizeTrap: false,
    },
    {
      code: valid2.code,
      name: valid2.name,
      haloMm: finalV2,
      susceptibleMinMm: valid2.susceptibleMinMm,
      resistantMaxMm: valid2.resistantMaxMm,
      category: 'S',
      effective: true,
      isSizeTrap: false,
    },
    {
      code: trapDrug.code,
      name: trapDrug.name,
      haloMm: trapHalo,
      susceptibleMinMm: trapDrug.susceptibleMinMm,
      resistantMaxMm: trapDrug.resistantMaxMm,
      category: trapCat,
      effective: false,
      isSizeTrap: true,
    },
    {
      code: resDrug.code,
      name: resDrug.name,
      haloMm: resHalo,
      susceptibleMinMm: resDrug.susceptibleMinMm,
      resistantMaxMm: resDrug.resistantMaxMm,
      category: 'R',
      effective: false,
      isSizeTrap: false,
    },
  ];

  const shuffled = shuffle(raw, rng);
  const antibiotics: AntibioticSpec[] = shuffled.map((item, idx) => ({
    ...item,
    id: `abx_${idx + 1}`,
    shape: shapes[idx],
  }));
  const sol = antibiotics.filter((a) => a.effective).map((a) => a.id);

  return {
    difficulty,
    juniorThresholdMm: 18,
    antibiotics,
    solutionIds: [sol[0], sol[1]],
  };
}

export function generateBiologyRunConfig(seed: string, difficulty: Difficulty): BiologyRunConfig {
  const rng = createPrng(`BIO::${seed}::${difficulty}`);
  return {
    seed,
    difficulty,
    osmosis: generateOsmosisConfig(difficulty, rng),
    dna: generateDnaConfig(difficulty, rng),
    antibiotic: generateAntibioticConfig(difficulty, rng),
  };
}
