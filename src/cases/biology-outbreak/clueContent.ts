import type { ClueDefinition, ClueVariantCopy } from '../types';
import { formatConcPct, type BiologyRunConfig } from './rngGenerator';

/**
 * Resolves authentic bio-containment lab notes synchronized 1:1 with the active
 * seeded BiologyRunConfig. Notes are deliberately crossed across rooms to reward exploration:
 * - room1_airlock: NOTE 0A (C2 Breach Protocol)
 * - room2_wetlab:  NOTE 1A (Osmosis Guide) + NOTE 3B (Kirby-Bauer Breakpoints for Room 4)
 * - room3_genetics: NOTE 2A (DNA/mRNA Rules) + NOTE 1B (Buffer Inventory BUF-I..V for Room 2)
 * - room4_microlab: NOTE 3A (Halo Measurement Guide) + NOTE 2B (Smudged Base / 4-Codon Table for Room 3)
 */
export function resolveBiologyClueCopy(
  clue: ClueDefinition,
  run: BiologyRunConfig
): ClueVariantCopy {
  const isSenior = run.difficulty === 'senior';

  switch (clue.id) {
    case 'bio_clue_0a_breach_log':
      return {
        heading: 'C2 BREACH EMERGENCY PROTOCOL',
        summary: 'Bio-Containment Sector C2 — Mandatory Containment Order:',
        bullets: [
          'PPE FIRST: Equip Level-4 Biosuit from the Airlock cabinet before purging.',
          'STAGE 1 (Wet Lab) → Stabilize cell osmosis at 0.9% NaCl.',
          'STAGE 2 (Genetics) → Verify 6-base Bio-Key sequence.',
          'STAGE 3 (Micro Lab) → Synthesize C2 Neutralizing Canister, then activate HEPA Vent Purge.',
        ],
        callout: 'Retrieve reagent kits from each lab storage unit before operating consoles.',
      };

    case 'bio_clue_1a_osmosis_rules':
      return isSenior
        ? {
            heading: 'CELL OSMOSIS & WEIGHTED MIXING',
            summary: 'Red blood cells stay stable only in 0.9% NaCl (Isotonic):',
            bullets: [
              'Below 0.9% (Hypotonic): water enters → cell swells and bursts (lysis).',
              'Above 0.9% (Hypertonic): water leaves → cell shrivels (crenation).',
              'Well A holds 20 mL (2 parts); Well B holds 10 mL (1 part):',
              'C_mix = (2 × C_A + C_B) ÷ 3 — target exact 0.90% NaCl.',
            ],
            callout: 'Check Genetics Lab log (NOTE 1B) for BUF-I..V values & contamination flag.',
          }
        : {
            heading: 'OSMOSIS CELL STABILITY',
            summary: 'Cells need an exact 0.9% NaCl isotonic bath to survive:',
            bullets: [
              'Too low (< 0.9%): cell swells and bursts (Hypotonic).',
              'Too high (> 0.9%): cell shrinks and shrivels (Hypertonic).',
              'Equal 1:1 wells (15 mL + 15 mL): C_mix = (C_A + C_B) ÷ 2.',
            ],
            callout: 'Pick 2 refrigerator vials whose average equals 0.9% NaCl.',
          };

    case 'bio_clue_1b_buffer_log': {
      if (isSenior) {
        const contam = run.osmosis.vials.find((v) => v.contaminated);
        return {
          heading: 'WET LAB BUFFER INVENTORY',
          summary: 'Sector C2-02 Cold Storage — Coded Reagent Audit:',
          bullets: [
            `CONTAMINATION ALERT: ${contam?.code ?? 'BUF-X'} failed sterility — DO NOT USE.`,
            'Weighted formula for 20 mL (Well A) + 10 mL (Well B): (2 × C_A + C_B) ÷ 3 = 0.9%.',
          ],
          callout: 'Order matters: Well A receives twice the volume of Well B.',
        };
      }
      const solA = run.osmosis.vials.find((v) => v.id === run.osmosis.solutionPairIds[0]);
      const solB = run.osmosis.vials.find((v) => v.id === run.osmosis.solutionPairIds[1]);
      return {
        heading: 'WET LAB MIXING EXAMPLE',
        summary: 'Quick verification card for the 1:1 Cell Stabilizer:',
        bullets: [
          'Two equal volumes average directly: (A + B) ÷ 2 must equal 0.9%.',
          `Shortcut check: A + B must sum to 1.8% (e.g., ${solA ? formatConcPct(solA.concTenths) : '0.3%'} + ${solB ? formatConcPct(solB.concTenths) : '1.5%'} = 1.8% → 0.9%).`,
        ],
        callout: 'Collect the 5-vial rack from the Wet Lab refrigerator first.',
      };
    }

    case 'bio_clue_2a_dna_rules':
      return isSenior
        ? {
            heading: 'DNA → mRNA TRANSCRIPTION',
            summary: 'RNA uses Uracil (U) in place of Thymine (T):',
            bullets: [
              'Template DNA A → mRNA U   |   Template DNA T → mRNA A',
              'Template DNA C → mRNA G   |   Template DNA G → mRNA C',
              'One codon contains a point mutation — match the required amino acid using NOTE 2B.',
            ],
            callout: 'Ignore any Thymine (T) cartridge in the Cryo Drawer — mRNA has no T.',
          }
        : {
            heading: 'DNA BASE PAIRING RULES',
            summary: 'Match every template base to its complementary DNA partner:',
            bullets: [
              'Adenine (A) always pairs with Thymine (T).',
              'Cytosine (C) always pairs with Guanine (G).',
              'One template base on the screen is smudged (?) — recover it in NOTE 2B.',
            ],
            callout: 'Retrieve base cartridges from the Genetics Cryo Drawer first.',
          };

    case 'bio_clue_2b_codon_sheet':
      if (isSenior) {
        const mutCodonNum = (run.dna.mutatedCodonIndex ?? 0) + 1;
        const mutPosHuman = (run.dna.mutationSiteIndex ?? 0) + 1;
        return {
          heading: 'MINI mRNA CODON TABLE',
          summary: `C2 Bio-Key Target Peptide: ${run.dna.targetPeptide?.[0] ?? 'MET'} – ${run.dna.targetPeptide?.[1] ?? 'VAL'}`,
          bullets: [
            `Point mutation detected in Codon ${mutCodonNum} (slot #${mutPosHuman}).`,
            'Transcribe intact bases DNA → mRNA (A→U), and correct the mutated codon to match the target peptide.',
          ],
          callout: 'Every mRNA cartridge must come from {A, U, C, G}.',
        };
      }
      return {
        heading: 'RECOVERED DNA TEMPLATE',
        summary: 'Backup micro-film printout for Genetics Sequencer:',
        bullets: [
          `Smudged slot #${(run.dna.smudgedIndex ?? 1) + 1} reads: ${run.dna.smudgedBase ?? 'A'}.`,
          'Pair A ↔ T and C ↔ G across all 6 sequencer slots.',
        ],
        callout: 'Load cartridges from the Genetics Cryo Drawer, then press VERIFY.',
      };

    case 'bio_clue_3a_kirby_bauer':
      return isSenior
        ? {
            heading: 'KIRBY–BAUER DIFFUSION GUIDE',
            summary: 'Large halo diameter does NOT automatically mean Susceptible:',
            bullets: [
              'Heavy molecules diffuse slowly; light molecules diffuse rapidly through agar.',
              'Always compare each measured halo (mm) against THAT drug’s S / I / R cutoff in NOTE 3B.',
              'Load ONLY the 2 Susceptible (S) antibiotics to synthesize the C2 Canister.',
            ],
            callout: 'Collect the 4 antibiotic vials from the Micro Lab incubator first.',
          }
        : {
            heading: 'ANTIBIOTIC HALO TEST',
            summary: 'Clear rings (halos) show where bacteria cannot grow:',
            bullets: [
              'Measure each antibiotic ring diameter in millimeters (mm) on the Petri dish.',
              'Check the Wet Lab breakpoint card (NOTE 3B) for the effective threshold.',
              'Load the 2 effective vials into the top ports to synthesize the C2 Canister.',
            ],
            callout: 'Retrieve the 4 antibiotic vials from the Micro Lab incubator first.',
          };

    case 'bio_clue_3b_breakpoints':
      if (isSenior) {
        return {
          heading: 'CLINICAL BREAKPOINTS (CLSI)',
          summary: 'Strain C2 Disk Diffusion Cutoffs (Susceptible ≥ S):',
          bullets: [
            'Compare each Petri dish halo (mm) with its own drug row above.',
            'TRAP WARNING: Fast-diffusing drugs can form wide halos yet remain Intermediate (I)!',
          ],
          callout: 'Select ONLY the 2 antibiotics classified as Susceptible (S).',
        };
      }
      return {
        heading: 'STRAIN C2 HALO THRESHOLD',
        summary: 'Microbiology Bio-Seal Assay Criterion:',
        bullets: [
          `EFFECTIVE: Halo diameter ≥ ${run.antibiotic.juniorThresholdMm} mm.`,
          `INEFFECTIVE: Halo diameter < ${run.antibiotic.juniorThresholdMm} mm.`,
        ],
        callout: 'Load both effective vials (≥ 18 mm) into the Micro Lab Analyzer.',
      };

    default:
      return isSenior ? clue.senior : clue.junior;
  }
}
