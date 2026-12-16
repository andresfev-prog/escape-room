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

  return (
    <header className="diegetic-hud-top">
      <div className="hud-cluster hud-left">
        <StaffResetHold
          label="UNIT-B4"
          onReset={() => {
            audioEngine.stopAmbient();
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
