import { useEffect, useRef } from 'preact/hooks';
import { CASE_REGISTRY, getCaseById } from '../cases';
import type { SceneAssetPair } from '../cases/types';
import { useGameStore } from '../engine/state/gameStore';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';
import { useFullscreen } from './useFullscreen';

const CALIBRATION_GEAR_SCENE: SceneAssetPair = {
  rgb: 'procedural:calibration_gear',
  depth: 'procedural:calibration_gear',
  aspect: '16:9',
  convergencePlane: 0.48,
  maxStereoSeparation: 0.017,
};

/**
 * Minimalist Cinematic Title Screen (100dvh, zero vertical scroll on PC, Tablet, and 844x390 Mobile).
 * 3D Glasses Calibration, Stereo Depth Slider, Headphone Test, Seed, and 3-Case Selector live inside
 * the native <dialog> "3D & SETUP" modal so the main view stays uncluttered and atmospheric.
 */
export function MonitorLobby() {
  const {
    selectedCaseId,
    difficulty,
    intensity,
    anaglyphEnabled,
    stereoScale,
    runSeed,
    audioMuted,
    setupModalOpen: setupOpen,
    debugCoords,
    setSelectedCase,
    setDifficulty,
    setIntensity,
    toggleAnaglyph,
    setStereoScale,
    toggleAudioMuted,
    setSetupModalOpen: setSetupOpen,
    startRun,
  } = useGameStore();

  const { isFullscreen, canFullscreen, toggleFullscreen } = useFullscreen();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);

  const activeCase = getCaseById(selectedCaseId);

  // Guarantee total silence of room ambience / intro bed when sitting in MonitorLobby
  useEffect(() => {
    audioEngine.stopAmbient();
    audioEngine.stopIntroMusic(0.08);
    audioEngine.stopThreatCues();
  }, []);

  // Sync native <dialog> modal state cleanly (Esc / Android Back / light-dismiss safe)
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (setupOpen && !dlg.open) {
      dlg.showModal();
    } else if (!setupOpen && dlg.open) {
      dlg.close();
    }
  }, [setupOpen]);

  const handleStart = () => {
    audioEngine.unlock();
    audioEngine.setMuted(audioMuted);
    audioEngine.play('click_metal');
    startRun();
  };

  const handleAudioCheck = () => {
    audioEngine.unlock();
    audioEngine.setMuted(false);
    if (audioMuted) toggleAudioMuted();
    audioEngine.play('click_metal', -0.78);
    setTimeout(() => audioEngine.play('click_metal', 0.78), 240);
  };

  const isOutsideDialog = (e: PointerEvent, dlg: HTMLDialogElement) => {
    const r = dlg.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  return (
    <div className="title-lobby-root">
      {/* Live atmospheric 3D corridor backdrop (reframed upward so floor flashlight stays proportional) */}
      <div className="lobby-backdrop" aria-hidden="true">
        <WebGL2AnaglyphCanvas
          scene={activeCase.lobbyScene}
          fitMode="cover"
          anaglyphEnabled={anaglyphEnabled}
          stereoScale={stereoScale}
          flashlightOn={true}
          ambientLevel={0.36}
          lightRadius={0.72}
          dustAmount={0.78}
          zoom={1.18}
          zoomFocus={[0.5, 0.24]}
          pannable={false}
          interactiveLight={true}
        />
        <div className="title-vignette-scrim" />
      </div>

      {/* Top Corner Bar: Discreet Sector Tag (Left) + 3D & SETUP / FULLSCREEN (Right) */}
      <header className="title-top-bar">
        <div className="title-sector-tag">
          <span className="status-dot" aria-hidden="true" />
          <span>{activeCase.sectorTag ?? 'SUB-LEVEL B4'} // EXP-0{activeCase.phase}</span>
          {debugCoords && <span className="title-debug-pill">DEBUG COORDS</span>}
        </div>

        <div className="title-top-actions">
          <button
            type="button"
            className="btn-ghost title-setup-btn"
            onClick={() => {
              audioEngine.unlock();
              audioEngine.play('click_metal');
              setSetupOpen(true);
            }}
          >
            ⚙ 3D &amp; SETUP
          </button>

          {canFullscreen && (
            <button
              type="button"
              className="btn-ghost"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              {isFullscreen ? 'EXIT FULL' : 'FULLSCREEN'}
            </button>
          )}
        </div>
      </header>

      {/* Center-Bottom Hero Title & Quick Launch Dock (Zero Scroll inside 100dvh) */}
      <main className="title-hero-dock">
        <div className="title-wordmark">
          <h1>{activeCase.title.toUpperCase()}</h1>
          <p className="title-subtitle">
            {activeCase.discipline} Escape · 10:00 · 3D {anaglyphEnabled ? 'ON' : 'OFF'}
          </p>
        </div>

        <div className="title-controls-row">
          <div className="title-switch-pair" role="radiogroup" aria-label="Age Difficulty">
            <button
              type="button"
              role="radio"
              aria-checked={difficulty === 'junior'}
              className={`title-pill ${difficulty === 'junior' ? 'is-active' : ''}`}
              onClick={() => {
                audioEngine.unlock();
                audioEngine.play('click_metal');
                setDifficulty('junior');
              }}
            >
              JUNIOR (6–9)
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={difficulty === 'senior'}
              className={`title-pill ${difficulty === 'senior' ? 'is-active' : ''}`}
              onClick={() => {
                audioEngine.unlock();
                audioEngine.play('click_metal');
                setDifficulty('senior');
              }}
            >
              SENIOR (10–12)
            </button>
          </div>

          <div className="title-switch-pair" role="radiogroup" aria-label="Intensity Mode">
            <button
              type="button"
              role="radio"
              aria-checked={intensity === 'horror'}
              className={`title-pill ${intensity === 'horror' ? 'is-active' : ''}`}
              onClick={() => {
                audioEngine.unlock();
                audioEngine.play('click_metal');
                setIntensity('horror');
              }}
            >
              HORROR
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={intensity === 'soft'}
              className={`title-pill ${intensity === 'soft' ? 'is-active' : ''}`}
              onClick={() => {
                audioEngine.unlock();
                audioEngine.play('click_metal');
                setIntensity('soft');
              }}
            >
              SOFT
            </button>
          </div>
        </div>

        <button type="button" className="btn-enter-sublevel" onClick={handleStart}>
          {activeCase.id === 'biology-outbreak' ? 'ENTER SECTOR C2 →' : 'ENTER SUB-LEVEL →'}
        </button>
      </main>

      {/* Native <dialog> Modal: 3D Glasses Calibration, Audio Check, Seed & Expedition Selector */}
      <dialog
        ref={dialogRef}
        className="setup-modal-dialog"
        aria-labelledby="setup-modal-heading"
        {...({ closedby: 'any' } as Record<string, string>)}
        onClose={() => {
          if (dialogRef.current) dialogRef.current.returnValue = '';
          setSetupOpen(false);
        }}
        onPointerDown={(e) => {
          if (dialogRef.current) {
            pressedOutsideRef.current = isOutsideDialog(e, dialogRef.current);
          }
        }}
        onPointerUp={(e) => {
          if (
            dialogRef.current &&
            pressedOutsideRef.current &&
            isOutsideDialog(e, dialogRef.current)
          ) {
            setSetupOpen(false);
          }
          pressedOutsideRef.current = false;
        }}
      >
        <div className="setup-modal-inner">
          <header className="setup-modal-header">
            <div className="setup-modal-title-row">
              <h1 id="setup-modal-heading">3D CALIBRATION &amp; MONITOR SETUP</h1>
              <span className="meta-chip">SEED · {runSeed}</span>
            </div>
            <div className="setup-modal-header-actions">
              <button
                type="button"
                className="btn-ghost"
                onClick={handleAudioCheck}
                aria-label="Test left and right headphone audio channels"
              >
                HEADPHONE TEST
              </button>
              <button
                type="button"
                className="btn-ghost"
                autofocus
                onClick={() => {
                  audioEngine.play('click_metal');
                  setSetupOpen(false);
                }}
              >
                DONE ✕
              </button>
            </div>
          </header>

          <div className="setup-modal-grid">
            {/* Left: 3D Calibration Gear & Depth Controls */}
            <section className="setup-col" aria-label="3D Anaglyph Calibration">
              <div className="panel-heading">
                <span>3D GLASSES CHECK (RED LEFT / CYAN RIGHT)</span>
                <button
                  type="button"
                  className={`toggle-3d-pill ${anaglyphEnabled ? 'is-on' : ''}`}
                  aria-pressed={anaglyphEnabled}
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.play('flashlight_toggle');
                    toggleAnaglyph();
                  }}
                >
                  3D ANAGLYPH: {anaglyphEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              {setupOpen && (
                <div className="calibration-viewport">
                  <WebGL2AnaglyphCanvas
                    scene={CALIBRATION_GEAR_SCENE}
                    fitMode="cover"
                    anaglyphEnabled={anaglyphEnabled}
                    stereoScale={stereoScale}
                    flashlightOn={true}
                    ambientLevel={0.48}
                    lightRadius={0.8}
                    dustAmount={0.35}
                    pannable={false}
                    interactiveLight={true}
                  />
                  <div className="glasses-legend" aria-hidden="true">
                    <span>LEFT LENS: RED</span>
                    <span>·</span>
                    <span>RIGHT LENS: CYAN</span>
                  </div>
                </div>
              )}

              <div className="calibration-controls">
                <label className="depth-slider-label">
                  <span>STEREO DEPTH INTENSITY</span>
                  <code>{Math.round(stereoScale * 100)}%</code>
                </label>
                <input
                  type="range"
                  min="0.6"
                  max="1.4"
                  step="0.05"
                  value={stereoScale}
                  disabled={!anaglyphEnabled}
                  onInput={(e) =>
                    setStereoScale(parseFloat((e.currentTarget as HTMLInputElement).value))
                  }
                  aria-label="Stereo 3D depth separation multiplier"
                />
                <p className="calibration-tip">
                  The center steel gear should float <strong>in front</strong> of the frame.
                </p>
              </div>
            </section>

            {/* Right: Modular 3-Case Selector */}
            <section className="setup-col" aria-label="Expedition Selector">
              <div className="panel-heading">
                <span>EXPEDITION ARCHIVE</span>
                <span className="panel-sub">3-CASE MODULAR ENGINE</span>
              </div>

              <div className="case-list" role="radiogroup" aria-label="Expedition Case">
                {CASE_REGISTRY.map((item) => {
                  const isSelected = item.id === activeCase.id;
                  const isPlanned = item.status !== 'playable';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={isPlanned}
                      className={`case-card ${isSelected ? 'is-selected' : ''} ${isPlanned ? 'is-locked' : ''}`}
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.play('click_metal');
                        setSelectedCase(item.id);
                      }}
                    >
                      <div className="case-card-top">
                        <span className="case-code">{item.code}</span>
                        <span className={`case-badge ${isPlanned ? 'badge-muted' : 'badge-ready'}`}>
                          {isPlanned ? `PHASE ${item.phase} · LOCKED` : 'ACTIVE'}
                        </span>
                      </div>
                      <div className="case-title">
                        {item.discipline}: <strong>{item.title}</strong>
                      </div>
                      <div className="case-sub">{item.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </dialog>
    </div>
  );
}
