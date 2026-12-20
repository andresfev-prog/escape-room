import { getCaseById } from '../cases';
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
    selectedCaseId,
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
    bioPpeEquipped,
    bioCanisterSynthesized,
    bioVentPurged,
    threatPhase,
    toggleAnaglyph,
    toggleFlashlight,
    toggleAudioMuted,
    openFieldNotes,
    staffReset,
  } = useGameStore();

  const activeCase = getCaseById(selectedCaseId);
  const isPhysics = selectedCaseId === 'physics-blackout';
  const isBiology = selectedCaseId === 'biology-outbreak';
  const { isFullscreen, canFullscreen, toggleFullscreen } = useFullscreen();
  const isLowTime = remainingSec <= 60;
  const urgentKillLight = threatPhase === 'warning' && flashlightOn;
  const collectedWeightsCount = collectedWeightIds.length;
  const totalWeightsCount = physicsRun.counterweight.trayWeights.length;

  return (
    <header className="diegetic-hud-top">
      <div className="hud-cluster hud-left">
        <StaffResetHold
          label={activeCase.unitTag ?? 'UNIT-B4'}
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
          <span
            className="hud-bio-chip is-complete"
            data-hud-ppe="equipped"
            aria-label="Level-4 PPE Biosuit equipped"
            title="Level-4 PPE Biosuit equipped"
          >
            <svg className="hud-weights-icon" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M 8 1.8 L 13 4.2 V 8.3 C 13 11.2 10.8 13.4 8 14.4 C 5.2 13.4 3 11.2 3 8.3 V 4.2 Z"
                fill="currentColor"
                fillOpacity="0.2"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M 5.5 7.9 L 7.3 9.7 L 10.6 6.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>PPE</span>
          </span>
        )}

        {isBiology && bioCanisterSynthesized && !bioVentPurged && (
          <span
            className="hud-bio-chip is-canister"
            data-hud-canister="ready"
            aria-label="C2 Neutralizing Canister synthesized"
            title="C2 Neutralizing Canister ready for Airlock HEPA Purge"
          >
            <svg className="hud-weights-icon" viewBox="0 0 16 16" aria-hidden="true">
              <rect
                x="5"
                y="3.5"
                width="6"
                height="10"
                rx="1.5"
                fill="currentColor"
                fillOpacity="0.24"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <line x1="6.5" y1="2" x2="9.5" y2="2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span>C2</span>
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
