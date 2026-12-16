import type { MachineCloseupDefinition } from '../cases/types';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { toDuboisOverlayColor, DIEGETIC_PALETTE } from '../engine/renderer/duboisColor';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';

interface MachineCloseupViewProps {
  closeup: MachineCloseupDefinition;
  anaglyphEnabled: boolean;
  stereoScale: number;
  flashlightOn: boolean;
  debugCoords: boolean;
  collectedCount: number;
  onStepBack: () => void;
  onOpenFieldNotes: () => void;
  onToggleAnaglyph: () => void;
  onToggleFlashlight: () => void;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
  canFullscreen?: boolean;
}

/**
 * Diegetic Machine Close-up View (Hito 2 stub ready for Hito 3 interactive SVG/Canvas mounts):
 * Uses fitMode="contain" and convergencePlane C0=0.50 so the entire machine stays framed
 * without cropping on 16:9 PC, 16:10 Tablet, and 20:9 Mobile screens while keeping zero stereo
 * disparity across the front interactive plane.
 */
export function MachineCloseupView({
  closeup,
  anaglyphEnabled,
  stereoScale,
  flashlightOn,
  debugCoords,
  collectedCount,
  onStepBack,
  onOpenFieldNotes,
  onToggleAnaglyph,
  onToggleFlashlight,
  onToggleFullscreen,
  isFullscreen = false,
  canFullscreen = false,
}: MachineCloseupViewProps) {
  // Harmonize SVG/overlay outline stroke with Dubois when 3D: ON (Adjustment #2)
  const mountAccent = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);

  return (
    <div className="closeup-root">
      <WebGL2AnaglyphCanvas
        scene={closeup.scene}
        fitMode="contain"
        anaglyphEnabled={anaglyphEnabled}
        stereoScale={stereoScale}
        flashlightOn={flashlightOn}
        ambientLevel={0.34}
        lightRadius={0.68}
        dustAmount={0.45}
        pannable={false}
        interactiveLight={true}
        debugCoords={debugCoords}
      >
        {/* Pixel-locked interactive mount container synchronized 1:1 with the contained 16:9 image */}
        <div
          className={`closeup-mount-layer ${debugCoords ? 'is-debug' : ''}`}
          style={{ '--mount-accent': mountAccent } as Record<string, string>}
          data-closeup-id={closeup.id}
        >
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
            NOTES ({collectedCount})
          </button>
          <button
            type="button"
            className={`hud-btn ${flashlightOn ? 'is-lit' : ''}`}
            aria-pressed={flashlightOn}
            onClick={() => {
              audioEngine.play('flashlight_toggle');
              onToggleFlashlight();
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
              onToggleAnaglyph();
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

      {/* Minimalist 1-line diegetic strip */}
      <footer className="bottom-context-strip" aria-live="polite">
        <span className="strip-sector">{closeup.title}</span>
        <span className="strip-divider" aria-hidden="true">|</span>
        <span className="strip-hint">{closeup.bottomHint}</span>
      </footer>
    </div>
  );
}
