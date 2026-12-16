import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { getCaseById } from '../cases';
import type { RoomHotspot } from '../cases/types';
import { useGameStore } from '../engine/state/gameStore';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { preloadSceneTexturePair } from '../engine/renderer/proceduralScenes';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../engine/renderer/duboisColor';
import { SilverGlintHotspots } from '../engine/navigation/SilverGlintHotspots';
import { IdleDirectionalArrows } from '../engine/navigation/IdleDirectionalArrows';
import { FieldNotesDrawer } from '../engine/clues/FieldNotesDrawer';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';
import { TopDiegeticBar } from './TopDiegeticBar';
import { MachineCloseupView } from './MachineCloseupView';
import { useFullscreen } from './useFullscreen';

const IDLE_DELAY_MS = 3500;
const TRANSITION_HALF_MS = 175;

// Exact UV positions of the 3 overhead caged pilot lamps above the Primary Airlock blast door
const AIRLOCK_PILOT_LAMPS = [
  { key: 'breaker_panel' as const, x: 43.2, y: 21.8, label: 'Breaker Bus Online' },
  { key: 'fuse_console' as const, x: 50.0, y: 21.8, label: 'Fuse Latch Released' },
  { key: 'counterweight_lock' as const, x: 56.9, y: 21.8, label: 'Blast Door Unsealed' },
];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ExploreStage() {
  const {
    selectedCaseId,
    difficulty,
    currentRoomId,
    roomInitialPan,
    activeCloseupId,
    collectedClueIds,
    fieldNotesOpen,
    activeNoteId,
    readableNotesMode,
    anaglyphEnabled,
    stereoScale,
    flashlightOn,
    debugCoords,
    physicsRun,
    solvedPuzzles,
    escaped,
    escapedElapsedSec,
    runSeed,
    tickSecond,
    enterRoom,
    openCloseup,
    closeCloseup,
    collectClue,
    openFieldNotes,
    closeFieldNotes,
    selectNote,
    toggleReadableNotesMode,
    staffReset,
  } = useGameStore();

  const { isFullscreen, canFullscreen, toggleFullscreen } = useFullscreen();

  const activeCase = getCaseById(selectedCaseId);
  const currentRoom =
    activeCase.rooms.find((r) => r.id === currentRoomId) ?? activeCase.rooms[0];
  const activeCloseup = activeCloseupId
    ? activeCase.closeups.find((c) => c.id === activeCloseupId) ?? null
    : null;

  const [pan, setPan] = useState(roomInitialPan);
  const [canPan, setCanPan] = useState(true);
  const [lightSceneUv, setLightSceneUv] = useState({ u: 0.5, v: 0.5 });
  const [isIdle, setIsIdle] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [panRequest, setPanRequest] = useState<{ target: number; seq: number } | null>(null);
  const [contextMessage, setContextMessage] = useState<string | null>(null);

  const wasDragRef = useRef(false);
  const idleTimerRef = useRef<number | null>(null);
  const transitionTimersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const panSeqRef = useRef(0);

  useEffect(() => {
    const id = window.setInterval(() => tickSecond(), 1000);
    return () => window.clearInterval(id);
  }, [tickSecond]);

  const markActive = useCallback(() => {
    setIsIdle(false);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      setIsIdle(true);
    }, IDLE_DELAY_MS);
  }, []);

  useEffect(() => {
    if (activeCloseup || fieldNotesOpen || transitioning || escaped) {
      setIsIdle(false);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      return;
    }
    markActive();
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [currentRoomId, activeCloseup, fieldNotesOpen, transitioning, escaped, markActive]);

  useEffect(() => {
    return () => {
      transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!currentRoom) return;
    const neighborIds = [currentRoom.exits.left, currentRoom.exits.right].filter(
      (id): id is string => Boolean(id)
    );
    for (const rid of neighborIds) {
      const neighbor = activeCase.rooms.find((r) => r.id === rid);
      if (neighbor) {
        preloadSceneTexturePair(neighbor.scene.rgb, neighbor.scene.depth);
      }
    }
    const roomCloseups = activeCase.closeups.filter((c) => c.roomId === currentRoom.id);
    for (const cu of roomCloseups) {
      preloadSceneTexturePair(cu.scene.rgb, cu.scene.depth);
    }
  }, [activeCase, currentRoom]);

  const showBriefMessage = useCallback((msg: string) => {
    setContextMessage(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setContextMessage(null);
    }, 3600);
  }, []);

  const transitionToRoom = useCallback(
    (targetRoomId: string, arrivalPan?: number) => {
      if (transitioning || targetRoomId === currentRoomId) return;
      audioEngine.unlock();
      audioEngine.play('door_transition');
      setTransitioning(true);
      setIsIdle(false);

      const t1 = window.setTimeout(() => {
        enterRoom(targetRoomId, arrivalPan);
        const dest = activeCase.rooms.find((r) => r.id === targetRoomId);
        if (dest) setPan(arrivalPan ?? dest.initialPan);
      }, TRANSITION_HALF_MS);

      const t2 = window.setTimeout(() => {
        setTransitioning(false);
      }, TRANSITION_HALF_MS * 2);

      transitionTimersRef.current.push(t1, t2);
    },
    [transitioning, currentRoomId, enterRoom, activeCase.rooms]
  );

  const handleHotspotActivate = useCallback(
    (hs: RoomHotspot) => {
      markActive();
      audioEngine.unlock();

      if (hs.kind === 'door') {
        transitionToRoom(hs.targetId, hs.arrivalPan);
        return;
      }

      if (hs.kind === 'puzzle') {
        audioEngine.play('click_metal');
        openCloseup(hs.targetId);
        return;
      }

      if (hs.kind === 'clue') {
        audioEngine.play('paper_pickup');
        collectClue(hs.targetId);
        showBriefMessage(`Collected ${hs.label} — stored in Field Notes.`);
      }
    },
    [markActive, transitionToRoom, openCloseup, collectClue, showBriefMessage]
  );

  const handleNudgeLeft = useCallback(() => {
    markActive();
    if (canPan && pan > 0.08) {
      panSeqRef.current += 1;
      setPanRequest({ target: Math.max(0, pan - 0.42), seq: panSeqRef.current });
      return;
    }
    const leftDoor = currentRoom?.hotspots.find(
      (h) => h.kind === 'door' && h.directionHint === 'left'
    );
    if (leftDoor) {
      transitionToRoom(leftDoor.targetId, leftDoor.arrivalPan);
    }
  }, [markActive, canPan, pan, currentRoom, transitionToRoom]);

  const handleNudgeRight = useCallback(() => {
    markActive();
    if (canPan && pan < 0.92) {
      panSeqRef.current += 1;
      setPanRequest({ target: Math.min(1, pan + 0.42), seq: panSeqRef.current });
      return;
    }
    const rightDoor = currentRoom?.hotspots.find(
      (h) => h.kind === 'door' && h.directionHint === 'right'
    );
    if (rightDoor) {
      transitionToRoom(rightDoor.targetId, rightDoor.arrivalPan);
    }
  }, [markActive, canPan, pan, currentRoom, transitionToRoom]);

  const handlePanChange = useCallback((nextPan: number, nextCanPan: boolean) => {
    setPan(nextPan);
    setCanPan(nextCanPan);
  }, []);

  const handleLightMove = useCallback((u: number, v: number) => {
    setLightSceneUv({ u, v });
  }, []);

  if (!currentRoom) return null;

  const lampColor = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const lampCore = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);

  return (
    <div className="explore-root">
      {activeCloseup ? (
        <MachineCloseupView
          closeup={activeCloseup}
          onStepBack={closeCloseup}
          onOpenFieldNotes={() => openFieldNotes()}
          onToggleFullscreen={toggleFullscreen}
          isFullscreen={isFullscreen}
          canFullscreen={canFullscreen}
        />
      ) : (
        <>
          <WebGL2AnaglyphCanvas
            scene={currentRoom.scene}
            fitMode="cover"
            anaglyphEnabled={anaglyphEnabled}
            stereoScale={stereoScale}
            flashlightOn={flashlightOn}
            ambientLevel={0.18}
            lightRadius={0.54}
            dustAmount={0.88}
            pannable={currentRoom.scene.aspect === '21:9'}
            initialPan={roomInitialPan}
            panRequest={panRequest}
            interactiveLight={true}
            debugCoords={debugCoords}
            wasDragRef={wasDragRef}
            onPanChange={handlePanChange}
            onLightSceneMove={handleLightMove}
            onInteraction={markActive}
          >
            {/* Progressive overhead pilot lamps above Primary Airlock blast door */}
            {currentRoom.id === 'room1_airlock' && (
              <div className="airlock-lamps-layer" aria-hidden="true">
                {AIRLOCK_PILOT_LAMPS.map((lamp) => {
                  const isLit = solvedPuzzles[lamp.key];
                  if (!isLit) return null;
                  return (
                    <span
                      key={lamp.key}
                      className="airlock-pilot-glow"
                      data-pilot-lamp={lamp.key}
                      style={{
                        left: `${lamp.x}%`,
                        top: `${lamp.y}%`,
                        '--lamp-glow': lampColor,
                        '--lamp-core': lampCore,
                      } as Record<string, string>}
                    />
                  );
                })}
              </div>
            )}

            <SilverGlintHotspots
              hotspots={currentRoom.hotspots}
              difficulty={difficulty}
              collectedClueIds={collectedClueIds}
              lightSceneU={lightSceneUv.u}
              lightSceneV={lightSceneUv.v}
              flashlightOn={flashlightOn}
              isIdle={isIdle}
              debugCoords={debugCoords}
              wasDragRef={wasDragRef}
              onActivate={handleHotspotActivate}
            />
          </WebGL2AnaglyphCanvas>

          <IdleDirectionalArrows
            isIdle={isIdle}
            pan={pan}
            canPanHorizontally={canPan}
            hasLeftExit={Boolean(currentRoom.exits.left)}
            hasRightExit={Boolean(currentRoom.exits.right)}
            onNudgeLeft={handleNudgeLeft}
            onNudgeRight={handleNudgeRight}
          />

          <TopDiegeticBar />

          <footer className="bottom-context-strip" aria-live="polite">
            <span className="strip-sector">
              {currentRoom.code} · {currentRoom.title}
            </span>
            <span className="strip-divider" aria-hidden="true">|</span>
            <span className="strip-hint">{contextMessage ?? currentRoom.ambientHint}</span>
          </footer>
        </>
      )}

      {/* Collectible Field Notes overlay synchronized with live seeded PhysicsRunConfig */}
      <FieldNotesDrawer
        isOpen={fieldNotesOpen}
        clues={activeCase.clues}
        collectedClueIds={collectedClueIds}
        activeNoteId={activeNoteId}
        physicsRun={physicsRun}
        readableMode={readableNotesMode}
        onSelectNote={selectNote}
        onToggleReadable={toggleReadableNotesMode}
        onClose={closeFieldNotes}
      />

      {/* Escaped Finale Banner (emitted when Counterweight Lock unseals blast door) */}
      {escaped && (
        <div className="escape-banner-backdrop" role="dialog" aria-modal="true" aria-label="Blast door unsealed">
          <div className="escape-banner-card">
            <p className="escape-eyebrow">SECTOR B4-01 // CONTAINMENT OVERRIDE COMPLETE</p>
            <h1>AIRLOCK UNSEALED — ESCAPED</h1>
            <div className="escape-stats-row">
              <span>TIME: {formatDuration(escapedElapsedSec ?? 0)}</span>
              <span>·</span>
              <span>MODE: {difficulty.toUpperCase()}</span>
              <span>·</span>
              <span>NOTES: {collectedClueIds.length}</span>
              <span>·</span>
              <span>SEED: {runSeed}</span>
            </div>
            <button
              type="button"
              className="btn-enter-sublevel"
              onClick={() => {
                audioEngine.stopAmbient();
                staffReset();
              }}
            >
              RETURN TO MONITOR TERMINAL →
            </button>
          </div>
        </div>
      )}

      {/* 350ms dark transition curtain between rooms */}
      <div
        className={`room-transition-curtain ${transitioning ? 'is-active' : ''}`}
        aria-hidden="true"
      />
    </div>
  );
}
