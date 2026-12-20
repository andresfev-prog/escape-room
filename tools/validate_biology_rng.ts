import {
  evaluateOsmosisMixture,
  generateBiologyRunConfig,
} from '../src/cases/biology-outbreak/rngGenerator.ts';
import type { Difficulty } from '../src/cases/types.ts';

function makeSeed(i: number, prefix: string): string {
  return `${prefix}${String(i).padStart(3, '0')}X`;
}

export function validateBiologySuite(difficulty: Difficulty, count: number): void {
  for (let i = 0; i < count; i++) {
    const seed = makeSeed(i, difficulty === 'junior' ? 'BJR' : 'BSR');
    const cfg = generateBiologyRunConfig(seed, difficulty);

    // 1. Validate Osmosis Cell Stabilizer (integer tenths, zero 0.9% single vials, unique clean solution, Senior contamination trap)
    const osm = cfg.osmosis;
    if (osm.vials.length !== 5) {
      throw new Error(`[${seed}] Osmosis must have 5 vials, got ${osm.vials.length}`);
    }
    const concs = new Set<number>();
    for (const v of osm.vials) {
      if (!Number.isInteger(v.concTenths)) {
        throw new Error(`[${seed}] Vial ${v.id} concTenths is not an exact integer tenth`);
      }
      if (v.concTenths === 9) {
        throw new Error(`[${seed}] Vial ${v.id} is 0.9% NaCl (forbidden single-vial isotonic)`);
      }
      if (concs.has(v.concTenths)) {
        throw new Error(`[${seed}] Duplicate vial concentration ${v.concTenths}`);
      }
      concs.add(v.concTenths);
    }

    const solA = osm.vials.find((v) => v.id === osm.solutionPairIds[0]);
    const solB = osm.vials.find((v) => v.id === osm.solutionPairIds[1]);
    if (!solA || !solB || solA.id === solB.id) {
      throw new Error(`[${seed}] Invalid Osmosis solutionPairIds`);
    }
    const solEval = evaluateOsmosisMixture(solA, solB, osm.mixMode);
    if (!solEval.exactIsotonic || solEval.contaminated) {
      throw new Error(`[${seed}] Osmosis solution pair failed exact isotonic or is contaminated`);
    }

    // Count all clean valid pairs & contaminated trap pairs across all ordered distinct pairs
    let cleanSolutions = 0;
    let trapSolutions = 0;
    for (const a of osm.vials) {
      for (const b of osm.vials) {
        if (a.id === b.id) continue;
        const ev = evaluateOsmosisMixture(a, b, osm.mixMode);
        if (!ev.exactIsotonic) continue;
        if (ev.contaminated) {
          trapSolutions += 1;
        } else {
          cleanSolutions += 1;
        }
      }
    }

    if (difficulty === 'junior') {
      // 1:1 is symmetric, so (A,B) and (B,A) => 2 ordered pairs = 1 unique unordered pair
      if (cleanSolutions !== 2) {
        throw new Error(`[${seed}] Junior Osmosis must have exactly 1 unique unordered pair (got ${cleanSolutions} ordered)`);
      }
      if (osm.vials.some((v) => v.contaminated)) {
        throw new Error(`[${seed}] Junior Osmosis must not have contaminated vials`);
      }
    } else {
      // Senior 20:10 is asymmetric => strictly 1 ordered clean solution + >=1 contaminated trap pair
      const contamCount = osm.vials.filter((v) => v.contaminated).length;
      if (contamCount !== 1 || !osm.contaminatedVialId || !osm.contaminatedTrapPairIds) {
        throw new Error(`[${seed}] Senior Osmosis must have exactly 1 contaminated vial & trap pair`);
      }
      if (cleanSolutions !== 1) {
        throw new Error(`[${seed}] Senior Osmosis must have strictly 1 clean ordered solution (got ${cleanSolutions})`);
      }
      if (trapSolutions < 1) {
        throw new Error(`[${seed}] Senior Osmosis missing contaminated 0.9% trap combination!`);
      }
    }

    // 2. Validate DNA Bio-Key Sequencer
    const dna = cfg.dna;
    if (dna.templateBases.length !== 6 || dna.targetSequence.length !== 6) {
      throw new Error(`[${seed}] DNA sequence must be length 6`);
    }
    if (dna.cartridges.length !== 8) {
      throw new Error(`[${seed}] DNA tray must have 8 cartridges`);
    }
    // Verify cartridges multiset covers targetSequence completely
    const available = dna.cartridges.map((c) => c.base);
    for (const req of dna.targetSequence) {
      const idx = available.indexOf(req);
      if (idx === -1) {
        throw new Error(`[${seed}] Missing required DNA cartridge for base ${req}`);
      }
      available.splice(idx, 1);
    }

    if (difficulty === 'junior') {
      if (dna.smudgedIndex === null || dna.smudgedBase === null) {
        throw new Error(`[${seed}] Junior DNA must specify smudgedIndex & smudgedBase`);
      }
      if (dna.screenTemplate[dna.smudgedIndex] !== '?') {
        throw new Error(`[${seed}] Junior screenTemplate missing '?' at smudgedIndex`);
      }
      const map: Record<string, string> = { A: 'T', T: 'A', C: 'G', G: 'C' };
      for (let k = 0; k < 6; k++) {
        if (map[dna.templateBases[k]] !== dna.targetSequence[k]) {
          throw new Error(`[${seed}] Junior DNA complement mismatch at ${k}`);
        }
      }
    } else {
      if (
        dna.mutatedCodonIndex === null ||
        dna.mutationSiteIndex === null ||
        !dna.targetPeptide ||
        dna.codonTable.length !== 4
      ) {
        throw new Error(`[${seed}] Senior DNA missing mutation or 4-codon table`);
      }
      if (!dna.targetSequence.includes('U')) {
        throw new Error(`[${seed}] Senior mRNA target must include at least one U (testing A->U)`);
      }
      if (dna.targetSequence.includes('T')) {
        throw new Error(`[${seed}] Senior mRNA target must NEVER include T`);
      }
      if (!dna.cartridges.some((c) => c.base === 'T')) {
        throw new Error(`[${seed}] Senior cartridge tray must include T distractor`);
      }
      const c1 = dna.targetSequence.slice(0, 3).join('');
      const c2 = dna.targetSequence.slice(3, 6).join('');
      const row1 = dna.codonTable.find((r) => r.codon === c1 && r.aminoAcid === dna.targetPeptide![0]);
      const row2 = dna.codonTable.find((r) => r.codon === c2 && r.aminoAcid === dna.targetPeptide![1]);
      if (!row1 || !row2) {
        throw new Error(`[${seed}] Senior mRNA target codons (${c1}, ${c2}) not matched in NOTE 2B table`);
      }
      // Verify 5 non-mutated positions match strict DNA->mRNA transcription, and mutationSiteIndex differs
      const toMrna: Record<string, string> = { A: 'U', T: 'A', C: 'G', G: 'C' };
      for (let k = 0; k < 6; k++) {
        const transcribed = toMrna[dna.templateBases[k]];
        if (k === dna.mutationSiteIndex) {
          if (transcribed === dna.targetSequence[k]) {
            throw new Error(`[${seed}] Mutation site ${k} is not actually mutated`);
          }
        } else if (transcribed !== dna.targetSequence[k]) {
          throw new Error(`[${seed}] Non-mutated DNA site ${k} transcription mismatch`);
        }
      }
    }

    // 3. Validate Antibiotic Bio-Seal Analyzer (Kirby-Bauer + Senior Anti-Size Trap)
    const abx = cfg.antibiotic;
    if (abx.antibiotics.length !== 4) {
      throw new Error(`[${seed}] Antibiotic panel must have 4 drugs`);
    }
    const effectiveDrugs = abx.antibiotics.filter((a) => a.effective);
    if (effectiveDrugs.length !== 2) {
      throw new Error(`[${seed}] Must have exactly 2 effective antibiotics, got ${effectiveDrugs.length}`);
    }
    if (difficulty === 'junior') {
      for (const drug of abx.antibiotics) {
        const expectedEff = drug.haloMm >= abx.juniorThresholdMm;
        if (drug.effective !== expectedEff) {
          throw new Error(`[${seed}] Junior antibiotic ${drug.code} (${drug.haloMm} mm) classification mismatch`);
        }
      }
    } else {
      const traps = abx.antibiotics.filter((a) => a.isSizeTrap);
      if (traps.length !== 1) {
        throw new Error(`[${seed}] Senior antibiotic panel must have exactly 1 size trap`);
      }
      const trap = traps[0];
      const maxValidHalo = Math.max(...effectiveDrugs.map((d) => d.haloMm));
      if (trap.haloMm <= maxValidHalo) {
        throw new Error(
          `[${seed}] Senior anti-size trap (${trap.code} ${trap.haloMm}mm) is NOT larger than valid halos (max ${maxValidHalo}mm)!`
        );
      }
      if (trap.haloMm >= trap.susceptibleMinMm || trap.effective) {
        throw new Error(`[${seed}] Senior anti-size trap ${trap.code} accidentally classifies as Susceptible!`);
      }
      for (const eff of effectiveDrugs) {
        if (eff.haloMm < eff.susceptibleMinMm || eff.category !== 'S') {
          throw new Error(`[${seed}] Senior effective drug ${eff.code} fails clinical breakpoint`);
        }
      }
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  validateBiologySuite('junior', 100);
  validateBiologySuite('senior', 100);
  console.log(
    'PASS (Biology): 100 Junior + 100 Senior seeds (200/200) verified (exact integer-tenths NaCl, Senior 20:10 contamination trap, mRNA 4-codon mutation, Kirby-Bauer anti-size trap).'
  );
}
