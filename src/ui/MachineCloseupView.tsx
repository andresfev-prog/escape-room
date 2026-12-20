import { useEffect, useState } from 'preact/hooks';
import type { MachineCloseupDefinition } from '../cases/types';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { toDuboisOverlayColor, DIEGETIC_PALETTE } from '../engine/renderer/duboisColor';
import { useGameStore } from '../engine/state/gameStore';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';
import { BreakerPanelView } from '../cases/physics-blackout/puzzles/BreakerPanelView';
import { FuseConsoleView } from '../cases/physics-blackout/puzzles/FuseConsoleView';
import { CounterweightLockView } from '../cases/physics-blackout/puzzles/CounterweightLockView';
import { OsmosisStabilizerView } from '../cases/biology-outbreak/puzzles/OsmosisStabilizerView';
import { DnaSequencerView } from '../cases/biology-outbreak/puzzles/DnaSequencerView';
import { AntibioticAnalyzerView } from '../cases/biology-outbreak/puzzles/AntibioticAnalyzerView';
import { VentPurgeConsoleView } from '../cases/biology-outbreak/puzzles/VentPurgeConsoleView';

interface MachineCloseupViewProps {
  closeup: MachineCloseupDefinition;
  flickerOverride?: number;
  warningShake?: number;
  threatStripMessage?: string | null;
  onStepBack: () => void;
  onOpenFieldNotes: () => void;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
  canFullscreen?: boolean;
}

/**
 * Diegetic Machine Close-up View:
 * Renders the real 16:9 close-up in `fitMode="contain"` (C0 = 0.50 zero-disparity
 * interactive control plane) and mounts the live SVG/Canvas machine for the active case
 * inside the pixel-locked .closeup-mount-layer.
 */
export function MachineCloseupView({
  closeup,
  flickerOverride,
  warningShake = 0,
  threatStripMessage = null,
  onStepBack,
  onOpenFieldNotes,
  onToggleFullscreen,
  isFullscreen = false,
  canFullscreen = false,
}: MachineCloseupViewProps) {
  const {
    selectedCaseId,
    difficulty,
    anaglyphEnabled,
    stereoScale,
    flashlightOn,
    debugCoords,
    collectedClueIds,
    collectedWeightIds,
    counterweightHudRevealed,
    physicsRun,
    biologyRun,
    solvedPuzzles,
    breakerSwitches,
    fuseMode,
    fuseSlots,
    counterweightPlacements,
    bioPpeEquipped,
    bioStorageCollected,
    bioOsmosisWells,
    bioDnaSlots,
    bioAntibioticPorts,
    bioCanisterSynthesized,
    bioCanisterDocked,
    bioVentPurged,
    threatPhase,
    toggleAnaglyph,
    toggleFlashlight,
    toggleBreakerSwitch,
    resetBreakerSwitches,
    setFuseMode,
    setFuseSlot,
    placeCounterweight,
    setBioOsmosisWell,
    setBioDnaSlot,
    clearBioDnaSlots,
    setBioAntibioticPort,
    dockBioCanister,
    completeBioVentPurge,
    markPuzzleSolved,
    recordNoise,
  } = useGameStore();

  const [statusLine, setStatusLine] = useState<string | null>(null);

  useEffect(() => {
    setStatusLine(null);
  }, [closeup.id]);

  const isPhysics = selectedCaseId === 'physics-blackout';
  const isBiology = selectedCaseId === 'biology-outbreak';
  const mountAccent = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const urgentKillLight = threatPhase === 'warning' && flashlightOn;
  const blackoutDark = !flashlightOn;
  const hasSeniorBlueprint = collectedClueIds.includes('clue_3b_weight_blueprint');
  const collectedWeightsCount = collectedWeightIds.length;
  const totalWeightsCount = physicsRun.counterweight.trayWeights.length;

  const defaultLine = (() => {
    // Phase 1 Physics messages (unchanged)
    if (isPhysics) {
      if (closeup.id === 'breaker_panel') {
        return solvedPuzzles.breaker_panel
          ? 'MAIN BUS ONLINE — Generator Bay power restored to Workshop.'
          : closeup.bottomHint;
      }
      if (closeup.id === 'fuse_console') {
        if (solvedPuzzles.fuse_console) {
          return 'MAGNETIC LATCH OPEN — Counterweight tray released in Primary Airlock.';
        }
        if (!solvedPuzzles.breaker_panel) {
          return 'NO POWER — Restore Main Breaker Panel in Generator Bay first.';
        }
        return closeup.bottomHint;
      }
      if (closeup.id === 'counterweight_lock') {
        if (solvedPuzzles.counterweight_lock) {
          return 'BLAST DOOR UNSEALED — Escape corridor open.';
        }
        if (difficulty === 'senior' && !hasSeniorBlueprint) {
          return 'Check Archive blueprint for MK-I/II/III mass values.';
        }
        if (!solvedPuzzles.fuse_console && collectedWeightsCount > 1) {
          return 'TRAY LOCKED — Energize Workshop Fuse Console to release weights.';
        }
        if (collectedWeightsCount < totalWeightsCount) {
          return `Additional counterweights missing (${collectedWeightsCount}/${totalWeightsCount}). Search the sub-level rooms.`;
        }
        if (!solvedPuzzles.fuse_console) {
          return 'TRAY LOCKED — Energize Workshop Fuse Console to release weights.';
        }
        return closeup.bottomHint;
      }
    }

    // Phase 2 Biology diegetic messages (empty tray + strict sequential order 1 -> 2 -> 3 + PPE check)
    if (isBiology) {
      if (closeup.id === 'osmosis_stabilizer') {
        if (solvedPuzzles.osmosis_stabilizer) {
          return 'STAGE 01 COMPLETE — Isotonic 0.90% NaCl locked. Proceed to Genetics Lab.';
        }
        if (!bioStorageCollected.wetlab) {
          return 'TRAY EMPTY — Collect the 5-vial rack from the Wet Lab refrigerator first.';
        }
        return closeup.bottomHint;
      }
      if (closeup.id === 'dna_sequencer') {
        if (solvedPuzzles.dna_sequencer) {
          return 'STAGE 02 COMPLETE — DNA Bio-Key verified. Microbiology Analyzer unlocked.';
        }
        if (!solvedPuzzles.osmosis_stabilizer) {
          return 'STAGE 01 LOCKED — Stabilize Cell Osmosis in Wet Lab before sequencing DNA.';
        }
        if (!bioStorageCollected.genetics) {
          return 'TRAY EMPTY — Retrieve base cartridges from the Genetics Cryogenic Drawer first.';
        }
        return closeup.bottomHint;
      }
      if (closeup.id === 'antibiotic_analyzer') {
        if (solvedPuzzles.antibiotic_analyzer) {
          return 'C2 NEUTRALIZING CANISTER SYNTHESIZED — Take it to the Airlock HEPA Console.';
        }
        if (!solvedPuzzles.dna_sequencer) {
          return 'STAGE 02 LOCKED — Verify DNA Bio-Key in Genetics Lab first.';
        }
        if (!bioStorageCollected.microlab) {
          return 'TRAY EMPTY — Collect the 4 antibiotic vials from the Micro Lab incubator first.';
        }
        return closeup.bottomHint;
      }
      if (closeup.id === 'vent_purge_console') {
        if (bioVentPurged) {
          return 'HEPA PURGE COMPLETE — Step back and press the green Airlock release button!';
        }
        if (!bioPpeEquipped) {
          return 'PPE MISSING — Equip Level-4 Biosuit from the Airlock cabinet before purging.';
        }
        if (!bioCanisterSynthesized) {
          return 'NO CANISTER — Complete Stages 1 → 2 → 3 to synthesize C2 Neutralizing Canister.';
        }
        if (!bioCanisterDocked) {
          return 'Tap the left HEPA bay to dock the C2 Neutralizing Canister.';
        }
        return 'C2 Canister docked & PPE sealed — pull VENT PURGE lever right!';
      }
    }

    return closeup.bottomHint;
  })();

  return (
    <div className="closeup-root" data-closeup-darkened={blackoutDark ? 'true' : 'false'}>
      <WebGL2AnaglyphCanvas
        scene={closeup.scene}
        fitMode="contain"
        anaglyphEnabled={anaglyphEnabled}
        stereoScale={stereoScale}
        flashlightOn={flashlightOn}
        ambientLevel={blackoutDark ? 0.025 : threatPhase === 'passing' ? 0.06 : 0.38}
        lightRadius={0.74}
        dustAmount={0.38}
        shakeIntensity={warningShake}
        flickerOverride={flickerOverride}
        pannable={false}
        interactiveLight={true}
        debugCoords={debugCoords}
      >
        <div
          className={`closeup-mount-layer ${debugCoords ? 'is-debug' : ''} ${blackoutDark ? 'is-darkened' : ''}`}
          style={{ '--mount-accent': mountAccent } as Record<string, string>}
          data-closeup-id={closeup.id}
        >
          {/* Phase 1 Physics Close-ups (untouched) */}
          {isPhysics && closeup.id === 'breaker_panel' && (
            <BreakerPanelView
              config={physicsRun.breaker}
              switches={breakerSwitches}
              solved={Boolean(solvedPuzzles.breaker_panel)}
              anaglyphEnabled={anaglyphEnabled}
              onToggleSwitch={toggleBreakerSwitch}
              onResetSwitches={resetBreakerSwitches}
              onSolve={() => markPuzzleSolved('breaker_panel')}
              onNoise={recordNoise}
              onStatusChange={setStatusLine}
            />
          )}

          {isPhysics && closeup.id === 'fuse_console' && (
            <FuseConsoleView
              config={physicsRun.fuse}
              powered={Boolean(solvedPuzzles.breaker_panel)}
              solved={Boolean(solvedPuzzles.fuse_console)}
              mode={fuseMode}
              slots={fuseSlots}
              anaglyphEnabled={anaglyphEnabled}
              onSetMode={setFuseMode}
              onSetSlot={setFuseSlot}
              onSolve={() => markPuzzleSolved('fuse_console')}
              onNoise={recordNoise}
              onStatusChange={setStatusLine}
            />
          )}

          {isPhysics && closeup.id === 'counterweight_lock' && (
            <CounterweightLockView
              config={physicsRun.counterweight}
              unlocked={Boolean(solvedPuzzles.fuse_console)}
              solved={Boolean(solvedPuzzles.counterweight_lock)}
              placements={counterweightPlacements}
              collectedWeightIds={collectedWeightIds}
              hasSeniorBlueprint={hasSeniorBlueprint}
              anaglyphEnabled={anaglyphEnabled}
              onPlaceWeight={placeCounterweight}
              onSolve={() => markPuzzleSolved('counterweight_lock')}
              onNoise={recordNoise}
              onStatusChange={setStatusLine}
            />
          )}

          {/* Phase 2 Biology Close-ups */}
          {isBiology && closeup.id === 'osmosis_stabilizer' && (
            <OsmosisStabilizerView
              config={biologyRun.osmosis}
              storageCollected={bioStorageCollected.wetlab}
              solved={Boolean(solvedPuzzles.osmosis_stabilizer)}
              wells={bioOsmosisWells}
              anaglyphEnabled={anaglyphEnabled}
              onSetWell={setBioOsmosisWell}
              onSolve={() => markPuzzleSolved('osmosis_stabilizer')}
              onNoise={recordNoise}
              onStatusChange={setStatusLine}
            />
          )}

          {isBiology && closeup.id === 'dna_sequencer' && (
            <DnaSequencerView
              config={biologyRun.dna}
              osmosisSolved={Boolean(solvedPuzzles.osmosis_stabilizer)}
              storageCollected={bioStorageCollected.genetics}
              solved={Boolean(solvedPuzzles.dna_sequencer)}
              slots={bioDnaSlots}
              anaglyphEnabled={anaglyphEnabled}
              onSetSlot={setBioDnaSlot}
              onClearSlots={clearBioDnaSlots}
              onSolve={() => markPuzzleSolved('dna_sequencer')}
              onNoise={recordNoise}
              onStatusChange={setStatusLine}
            />
          )}

          {isBiology && closeup.id === 'antibiotic_analyzer' && (
            <AntibioticAnalyzerView
              config={biologyRun.antibiotic}
              dnaSolved={Boolean(solvedPuzzles.dna_sequencer)}
              storageCollected={bioStorageCollected.microlab}
              solved={Boolean(solvedPuzzles.antibiotic_analyzer)}
              ports={bioAntibioticPorts}
              anaglyphEnabled={anaglyphEnabled}
              onSetPort={setBioAntibioticPort}
              onSolve={() => markPuzzleSolved('antibiotic_analyzer')}
              onNoise={recordNoise}
              onStatusChange={setStatusLine}
            />
          )}

          {isBiology && closeup.id === 'vent_purge_console' && (
            <VentPurgeConsoleView
              ppeEquipped={bioPpeEquipped}
              canisterSynthesized={bioCanisterSynthesized}
              canisterDocked={bioCanisterDocked}
              purged={bioVentPurged}
              anaglyphEnabled={anaglyphEnabled}
              onDockCanister={dockBioCanister}
              onCompletePurge={completeBioVentPurge}
              onStepBackAfterPurge={onStepBack}
              onNoise={recordNoise}
              onStatusChange={setStatusLine}
            />
          )}

          {debugCoords && (
            <div className="closeup-debug-badge">
              CONTAINED 16:9 MOUNT · C0={closeup.scene.convergencePlane.toFixed(2)} · {closeup.id}
            </div>
          )}
        </div>
      </WebGL2AnaglyphCanvas>

      {/* Deep blackout darkness veil when flashlight is turned off inside a machine close-up */}
      {blackoutDark && <div className="closeup-blackout-veil" aria-hidden="true" />}

      {/* Clean Close-up Top Bar: ← STEP BACK left, Field Notes + case-specific badges + toggles right */}
      <header className="closeup-hud-top">
        <button
          type="button"
          className="hud-btn hud-btn-back"
          onClick={() => {
            audioEngine.play('click_metal');
            onStepBack();
          }}
        >
          ← STEP BACK
        </button>

        <div className="closeup-title-chip">
          <span className="closeup-code">{closeup.code}</span>
          <strong>{closeup.title}</strong>
        </div>

        <div className="hud-cluster hud-right">
          {isPhysics && counterweightHudRevealed && (
            <span
              className={`hud-weights-chip ${collectedWeightsCount >= totalWeightsCount ? 'is-complete' : ''}`}
              data-hud-weights="true"
              aria-label={`Counterweights collected: ${collectedWeightsCount} of ${totalWeightsCount}`}
              title={`Counterweights collected (${collectedWeightsCount}/${totalWeightsCount})`}
            >
              <svg className="hud-weights-icon" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="3.6" r="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <path
                  d="M 4.4 6.2 H 11.6 L 13.4 13.8 H 2.6 Z"
                  fill="currentColor"
                  fillOpacity="0.22"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
              <span>
                {collectedWeightsCount}/{totalWeightsCount}
              </span>
            </span>
          )}

          {isBiology && bioPpeEquipped && (
            <span className="hud-bio-chip is-complete" data-hud-ppe="equipped" title="Level-4 PPE equipped">
              <span>PPE</span>
            </span>
          )}

          {isBiology && bioCanisterSynthesized && !bioVentPurged && (
            <span className="hud-bio-chip is-canister" data-hud-canister="ready" title="C2 Canister ready">
              <span>C2</span>
            </span>
          )}

          <button
            type="button"
            className="hud-btn is-lit"
            onClick={() => {
              audioEngine.play('paper_pickup');
              onOpenFieldNotes();
            }}
          >
            NOTES ({collectedClueIds.length})
          </button>
          <button
            type="button"
            className={`hud-btn ${flashlightOn ? 'is-lit' : ''} ${urgentKillLight ? 'is-urgent-action' : ''}`}
            aria-pressed={flashlightOn}
            data-hud-light="true"
            onClick={() => {
              audioEngine.play('flashlight_toggle');
              toggleFlashlight();
            }}
          >
            {urgentKillLight ? 'LIGHT OFF!' : 'LIGHT'}
          </button>
          <button
            type="button"
            className={`hud-btn ${anaglyphEnabled ? 'is-lit' : ''}`}
            aria-pressed={anaglyphEnabled}
            onClick={() => {
              audioEngine.play('click_metal');
              toggleAnaglyph();
            }}
          >
            3D: {anaglyphEnabled ? 'ON' : 'OFF'}
          </button>
          {canFullscreen && onToggleFullscreen && (
            <button
              type="button"
              className="hud-btn hud-btn-icon"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              onClick={onToggleFullscreen}
            >
              {isFullscreen ? '⤡' : '⤢'}
            </button>
          )}
        </div>
      </header>

      {/* Minimalist 1-line contextual strip (threat warning overrides when active) */}
      <footer
        className={`bottom-context-strip ${threatStripMessage ? 'is-threat-alert' : ''}`}
        aria-live="polite"
      >
        <span className="strip-sector">{threatStripMessage ? 'WARNING' : closeup.title}</span>
        <span className="strip-divider" aria-hidden="true">|</span>
        <span className="strip-hint">{threatStripMessage ?? statusLine ?? defaultLine}</span>
      </footer>
    </div>
  );
}
