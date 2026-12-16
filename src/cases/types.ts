export type Difficulty = 'junior' | 'senior';
export type IntensityMode = 'horror' | 'soft';
export type CaseStatus = 'playable' | 'planned';

export interface SceneAssetPair {
  /** Path to optimized RGB image (.webp), or procedural placeholder key prefixed with "procedural:" */
  rgb: string;
  /** Path to 8-bit grayscale depth map (_depth.webp), or matching procedural key */
  depth: string;
  /** Aspect ratio of source image: '21:9' for panoramic rooms, '16:9' for close-ups/lobby */
  aspect: '21:9' | '16:9';
  /**
   * Zero-disparity convergence plane in [0..1].
   * Rooms use 0.45 (foreground pops slightly out); interactive close-ups use 0.50
   * so the interactive control face sits at zero disparity for crisp touch precision.
   */
  convergencePlane: number;
  /** Max stereo disparity in UV units when 3D: ON */
  maxStereoSeparation: number;
}

export interface NormalizedRect {
  /** Normalized x [0..1] across full scene width */
  x: number;
  /** Normalized y [0..1] across full scene height */
  y: number;
  /** Normalized width [0..1] */
  w: number;
  /** Normalized height [0..1] */
  h: number;
}

export interface RoomHotspot {
  id: string;
  kind: 'door' | 'puzzle' | 'clue' | 'inspect';
  /** Internal target id (roomId, puzzleId, or clueId) */
  targetId: string;
  /** Position in full panoramic UV coordinates [0..1] */
  rect: NormalizedRect;
  /** Optional arrow direction hint for idle-only directional indicator */
  directionHint?: 'left' | 'right' | 'center';
  /** Visible only in specific difficulty if set */
  difficultyOnly?: Difficulty;
}

export interface RoomDefinition {
  id: string;
  code: string;
  title: string;
  scene: SceneAssetPair;
  /** Initial horizontal pan [0..1], where 0.5 is center */
  initialPan: number;
  /** Connected rooms for ring navigation */
  exits: {
    left?: string;
    right?: string;
  };
  /** Whether the entity can stalk behind a window/door here */
  supportsStalking: boolean;
  hotspots: RoomHotspot[];
}

export interface PuzzleCalibration {
  breakerMaxSwitchesJunior: number;
  breakerMaxSwitchesSenior: number;
  fuseSlotCount: 2;
  includeCableResistance: false;
  counterweightLeftMassesJunior: 1;
  counterweightLeftMassesSenior: 2;
  includeFrictionOffset: false;
  includeObsoleteReport: false;
}

export interface ThreatBalanceConfig {
  /** Penalty deducted from 10:00 timer on Checkpoint Recovery */
  checkpointPenaltySec: Record<Difficulty, number>;
  /** Minimum cooldown in seconds after an attack to prevent chained deaths */
  attackCooldownSec: number;
  /** Seconds given to kill flashlight during Phase 2 Blackout Stalk */
  flashlightReactionSec: number;
  /** High-res jumpscare frame keys/paths (2-3 frames, no .webm video) */
  jumpscareFrames: SceneAssetPair[];
}

export interface CaseManifest {
  id: string;
  phase: 1 | 2 | 3;
  discipline: 'Physics' | 'Biology' | 'Chemistry';
  code: string;
  title: string;
  subtitle: string;
  status: CaseStatus;
  durationSec: number;
  startingRoomId: string;
  lobbyScene: SceneAssetPair;
  calibration: PuzzleCalibration;
  threat: ThreatBalanceConfig;
  rooms: RoomDefinition[];
}
