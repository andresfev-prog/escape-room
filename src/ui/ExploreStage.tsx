import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { getCaseById } from '../cases';
import type { RoomHotspot } from '../cases/types';
import { useGameStore } from '../engine/state/gameStore';
import { WebGL2AnaglyphCanvas } from '../engine/renderer/WebGL2AnaglyphCanvas';
import { preloadSceneTexturePair } from '../engine/renderer/proceduralScenes';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../engine/renderer/duboisColor';
import { SilverGlintHotspots } from '../engine/navigation/SilverGlintHotspots';
import { RoomCounterweightPickups } from '../engine/navigation/RoomCounterweightPickups';
import { IdleDirectionalArrows } from '../engine/navigation/IdleDirectionalArrows';
import { FieldNotesDrawer } from '../engine/clues/FieldNotesDrawer';
import { WindowStalkOverlay } from '../engine/threat/WindowStalkOverlay';
import { ThreatOverlays } from '../engine/threat/ThreatOverlays';
import { useThreatDirector } from '../engine/threat/useThreatDirector';
import { audioEngine } from '../engine/audio/OfflineAudioEngine';
import { TopDiegeticBar } from './TopDiegeticBar';
import { MachineCloseupView } from './MachineCloseupView';
import { EndingEscapeOverlay } from './EndingEscapeOverlay';
import { LockdownTimeoutOverlay } from './LockdownTimeoutOverlay';
import { useFullscreen } from './useFullscreen';
import type { RemovableWeightSpec } from '../cases/physics-blackout/rngGenerator';

const IDLE_DELAY_MS = 3500;
const TRANSITION_HALF_MS = 175;

const AIRLOCK_PILOT_LAMPS = [
  { key: 'breaker_panel' as const, x: 43.2, y: 21.8, label: 'Breaker Bus Online' },
  { key: 'fuse_console' as const, x: 50.0, y: 21.8, label: 'Fuse Latch Released' },
  { key: 'counterweight_lock' as const, x: 56.9, y: 21.8, label: 'Blast Door Unsealed' },
];

export function ExploreStage() {
  const {
    selectedCaseId,
    difficulty,
    intensity,
    currentRoomId,
    roomInitialPan,
    activeCloseupId,
    collectedClueIds,
    collectedWeightIds,
    fieldNotesOpen,
    activeNoteId,
    readableNotesMode,
    anaglyphEnabled,
    stereoScale,
    flashlightOn,
    debugCoords,
    debugQa,
    physicsRun,
    solvedPuzzles,
    threatPhase,
    stalkRoomId,
    escaped,
    timedOut,
    tickSecond,
    enterRoom,
    openCloseup,
    closeCloseup,
    collectClue,
    collectWeight,
    openFieldNotes,
    closeFieldNotes,
    selectNote,
    toggleReadableNotesMode,
    setThreatPhase,
    setStalkRoomId,
    completeCheckpointRecovery,
    setRemainingSec,
    markPuzzleSolved,
    getCooldownRemainingSec,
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

  const showBriefMessage = useCallback((msg: string) => {
    setContextMessage(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setContextMessage(null);
    }, 3800);
  }, []);

  const {
    flickerOverride,
    warningShake,
    threatStripMessage,
    passDirection,
    qaTriggerStalk,
    qaTriggerFlashlightWarning,
  } = useThreatDirector(activeCase, showBriefMessage);

  // Start subtle subterranean room tone strictly during active exploration; silence immediately on Escape/Timeout/Lobby
  useEffect(() => {
    if (escaped || timedOut) {
      audioEngine.stopAmbient();
      audioEngine.stopThreatCues();
      return;
    }
    audioEngine.stopIntroMusic(0.1);
    audioEngine.startAmbient();
    return () => {
      audioEngine.stopAmbient();
      audioEngine.stopThreatCues();
    };
  }, [escaped, timedOut]);

  // Silent background preload of ALL 3 machine close-ups (RGB + depth) as soon as the run starts in room1_airlock
  // Prevents any brief black flash behind SVG controls when inspecting a machine for the first time
  useEffect(() => {
    for (const cu of activeCase.closeups) {
      preloadSceneTexturePair(cu.scene.rgb, cu.scene.depth);
    }
  }, [activeCase]);

  // 10:00 countdown clock tick (pauses on PortraitGuard, Escaped, Timeout)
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
    if (
      activeCloseup ||
      fieldNotesOpen ||
      transitioning ||
      escaped ||
      timedOut ||
      threatPhase !== 'calm'
    ) {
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
  }, [currentRoomId, activeCloseup, fieldNotesOpen, transitioning, escaped, timedOut, threatPhase, markActive]);

  useEffect(() => {
    return () => {
      transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Preload adjacent rooms and ending scene once Fuse Console is solved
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
    if (solvedPuzzles.fuse_console && activeCase.endingScene) {
      preloadSceneTexturePair(activeCase.endingScene.rgb, activeCase.endingScene.depth);
    }
  }, [activeCase, currentRoom, solvedPuzzles.fuse_console]);

  const transitionToRoom = useCallback(
    (targetRoomId: string, arrivalPan?: number) => {
      if (transitioning || targetRoomId === currentRoomId) return;
      if (threatPhase === 'passing' || threatPhase === 'jumpscare' || threatPhase === 'recovering') {
        return;
      }
      audioEngine.unlock();
      audioEngine.play('door_transition');
      setTransitioning(true);
      setIsIdle(false);
      setStalkRoomId(null);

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
    [transitioning, currentRoomId, threatPhase, enterRoom, setStalkRoomId, activeCase.rooms]
  );

  const handleHotspotActivate = useCallback(
    (hs: RoomHotspot) => {
      if (threatPhase === 'passing' || threatPhase === 'jumpscare' || threatPhase === 'recovering') {
        return;
      }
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
    [threatPhase, markActive, transitionToRoom, openCloseup, collectClue, showBriefMessage]
  );

  const handleCollectWeight = useCallback(
    (weight: RemovableWeightSpec) => {
      if (threatPhase === 'passing' || threatPhase === 'jumpscare' || threatPhase === 'recovering') {
        return;
      }
      markActive();
      audioEngine.unlock();
      audioEngine.play('weight_clink');
      collectWeight(weight.id);
      showBriefMessage(`Collected counterweight: ${weight.displayLabel}`);
    },
    [threatPhase, markActive, collectWeight, showBriefMessage]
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

  const handleJumpscareDone = useCallback(() => {
    setThreatPhase('recovering');
  }, [setThreatPhase]);

  const handleRecoveryDone = useCallback(() => {
    completeCheckpointRecovery();
  }, [completeCheckpointRecovery]);

  if (!currentRoom) return null;

  // Fullscreen Escape Finale overrides active gameplay cleanly
  if (escaped) {
    return <EndingEscapeOverlay activeCase={activeCase} />;
  }

  // Fullscreen 00:00 Lockdown Timeout overrides any active room, close-up, or notes
  if (timedOut) {
    return <LockdownTimeoutOverlay activeCase={activeCase} />;
  }

  const lampColor = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const lampCore = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);

  const showWindowStalk =
    intensity === 'horror' &&
    stalkRoomId === currentRoom.id &&
    Boolean(currentRoom.stalkWindowRect) &&
    Boolean(activeCase.threat.stalkSilhouetteImage) &&
    threatPhase === 'calm';

  const cooldownRem = getCooldownRemainingSec();

  return (
    <div className="explore-root" data-threat-phase={threatPhase}>
      {activeCloseup ? (
        <MachineCloseupView
          closeup={activeCloseup}
          flickerOverride={flickerOverride}
          warningShake={warningShake}
          threatStripMessage={threatStripMessage}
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
            ambientLevel={threatPhase === 'passing' ? 0.05 : 0.18}
            lightRadius={0.54}
            dustAmount={0.88}
            shakeIntensity={warningShake}
            flickerOverride={flickerOverride}
            pannable={currentRoom.scene.aspect === '21:9' && threatPhase !== 'passing'}
            initialPan={roomInitialPan}
            panRequest={panRequest}
            interactiveLight={true}
            debugCoords={debugCoords}
            wasDragRef={wasDragRef}
            onPanChange={handlePanChange}
            onLightSceneMove={handleLightMove}
            onInteraction={markActive}
          >
            {/* Window Stalking Silhouette (Horror Mode only, behind dirty glass in room2 & room4) */}
            {showWindowStalk &&
              currentRoom.stalkWindowRect &&
              activeCase.threat.stalkSilhouetteImage && (
                <WindowStalkOverlay
                  windowRect={currentRoom.stalkWindowRect}
                  windowClipPath={currentRoom.stalkWindowClipPath}
                  silhouetteImage={activeCase.threat.stalkSilhouetteImage}
                  lightSceneU={lightSceneUv.u}
                  lightSceneV={lightSceneUv.v}
                  flashlightOn={flashlightOn}
                  onVanishComplete={() => setStalkRoomId(null)}
                />
              )}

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

            <RoomCounterweightPickups
              weights={physicsRun.counterweight.trayWeights}
              currentRoomId={currentRoom.id}
              collectedWeightIds={collectedWeightIds}
              lightSceneU={lightSceneUv.u}
              lightSceneV={lightSceneUv.v}
              flashlightOn={flashlightOn}
              anaglyphEnabled={anaglyphEnabled}
              debugCoords={debugCoords}
              wasDragRef={wasDragRef}
              onCollect={handleCollectWeight}
            />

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

          <footer
            className={`bottom-context-strip ${threatStripMessage ? 'is-threat-alert' : ''}`}
            aria-live="polite"
          >
            <span className="strip-sector">
              {threatStripMessage ? 'WARNING' : `${currentRoom.code} · ${currentRoom.title}`}
            </span>
            <span className="strip-divider" aria-hidden="true">|</span>
            <span className="strip-hint">
              {threatStripMessage ?? contextMessage ?? currentRoom.ambientHint}
            </span>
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

      {/* Active Horror Mode Threat Overlays (Passing Shadow, 2-Frame 3D Jumpscare, Checkpoint Recovery) */}
      {intensity === 'horror' && (
        <ThreatOverlays
          activeCase={activeCase}
          threatPhase={threatPhase}
          difficulty={difficulty}
          anaglyphEnabled={anaglyphEnabled}
          stereoScale={stereoScale}
          passDirection={passDirection}
          onJumpscareDone={handleJumpscareDone}
          onRecoveryDone={handleRecoveryDone}
        />
      )}

      {/* Hidden QA test strip enabled ONLY with ?debug=qa query parameter (invisible in normal play) */}
      {debugQa && (
        <div className="qa-debug-strip" data-qa-cooldown={cooldownRem}>
          <span>QA ({cooldownRem}s CD)</span>
          <button type="button" data-qa-btn="stalk" onClick={qaTriggerStalk}>
            STALK
          </button>
          <button type="button" data-qa-btn="warn" onClick={qaTriggerFlashlightWarning}>
            WARN
          </button>
          <button
            type="button"
            data-qa-btn="win"
            onClick={() => {
              markPuzzleSolved('breaker_panel');
              markPuzzleSolved('fuse_console');
              markPuzzleSolved('counterweight_lock');
            }}
          >
            WIN
          </button>
          <button type="button" data-qa-btn="timeout" onClick={() => setRemainingSec(0)}>
            00:00
          </button>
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
