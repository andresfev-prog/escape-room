import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { getCaseById } from '../cases';
import type { RoomHotspot } from '../cases/types';
import { useGameStore } from '../engine/state/gameStore';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { preloadSceneTexturePair } from '../engine/renderer/proceduralScenes';
import { SilverGlintHotspots } from '../engine/navigation/SilverGlintHotspots';
import { IdleDirectionalArrows } from '../engine/navigation/IdleDirectionalArrows';
import { FieldNotesDrawer } from '../engine/clues/FieldNotesDrawer';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';
import { TopDiegeticBar } from './TopDiegeticBar';
import { MachineCloseupView } from './MachineCloseupView';
import { useFullscreen } from './useFullscreen';

const IDLE_DELAY_MS = 3500;
const TRANSITION_HALF_MS = 175;

/**
 * Full 4-Room Ring Exploration Stage (Hito 2):
 * - Real 2560x1080 Google Flow rooms + CPU Depth Maps in single-pass Dubois WebGL2
 * - Strict 12px Tap vs Drag panoramic panning with inertia
 * - Zero nav shortcut bars; Idle-Only directional chevrons appear softly after ~3.5s
 * - Subtle flashlight-reactive metallic silver glints anchored in exact scene UV space
 * - 350ms dark transition fade + procedural door/footsteps audio + adjacent preloading
 * - Real 16:9 contained machine close-ups + collectible Field Notes binder
 */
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
    tickSecond,
    enterRoom,
    openCloseup,
    closeCloseup,
    collectClue,
    openFieldNotes,
    closeFieldNotes,
    selectNote,
    toggleReadableNotesMode,
    toggleAnaglyph,
    toggleFlashlight,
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

  // 10:00 countdown clock tick (automatically paused when PortraitGuard is active)
  useEffect(() => {
    const id = window.setInterval(() => tickSecond(), 1000);
    return () => window.clearInterval(id);
  }, [tickSecond]);

  // Reset idle timer on any interaction; reveal faint arrows only after ~3.5s of stillness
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
    if (activeCloseup || fieldNotesOpen || transitioning) {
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
  }, [currentRoomId, activeCloseup, fieldNotesOpen, transitioning, markActive]);

  // Clear pending transition timers on unmount
  useEffect(() => {
    return () => {
      transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Silently preload adjacent rooms + current room's machine close-up for instant transitions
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

  return (
    <div className="explore-root">
      {activeCloseup ? (
        <MachineCloseupView
          closeup={activeCloseup}
          anaglyphEnabled={anaglyphEnabled}
          stereoScale={stereoScale}
          flashlightOn={flashlightOn}
          debugCoords={debugCoords}
          collectedCount={collectedClueIds.length}
          onStepBack={closeCloseup}
          onOpenFieldNotes={() => openFieldNotes()}
          onToggleAnaglyph={toggleAnaglyph}
          onToggleFlashlight={toggleFlashlight}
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

      {/* Collectible Field Notes overlay works seamlessly in both Rooms and Close-ups */}
      <FieldNotesDrawer
        isOpen={fieldNotesOpen}
        clues={activeCase.clues}
        collectedClueIds={collectedClueIds}
        activeNoteId={activeNoteId}
        difficulty={difficulty}
        readableMode={readableNotesMode}
        onSelectNote={selectNote}
        onToggleReadable={toggleReadableNotesMode}
        onClose={closeFieldNotes}
      />

      {/* 350ms dark transition curtain between rooms */}
      <div
        className={`room-transition-curtain ${transitioning ? 'is-active' : ''}`}
        aria-hidden="true"
      />
    </div>
  );
}
