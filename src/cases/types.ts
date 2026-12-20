export type Difficulty = 'junior' | 'senior';
export type IntensityMode = 'horror' | 'soft';
export type CaseStatus = 'playable' | 'planned';
export type FitMode = 'cover' | 'contain';

export interface SceneAssetPair {
  /** Relative path to optimized RGB image (.webp), or procedural key prefixed with "procedural:" */
  rgb: string;
  /** Relative path to 8-bit grayscale depth map (_depth.webp), or matching procedural key */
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

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface RoomHotspot {
  id: string;
  kind: 'door' | 'puzzle' | 'clue' | 'inspect' | 'action';
  /** Accessible / subtle contextual label */
  label: string;
  /** Internal target id (roomId, puzzleId, clueId, or custom action id) */
  targetId: string;
  /** Position in full panoramic UV coordinates [0..1] */
  rect: NormalizedRect;
  /** Exact visual anchor for the subtle metallic silver glint */
  glintPoint: NormalizedPoint;
  /** Optional arrow direction hint for idle-only directional indicator */
  directionHint?: 'left' | 'right' | 'center';
  /** When transitioning through a door, set initial pan of destination room */
  arrivalPan?: number;
  /** Visible only in specific difficulty if set */
  difficultyOnly?: Difficulty;
}

export interface RoomDefinition {
  id: string;
  code: string;
  title: string;
  ambientHint: string;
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
  /** Optional normalized window bounds where the entity silhouette appears in Hito 4 */
  stalkWindowRect?: NormalizedRect;
  /** Optional CSS clip-path polygon matching perspective-angled glass window frames */
  stalkWindowClipPath?: string;
  hotspots: RoomHotspot[];
}

export interface MachineCloseupDefinition {
  id: string;
  roomId: string;
  code: string;
  title: string;
  subtitle: string;
  bottomHint: string;
  scene: SceneAssetPair;
}

export type CluePaperStyle = 'paper_torn' | 'blueprint' | 'logcard';

export type PhysicsClueDiagramKind =
  | 'series_parallel'
  | 'breaker_log'
  | 'ohm_rules'
  | 'safe_current'
  | 'senior_parallel'
  | 'torque_rule'
  | 'weight_blueprint';

export type BiologyClueDiagramKind =
  | 'bio_breach_protocol'
  | 'bio_osmosis_cells'
  | 'bio_buffer_log'
  | 'bio_dna_rules'
  | 'bio_codon_sheet'
  | 'bio_kirby_bauer'
  | 'bio_breakpoints';

export type ClueDiagramKind = PhysicsClueDiagramKind | BiologyClueDiagramKind;

export interface ClueVariantCopy {
  heading: string;
  summary: string;
  bullets: string[];
  callout: string;
}

export interface ClueDefinition {
  id: string;
  code: string;
  title: string;
  foundInRoomId: string;
  foundInLabel: string;
  paperStyle: CluePaperStyle;
  paperImage: string;
  diagram: ClueDiagramKind;
  difficultyOnly?: Difficulty;
  junior: ClueVariantCopy;
  senior: ClueVariantCopy;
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
  /** Transparent silhouette overlay for window stalking (Phase 1) */
  stalkSilhouetteImage?: string;
  /** Optional alternate pose silhouette for window stalking */
  stalkSilhouetteAltImage?: string;
  /** Transparent motion-blur pass overlay during flashlight-off event (Phase 2) */
  passShadowImage?: string;
}

export interface IntroBeatConfig {
  id: string;
  durationMs: number;
  sceneKey: 'lobby' | 'startingRoom' | 'custom';
  /** Optional dedicated 16:9 scene pair (e.g. intro_01..intro_03) */
  scene?: SceneAssetPair;
  /** Optional post-impact scene revealed after mid-beat doorSlamMs (e.g. sealed room1_airlock) */
  afterSlamSceneKey?: 'startingRoom';
  zoomFrom: number;
  zoomTo: number;
  zoomFocus: [number, number];
  captionHorror: string;
  captionSoft: string;
  cameraBob?: boolean;
  doorSlamImpact?: boolean;
  /** Milliseconds into this beat when the blast door slams shut and lights black out */
  doorSlamAtMs?: number;
}

export interface IntroSequenceConfig {
  skipUnlockMs: number;
  beats: IntroBeatConfig[];
  /** Optional shorter, enemy-free sequence used when Intensity === 'soft' */
  softBeats?: IntroBeatConfig[];
}

export interface CaseManifest {
  id: string;
  phase: 1 | 2 | 3;
  discipline: 'Physics' | 'Biology' | 'Chemistry';
  code: string;
  /** Short sector tag for Lobby/HUD/Defeat/Escape (e.g. "SUB-LEVEL B4", "BIO-CONTAINMENT C2") */
  sectorTag?: string;
  /** Compact unit code for top-left StaffResetHold (e.g. "UNIT-B4", "UNIT-C2") */
  unitTag?: string;
  /** Final puzzle ID that triggers immediate escape (undefined when escape requires an extra room action) */
  finalPuzzleId?: string;
  title: string;
  subtitle: string;
  status: CaseStatus;
  durationSec: number;
  startingRoomId: string;
  lobbyScene: SceneAssetPair;
  endingScene?: SceneAssetPair;
  /** Optional 2-shot ending sequence (e.g. Biology press button -> open door stairs) */
  endingSequenceScenes?: SceneAssetPair[];
  endingCaption?: string;
  intro?: IntroSequenceConfig;
  calibration?: PuzzleCalibration;
  threat: ThreatBalanceConfig;
  rooms: RoomDefinition[];
  closeups: MachineCloseupDefinition[];
  clues: ClueDefinition[];
}
