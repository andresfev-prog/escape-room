import physicsManifest from './physics-blackout/manifest.json';
import biologyManifest from './biology-outbreak/manifest.json';
import chemistryManifest from './chemistry-sealed/manifest.json';
import type { CaseManifest } from './types';

export const CASE_REGISTRY: CaseManifest[] = [
  physicsManifest as CaseManifest,
  biologyManifest as CaseManifest,
  chemistryManifest as CaseManifest,
];

export function getCaseById(id: string): CaseManifest {
  return CASE_REGISTRY.find((c) => c.id === id) ?? CASE_REGISTRY[0];
}
