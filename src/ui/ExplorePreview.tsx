import { useEffect, useState } from 'preact/hooks';
import { getCaseById } from '../cases';
import { useGameStore } from '../engine/state/gameStore';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { TopDiegeticBar } from './TopDiegeticBar';

/**
 * Hito 1 live 3D viewport preview:
 * Displays the panoramic 21:9 Primary Airlock architectural placeholder with
 * Dubois Red/Cyan 3D depth displacement, dynamic flashlight, microscopic dust motes,
 * touch/mouse panoramic panning, and optional ?debug=coords mode.
 * (Full 4-room ring transitions, Idle-Only arrows, Silver Glint hotspots, and Field Notes
 * arrive in Hito 2.)
 */
export function ExplorePreview() {
  const {
    selectedCaseId,
    currentRoomId,
    anaglyphEnabled,
    stereoScale,
    flashlightOn,
    debugCoords,
    tickSecond,
  } = useGameStore();

  const [pan, setPan] = useState(0.5);
  const activeCase = getCaseById(selectedCaseId);
  const currentRoom =
    activeCase.rooms.find((r) => r.id === currentRoomId) ?? activeCase.rooms[0];

  useEffect(() => {
    const id = window.setInterval(() => {
      tickSecond();
    }, 1000);
    return () => window.clearInterval(id);
  }, [tickSecond]);

  if (!currentRoom) return null;

  return (
    <div className="explore-root">
      <WebGL2AnaglyphCanvas
        scene={currentRoom.scene}
        anaglyphEnabled={anaglyphEnabled}
        stereoScale={stereoScale}
        flashlightOn={flashlightOn}
        ambientLevel={0.17}
        lightRadius={0.52}
        dustAmount={0.9}
        pannable={currentRoom.scene.aspect === '21:9'}
        initialPan={currentRoom.initialPan}
        interactiveLight={true}
        debugCoords={debugCoords}
        onPanChange={setPan}
      />

      <TopDiegeticBar />

      {/* Minimalist 1-line bottom strip (zero text walls) */}
      <footer className="bottom-context-strip" aria-live="polite">
        <span className="strip-sector">{currentRoom.code} · {currentRoom.title}</span>
        <span className="strip-divider" aria-hidden="true">|</span>
        <span className="strip-hint">
          Drag to scan panorama ({Math.round(pan * 100)}%) · Move pointer to aim flashlight · Hold UNIT-B4 3s to reset
        </span>
      </footer>
    </div>
  );
}
