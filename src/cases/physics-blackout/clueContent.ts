import type { ClueDefinition, ClueVariantCopy } from '../types';
import type { PhysicsRunConfig } from './rngGenerator';

/**
 * Resolves authentic, concise, bunker-authentic clue copy synchronized 1:1 with the
 * active session's seeded PhysicsRunConfig. Zero dev/meta labels and zero redundant text
 * duplicating what is already printed in the SVG schematic.
 */
export function resolveClueCopy(
  clue: ClueDefinition,
  run: PhysicsRunConfig
): ClueVariantCopy {
  const isSenior = run.difficulty === 'senior';

  switch (clue.id) {
    case 'clue_1a_series_parallel':
      return isSenior
        ? {
            heading: 'BUS TOPOLOGY BRIEF',
            summary: 'Emergency generator distribution:',
            bullets: [
              'SERIES loop drops all power on one open fault.',
              'PARALLEL bus feeds each bay independently—keep faulted bays open.',
            ],
            callout: 'Verify bay assignments in the Archive Maintenance Log.',
          }
        : {
            heading: 'SERIES vs. PARALLEL',
            summary: 'How current behaves across wiring:',
            bullets: [
              'SERIES: one broken wire stops everything.',
              'PARALLEL: intact paths stay live around a cut wire.',
            ],
            callout: 'Close only the healthy parallel pump switches.',
          };

    case 'clue_1b_breaker_log': {
      const reqList = run.breaker.requiredIds.join(', ');
      const shortBay = run.breaker.shortIds[0] ?? 'S3';
      const trapBay = run.breaker.trapIds[0];

      return isSenior
        ? {
            heading: 'B4 BREAKER INSPECTION',
            summary: 'Sub-Level B4 · 6-Bay Distribution Log:',
            bullets: [
              `Required feeds: ${reqList}.`,
              `Faults: ${shortBay} (Ground Short) · ${trapBay ?? 'S5'} (Surge Trap).`,
            ],
            callout: 'Isolate faults and spare bus before pulling Master Lever.',
          }
        : {
            heading: 'B4 BREAKER INSPECTION',
            summary: 'Generator Bay · 4-Bay Panel Record:',
            bullets: [
              `Active cooling pumps: ${reqList}.`,
              `Damaged conduit on ${shortBay} — leave open.`,
            ],
            callout: 'Close both healthy pumps, then pull Master Lever.',
          };
    }

    case 'clue_2a_ohm_rules':
      return isSenior
        ? {
            heading: '2-SLOT OHM’S LAW SHEET',
            summary: 'High-load bench equations (ideal clips):',
            bullets: [
              'SERIES clips: R_total = R1 + R2',
              'CURRENT: I = Voltage (V) ÷ R_total (Ω)',
            ],
            callout: 'For unequal parallel resistors, check Archive Desk.',
          }
        : {
            heading: 'RESISTANCE & OHM’S LAW',
            summary: '2-slot fuse bench formulas:',
            bullets: [
              'SERIES (same path): R_total = R1 + R2',
              'PARALLEL (equal pair): R_total = R ÷ 2',
              'CURRENT: I = Voltage (V) ÷ R_total (Ω)',
            ],
            callout: 'Higher total resistance lowers the current.',
          };

    case 'clue_2b_safe_current': {
      const amps = `${run.fuse.targetCurrent.toFixed(1)} A`;
      return {
        heading: 'MAGNETIC LATCH RATING',
        summary: `Workshop Console Spec · Source ${run.fuse.sourceVoltage} V:`,
        bullets: [
          `Exact latch window: ${amps} on the ammeter.`,
          'Under rating: solenoid fails to engage. Over rating: fuse blows.',
        ],
        callout: 'Align the needle directly on the target arrow.',
      };
    }

    case 'clue_2c_senior_parallel':
      return {
        heading: 'UNEQUAL PARALLEL CLIPS',
        summary: 'Two different resistors in parallel:',
        bullets: [
          'Formula: R_total = (R1 × R2) ÷ (R1 + R2)',
          'Combined resistance is always lower than the smaller cartridge.',
        ],
        callout: 'Apply I = V ÷ R_total to hit the exact latch current.',
      };

    case 'clue_3a_torque_rule':
      return isSenior
        ? {
            heading: 'COUNTERWEIGHT BALANCE',
            summary: 'Airlock beam static equilibrium:',
            bullets: [
              'Torque = Mass (kg) × Notch (1 to 6).',
              'Two weights on one side? Sum each (Mass × Notch).',
            ],
            callout: 'Decode MK stamps on the Archive Blueprint.',
          }
        : {
            heading: 'LEVER BALANCE RULE',
            summary: 'How to level the blast door beam:',
            bullets: [
              'Torque = Mass (kg) × Notch Distance (1–6).',
              'Match Left Torque exactly on the right notches.',
            ],
            callout: 'Level beam centers the bolt indicator at 0.',
          };

    case 'clue_3b_weight_blueprint':
      return isSenior
        ? {
            heading: 'STAMPED WEIGHT SPECIFICATION',
            summary: 'Airlock B4-01 Counterweight Reference:',
            bullets: [],
            callout:
              'Sum Σ(mass × notch) for both riveted left weights, then balance the right arm and pull Release Bolt.',
          }
        : {
            heading: 'AIRLOCK LOCK SCHEMATIC',
            summary: 'Sector B4-01 Mechanical Interlock:',
            bullets: [
              'Notches 1–6 mark equal units from the central pivot.',
              'Hang one or more weights on the right arm until both sides match.',
            ],
            callout: 'Energize Breaker and Fuse Console first to unlock the tray.',
          };

    default:
      return isSenior ? clue.senior : clue.junior;
  }
}
