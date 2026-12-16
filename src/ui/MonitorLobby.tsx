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

export function MonitorLobby() {
  const {
    selectedCaseId,
    difficulty,
    intensity,
    anaglyphEnabled,
    stereoScale,
    runSeed,
    audioMuted,
    debugCoords,
    setSelectedCase,
    setDifficulty,
    setIntensity,
    toggleAnaglyph,
    setStereoScale,
    toggleAudioMuted,
    startRun,
  } = useGameStore();

  const { isFullscreen, canFullscreen, toggleFullscreen } = useFullscreen();
  const activeCase = getCaseById(selectedCaseId);
  const penaltySec = activeCase.threat.checkpointPenaltySec[difficulty];

  const handleStart = () => {
    audioEngine.unlock();
    audioEngine.setMuted(audioMuted);
    audioEngine.play('switch_heavy');
    audioEngine.startAmbient();
    startRun();
  };

  const handleAudioCheck = () => {
    audioEngine.unlock();
    audioEngine.setMuted(false);
    if (audioMuted) toggleAudioMuted();
    audioEngine.play('click_metal', -0.75);
    setTimeout(() => audioEngine.play('click_metal', 0.75), 240);
  };

  return (
    <div className="lobby-root">
      {/* Live atmospheric 3D corridor behind the monitor console */}
      <div className="lobby-backdrop" aria-hidden="true">
        <WebGL2AnaglyphCanvas
          scene={activeCase.lobbyScene}
          fitMode="cover"
          anaglyphEnabled={anaglyphEnabled}
          stereoScale={stereoScale}
          flashlightOn={true}
          ambientLevel={0.34}
          lightRadius={0.68}
          dustAmount={0.75}
          pannable={false}
          interactiveLight={true}
        />
      </div>

      <main className="lobby-shell">
        <header className="lobby-header">
          <div className="lobby-brand">
            <span className="status-dot" aria-hidden="true" />
            <div>
              <p className="eyebrow">STEAM CONTAINMENT ENGINE // OFFLINE BUILD</p>
              <h1>SUB-LEVEL B4 — MONITOR TERMINAL</h1>
            </div>
          </div>

          <div className="lobby-meta">
            <span className="meta-chip" title="Randomized session seed">
              SEED · {runSeed}
            </span>
            <span className="meta-chip">TIMER · 10:00</span>
            {debugCoords && <span className="meta-chip meta-chip-accent">DEBUG COORDS</span>}
            <button
              type="button"
              className="btn-ghost"
              onClick={handleAudioCheck}
              aria-label="Test left and right headphone audio channels"
            >
              HEADPHONE TEST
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

        <div className="lobby-grid">
          {/* LEFT: Expedition, Difficulty & Intensity Configuration */}
          <section className="console-panel" aria-label="Expedition setup">
            <div className="panel-heading">
              <span>01 // SELECT EXPEDITION</span>
              <span className="panel-sub">MODULAR 3-CASE ENGINE</span>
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
                        {isPlanned ? `PHASE ${item.phase}` : 'PILOT READY'}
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

            <div className="config-row">
              <div className="config-group">
                <span className="config-label">02 // AGE DIFFICULTY</span>
                <div className="segmented" role="radiogroup" aria-label="Difficulty">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={difficulty === 'junior'}
                    className={`seg-btn ${difficulty === 'junior' ? 'is-active' : ''}`}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.play('click_metal');
                      setDifficulty('junior');
                    }}
                  >
                    <strong>JUNIOR</strong>
                    <span>Grades 6–9 · -20s</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={difficulty === 'senior'}
                    className={`seg-btn ${difficulty === 'senior' ? 'is-active' : ''}`}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.play('click_metal');
                      setDifficulty('senior');
                    }}
                  >
                    <strong>SENIOR</strong>
                    <span>Grades 10–12 · -30s</span>
                  </button>
                </div>
              </div>

              <div className="config-group">
                <span className="config-label">03 // INTENSITY MODE</span>
                <div className="segmented" role="radiogroup" aria-label="Intensity mode">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={intensity === 'horror'}
                    className={`seg-btn ${intensity === 'horror' ? 'is-active' : ''}`}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.play('click_metal');
                      setIntensity('horror');
                    }}
                  >
                    <strong>HORROR</strong>
                    <span>Stalker + Jumpscare</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={intensity === 'soft'}
                    className={`seg-btn ${intensity === 'soft' ? 'is-active' : ''}`}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.play('click_metal');
                      setIntensity('soft');
                    }}
                  >
                    <strong>SOFT</strong>
                    <span>No Jumpscares</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="lobby-footer-cta">
              <div className="brief-note">
                Checkpoint recovery preserves solved puzzles ({`-${penaltySec}s`} · 90s cooldown).
              </div>
              <button type="button" className="btn-primary-start" onClick={handleStart}>
                INITIATE {activeCase.title.toUpperCase()} →
              </button>
            </div>
          </section>

          {/* RIGHT: 5-Second 3D Anaglyph Calibration Card */}
          <section className="console-panel calibration-panel" aria-label="3D Anaglyph Calibration">
            <div className="panel-heading">
              <span>04 // 3D GLASSES CALIBRATION</span>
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

            <div className="calibration-viewport">
              <WebGL2AnaglyphCanvas
                scene={CALIBRATION_GEAR_SCENE}
                anaglyphEnabled={anaglyphEnabled}
                stereoScale={stereoScale}
                flashlightOn={true}
                ambientLevel={0.48}
                lightRadius={0.78}
                dustAmount={0.4}
                pannable={false}
                interactiveLight={true}
              />
              <div className="glasses-legend" aria-hidden="true">
                <span>LEFT LENS: RED</span>
                <span>·</span>
                <span>RIGHT LENS: CYAN</span>
              </div>
            </div>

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
                Put on Red-Left / Cyan-Right glasses. The center steel gear should float{' '}
                <strong>in front</strong> of the frame. Move pointer/finger to test 2.5D parallax
                and flashlight relief.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
