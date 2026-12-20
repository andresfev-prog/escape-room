import {
  canMirrorLeftWeights,
  canSingleWeightSolve,
  computeTwoSlotResistance,
  generatePhysicsRunConfig,
} from '../src/cases/physics-blackout/rngGenerator.ts';
import type { Difficulty } from '../src/cases/types.ts';

function makeSeed(i: number, prefix: string): string {
  return `${prefix}${String(i).padStart(3, '0')}X`;
}

function validateSuite(difficulty: Difficulty, count: number): void {
  for (let i = 0; i < count; i++) {
    const seed = makeSeed(i, difficulty === 'junior' ? 'JR' : 'SR');
    const cfg = generatePhysicsRunConfig(seed, difficulty);

    // 1. Validate Breaker Panel
    const activeBays = cfg.breaker.bays.filter((b) => b.active);
    const expectedCount = difficulty === 'junior' ? 4 : 6;
    if (activeBays.length !== expectedCount) {
      throw new Error(`[${seed}] Breaker active count ${activeBays.length} !== ${expectedCount}`);
    }
    if (cfg.breaker.requiredIds.length < 2) {
      throw new Error(`[${seed}] Breaker requiredIds too small`);
    }
    if (cfg.breaker.shortIds.length !== 1) {
      throw new Error(`[${seed}] Breaker shortIds !== 1`);
    }
    if (difficulty === 'senior' && cfg.breaker.trapIds.length !== 1) {
      throw new Error(`[${seed}] Senior breaker trapIds !== 1`);
    }

    // 2. Validate Fuse Console (strictly 2 slots, exact target current achievable from tray)
    const { sourceVoltage, targetCurrent, tray } = cfg.fuse;
    if (tray.length !== 5) {
      throw new Error(`[${seed}] Fuse tray must have 5 cartridges`);
    }
    let fuseSolvable = false;
    for (let a = 0; a < tray.length; a++) {
      for (let b = a + 1; b < tray.length; b++) {
        for (const mode of ['series', 'parallel'] as const) {
          const req = computeTwoSlotResistance(tray[a].ohms, tray[b].ohms, mode);
          const current = sourceVoltage / req;
          if (Math.abs(current - targetCurrent) < 0.01) {
            fuseSolvable = true;
          }
        }
      }
    }
    if (!fuseSolvable) {
      throw new Error(`[${seed}] Fuse console has NO valid 2-slot solution!`);
    }

    // 3. Validate Counterweight Lock (Anti-Mirror in Senior + Initial Shelf Weight Cannot Solo-Solve)
    const cw = cfg.counterweight;
    const expectedLeft = difficulty === 'junior' ? 1 : 2;
    if (cw.leftWeights.length !== expectedLeft) {
      throw new Error(`[${seed}] Left mass count ${cw.leftWeights.length} !== ${expectedLeft}`);
    }
    const recomputedLeft = cw.leftWeights.reduce((acc, w) => acc + w.massKg * w.notch, 0);
    if (recomputedLeft !== cw.leftTorque) {
      throw new Error(`[${seed}] Left torque mismatch ${recomputedLeft} !== ${cw.leftTorque}`);
    }

    // 3a. Verify exactly 1 initial weight on shelf + N-1 weights placed in distinct sub-level rooms
    const shelfWeights = cw.trayWeights.filter((w) => w.startsOnShelf);
    const roomWeights = cw.trayWeights.filter((w) => !w.startsOnShelf);
    if (shelfWeights.length !== 1 || shelfWeights[0].id !== cw.initialWeightId) {
      throw new Error(`[${seed}] Must have exactly 1 initial shelf weight matching initialWeightId`);
    }
    if (roomWeights.length !== cw.trayWeights.length - 1) {
      throw new Error(`[${seed}] Missing room weight count mismatch`);
    }
    const roomSet = new Set<string>();
    for (const rw of roomWeights) {
      if (!rw.worldLocation) {
        throw new Error(`[${seed}] Room weight ${rw.id} missing worldLocation`);
      }
      if (roomSet.has(rw.worldLocation.roomId)) {
        throw new Error(`[${seed}] Duplicate room placement for weight ${rw.id}`);
      }
      roomSet.add(rw.worldLocation.roomId);
    }

    // 3b. Mandatory rule: initial shelf weight ALONE can NEVER balance leftTorque on any notch 1..6
    if (canSingleWeightSolve(shelfWeights[0].massKg, cw.leftTorque)) {
      throw new Error(
        `[${seed}] Initial shelf weight (${shelfWeights[0].massKg} kg) can solo-solve torque ${cw.leftTorque}!`
      );
    }

    // 3c. Mandatory Senior Anti-Mirror rule: tray cannot simply replicate left arm's stamp codes
    if (difficulty === 'senior' && canMirrorLeftWeights(cw.leftWeights, cw.trayWeights)) {
      throw new Error(
        `[${seed}] Senior counterweight allows trivial left-arm mirror!`
      );
    }

    // 3d. Verify reference solution hits exact torque using distinct notches & weights
    const usedNotches = new Set<number>();
    const usedIds = new Set<string>();
    let rightTorque = 0;
    for (const p of cw.referenceSolution) {
      if (p.notch < 1 || p.notch > 6 || usedNotches.has(p.notch)) {
        throw new Error(`[${seed}] Invalid or duplicate right notch ${p.notch}`);
      }
      if (usedIds.has(p.weightId)) {
        throw new Error(`[${seed}] Duplicate weight placed ${p.weightId}`);
      }
      const w = cw.trayWeights.find((tw) => tw.id === p.weightId);
      if (!w) throw new Error(`[${seed}] Solution references missing weight ${p.weightId}`);
      usedNotches.add(p.notch);
      usedIds.add(p.weightId);
      rightTorque += w.massKg * p.notch;
    }
    if (rightTorque !== cw.leftTorque) {
      throw new Error(`[${seed}] Right torque ${rightTorque} !== left torque ${cw.leftTorque}`);
    }
  }
}

import { validateBiologySuite } from './validate_biology_rng.ts';

validateSuite('junior', 100);
validateSuite('senior', 100);
console.log(
  'PASS [Physics]: 100 Junior + 100 Senior seeds (200/200) verified (anti-mirror + non-solo initial weight + room placements).'
);

validateBiologySuite('junior', 100);
validateBiologySuite('senior', 100);
console.log(
  'PASS [Biology]: 100 Junior + 100 Senior seeds (200/200) verified (integer-tenths NaCl, Senior 20:10 contamination trap, mRNA 4-codon mutation, Kirby-Bauer anti-size trap).'
);
console.log('ALL SUITES PASS: 400/400 seeds verified.');
