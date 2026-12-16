import {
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

    // 3. Validate Counterweight Lock
    const cw = cfg.counterweight;
    const expectedLeft = difficulty === 'junior' ? 1 : 2;
    if (cw.leftWeights.length !== expectedLeft) {
      throw new Error(`[${seed}] Left mass count ${cw.leftWeights.length} !== ${expectedLeft}`);
    }
    const recomputedLeft = cw.leftWeights.reduce((acc, w) => acc + w.massKg * w.notch, 0);
    if (recomputedLeft !== cw.leftTorque) {
      throw new Error(`[${seed}] Left torque mismatch ${recomputedLeft} !== ${cw.leftTorque}`);
    }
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

validateSuite('junior', 100);
validateSuite('senior', 100);
console.log('PASS: 100 Junior seeds + 100 Senior seeds (200/200) mathematically verified.');
