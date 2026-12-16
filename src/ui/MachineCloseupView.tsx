import { useEffect, useState } from 'preact/hooks';
import type { MachineCloseupDefinition } from '../cases/types';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { toDuboisOverlayColor, DIEGETIC_PALETTE } from '../engine/renderer/duboisColor';
import { useGameStore } from '../engine/state/gameStore';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';
import { BreakerPanelView } from '../cases/physics-blackout/puzzles/BreakerPanelView';
import { FuseConsoleView } from '../cases/physics-blackout/puzzles/FuseConsoleView';
import { CounterweightLockView } from '../cases/physics-blackout/puzzles/CounterweightLockView';

interface MachineCloseupViewProps {
  closeup: MachineCloseupDefinition;
  onStepBack: () => void;
  onOpenFieldNotes: () => void;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
  canFullscreen?: boolean;
}

/**
 * Diegetic Machine Close-up View:
 * Renders the real 16:9 Google Flow close-up in `fitMode="contain"` (C0 = 0.50 zero-disparity
 * interactive control plane) and mounts the live SVG/Canvas interactive physics machine inside
 * the pixel-locked .closeup-mount-layer.
 */
export function MachineCloseupView({
  closeup,
  onStepBack,
  onOpenFieldNotes,
  onToggleFullscreen,
  isFullscreen = false,
  canFullscreen = false,
}: MachineCloseupViewProps) {
  const {
    anaglyphEnabled,
    stereoScale,
    flashlightOn,
    debugCoords,
    collectedClueIds,
    physicsRun,
    solvedPuzzles,
    breakerSwitches,
    fuseMode,
    fuseSlots,
    counterweightPlacements,
    toggleAnaglyph,
    toggleFlashlight,
    toggleBreakerSwitch,
    resetBreakerSwitches,
    setFuseMode,
    setFuseSlot,
    placeCounterweight,
    markPuzzleSolved,
    recordNoise,
  } = useGameStore();

  const [statusLine, setStatusLine] = useState<string | null>(null);

  useEffect(() => {
    setStatusLine(null);
  }, [closeup.id]);

  const mountAccent = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);

  const defaultLine = (() => {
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
      if (!solvedPuzzles.fuse_console) {
        return 'TRAY LOCKED — Energize Workshop Fuse Console to release weights.';
      }
      return closeup.bottomHint;
    }
    return closeup.bottomHint;
  })();

  return (
    <div className="closeup-root">
      <WebGL2AnaglyphCanvas
        scene={closeup.scene}
        fitMode="contain"
        anaglyphEnabled={anaglyphEnabled}
        stereoScale={stereoScale}
        flashlightOn={flashlightOn}
        ambientLevel={0.38}
        lightRadius={0.74}
        dustAmount={0.38}
        pannable={false}
        interactiveLight={true}
        debugCoords={debugCoords}
      >
        <div
          className={`closeup-mount-layer ${debugCoords ? 'is-debug' : ''}`}
          style={{ '--mount-accent': mountAccent } as Record<string, string>}
          data-closeup-id={closeup.id}
        >
          {closeup.id === 'breaker_panel' && (
            <BreakerPanelView
              config={physicsRun.breaker}
              switches={breakerSwitches}
              solved={solvedPuzzles.breaker_panel}
              anaglyphEnabled={anaglyphEnabled}
              onToggleSwitch={toggleBreakerSwitch}
              onResetSwitches={resetBreakerSwitches}
              onSolve={() => markPuzzleSolved('breaker_panel')}
              onNoise={recordNoise}
              onStatusChange={setStatusLine}
            />
          )}

          {closeup.id === 'fuse_console' && (
            <FuseConsoleView
              config={physicsRun.fuse}
              powered={solvedPuzzles.breaker_panel}
              solved={solvedPuzzles.fuse_console}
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

          {closeup.id === 'counterweight_lock' && (
            <CounterweightLockView
              config={physicsRun.counterweight}
              unlocked={solvedPuzzles.fuse_console}
              solved={solvedPuzzles.counterweight_lock}
              placements={counterweightPlacements}
              anaglyphEnabled={anaglyphEnabled}
              onPlaceWeight={placeCounterweight}
              onSolve={() => markPuzzleSolved('counterweight_lock')}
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

      {/* Clean Close-up Top Bar: ← STEP BACK left, Field Notes + toggles right */}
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
            className={`hud-btn ${flashlightOn ? 'is-lit' : ''}`}
            aria-pressed={flashlightOn}
            onClick={() => {
              audioEngine.play('flashlight_toggle');
              toggleFlashlight();
            }}
          >
            LIGHT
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

      {/* Minimalist 1-line contextual strip */}
      <footer className="bottom-context-strip" aria-live="polite">
        <span className="strip-sector">{closeup.title}</span>
        <span className="strip-divider" aria-hidden="true">|</span>
        <span className="strip-hint">{statusLine ?? defaultLine}</span>
      </footer>
    </div>
  );
}
