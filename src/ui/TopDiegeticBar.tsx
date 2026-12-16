import { useGameStore } from '../engine/state/gameStore';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';
import { StaffResetHold } from './StaffResetHold';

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
    toggleAnaglyph,
    toggleFlashlight,
    toggleAudioMuted,
    staffReset,
  } = useGameStore();

  const isLowTime = remainingSec <= 60;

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
          className={`hud-btn ${flashlightOn ? 'is-lit' : ''}`}
          aria-pressed={flashlightOn}
          onClick={() => {
            audioEngine.unlock();
            audioEngine.play('flashlight_toggle');
            toggleFlashlight();
          }}
        >
          LIGHT: {flashlightOn ? 'ON' : 'OFF'}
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
          className="hud-btn"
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
      </div>
    </header>
  );
}
