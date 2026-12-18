import { useGameStore } from '../engine/state/gameStore';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';
import { StaffResetHold } from './StaffResetHold';
import { useFullscreen } from './useFullscreen';

function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TopDiegeticBar() {
  const {
    remainingSec,
    anaglyphEnabled,
    flashlightOn,
    audioMuted,
    difficulty,
    intensity,
    collectedClueIds,
    collectedWeightIds,
    counterweightHudRevealed,
    physicsRun,
    threatPhase,
    toggleAnaglyph,
    toggleFlashlight,
    toggleAudioMuted,
    openFieldNotes,
    staffReset,
  } = useGameStore();

  const { isFullscreen, canFullscreen, toggleFullscreen } = useFullscreen();
  const isLowTime = remainingSec <= 60;
  const urgentKillLight = threatPhase === 'warning' && flashlightOn;
  const collectedWeightsCount = collectedWeightIds.length;
  const totalWeightsCount = physicsRun.counterweight.trayWeights.length;

  return (
    <header className="diegetic-hud-top">
      <div className="hud-cluster hud-left">
        <StaffResetHold
          label="UNIT-B4"
          onReset={() => {
            audioEngine.stopAmbient();
            audioEngine.stopThreatCues();
            staffReset();
          }}
        />
        <span className="hud-tag">
          {difficulty.toUpperCase()} · {intensity.toUpperCase()}
        </span>
      </div>

      <div className={`hud-clock ${isLowTime ? 'is-urgent' : ''}`} aria-live="off">
        <span className="hud-clock-label">SEAL IN</span>
        <time className="hud-clock-value">{formatClock(remainingSec)}</time>
      </div>

      <div className="hud-cluster hud-right">
        {counterweightHudRevealed && (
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

        <button
          type="button"
          className={`hud-btn ${collectedClueIds.length > 0 ? 'is-lit' : ''}`}
          aria-label={`Open Field Notes (${collectedClueIds.length} collected)`}
          onClick={() => {
            audioEngine.unlock();
            audioEngine.play('paper_pickup');
            openFieldNotes();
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
            audioEngine.unlock();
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
            audioEngine.unlock();
            audioEngine.play('click_metal');
            toggleAnaglyph();
          }}
        >
          3D: {anaglyphEnabled ? 'ON' : 'OFF'}
        </button>

        <button
          type="button"
          className="hud-btn hud-btn-sfx"
          aria-pressed={!audioMuted}
          aria-label={audioMuted ? 'Unmute audio' : 'Mute audio'}
          onClick={() => {
            const nextMuted = !audioMuted;
            audioEngine.setMuted(nextMuted);
            toggleAudioMuted();
          }}
        >
          {audioMuted ? 'MUTE' : 'SFX'}
        </button>

        {canFullscreen && (
          <button
            type="button"
            className="hud-btn hud-btn-icon"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? '⤡' : '⤢'}
          </button>
        )}
      </div>
    </header>
  );
}
