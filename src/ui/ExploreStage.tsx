import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { getCaseById } from '../cases';
import type { RoomHotspot, SceneAssetPair } from '../cases/types';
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
import { DefeatSequenceOverlay } from './DefeatSequenceOverlay';
import { useFullscreen } from './useFullscreen';
import type { RemovableWeightSpec } from '../cases/physics-blackout/rngGenerator';

const IDLE_DELAY_MS = 3500;
const TRANSITION_HALF_MS = 175;

const AIRLOCK_PILOT_LAMPS = [
  { key: 'breaker_panel' as const, x: 43.2, y: 21.8, label: 'Breaker Bus Online' },
  { key: 'fuse_console' as const, x: 50.0, y: 21.8, label: 'Fuse Latch Released' },
  { key: 'counterweight_lock' as const, x: 56.9, y: 21.8, label: 'Blast Door Unsealed' },
];

const BIO_AIRLOCK_NOSUIT_SCENE: SceneAssetPair = {
  rgb: './assets/cases/biology-outbreak/bio_02b_room1_airlock_nosuit_rgb.webp',
  depth: './assets/cases/biology-outbreak/bio_02b_room1_airlock_nosuit_depth.webp',
  aspect: '16:9',
  convergencePlane: 0.45,
  maxStereoSeparation: 0.013,
};

const BIO_AIRLOCK_UNLOCKED_SCENE: SceneAssetPair = {
  rgb: './assets/cases/biology-outbreak/bio_16a_ending_unlocked_rgb.webp',
  depth: './assets/cases/biology-outbreak/bio_16a_ending_unlocked_depth.webp',
  aspect: '16:9',
  convergencePlane: 0.45,
  maxStereoSeparation: 0.013,
};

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
    biologyRun,
    solvedPuzzles,
    bioPpeEquipped,
    bioStorageCollected,
    bioCanisterSynthesized,
    bioVentPurged,
    threatPhase,
    stalkRoomId,
    escaped,
    defeatCause,
    tickSecond,
    enterRoom,
    openCloseup,
    closeCloseup,
    collectClue,
    collectWeight,
    equipBioPpe,
    collectBioStorage,
    openFieldNotes,
    closeFieldNotes,
    selectNote,
    toggleReadableNotesMode,
    setStalkRoomId,
    setRemainingSec,
    markPuzzleSolved,
    triggerEscape,
    getCooldownRemainingSec,
  } = useGameStore();

  const { isFullscreen, canFullscreen, toggleFullscreen } = useFullscreen();

  const activeCase = getCaseById(selectedCaseId);
  const isPhysics = selectedCaseId === 'physics-blackout';
  const isBiology = selectedCaseId === 'biology-outbreak';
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
    }, 4000);
  }, []);

  const {
    flickerOverride,
    warningShake,
    threatStripMessage,
    passDirection,
    qaTriggerStalk,
    qaTriggerFlashlightWarning,
    qaTriggerCaught,
  } = useThreatDirector(activeCase, showBriefMessage);

  // Start subtle subterranean room tone strictly during active exploration; silence immediately on Escape/Defeat/Lobby
  useEffect(() => {
    if (escaped || defeatCause !== null) {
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
  }, [escaped, defeatCause]);

  // Silent background preload of ALL machine close-ups + Biology Airlock state variants
  useEffect(() => {
    for (const cu of activeCase.closeups) {
      preloadSceneTexturePair(cu.scene.rgb, cu.scene.depth);
    }
    if (activeCase.id === 'biology-outbreak') {
      preloadSceneTexturePair(BIO_AIRLOCK_NOSUIT_SCENE.rgb, BIO_AIRLOCK_NOSUIT_SCENE.depth);
      preloadSceneTexturePair(BIO_AIRLOCK_UNLOCKED_SCENE.rgb, BIO_AIRLOCK_UNLOCKED_SCENE.depth);
      if (activeCase.endingSequenceScenes) {
        for (const seqScene of activeCase.endingSequenceScenes) {
          preloadSceneTexturePair(seqScene.rgb, seqScene.depth);
        }
      }
    }
  }, [activeCase]);

  // 10:00 countdown clock tick (pauses on PortraitGuard, Escaped, Defeat)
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
      defeatCause !== null ||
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
  }, [currentRoomId, activeCloseup, fieldNotesOpen, transitioning, escaped, defeatCause, threatPhase, markActive]);

  useEffect(() => {
    return () => {
      transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Preload adjacent rooms and ending scene once late-game stage unlocks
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
    if ((solvedPuzzles.fuse_console || bioCanisterSynthesized) && activeCase.endingScene) {
      preloadSceneTexturePair(activeCase.endingScene.rgb, activeCase.endingScene.depth);
    }
  }, [activeCase, currentRoom, solvedPuzzles.fuse_console, bioCanisterSynthesized]);

  const transitionToRoom = useCallback(
    (targetRoomId: string, arrivalPan?: number) => {
      if (transitioning || targetRoomId === currentRoomId) return;
      if (threatPhase === 'passing') {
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
      if (threatPhase === 'passing') {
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
        return;
      }

      if (hs.kind === 'action') {
        if (hs.targetId === 'bio_equip_ppe') {
          if (!bioPpeEquipped) {
            audioEngine.play('ppe_equip');
            equipBioPpe();
            showBriefMessage('PPE: EQUIPPED — Level-4 Biosuit sealed & air filter online.');
          }
          return;
        }

        if (hs.targetId === 'bio_airlock_door') {
          if (bioVentPurged) {
            audioEngine.play('green_button');
            triggerEscape();
          } else {
            audioEngine.play('bolt_clang');
            showBriefMessage('AIRLOCK SEALED — PURGE STRAIN C2 VIA HEPA CONSOLE');
          }
          return;
        }

        if (hs.targetId === 'bio_exit_button') {
          if (bioVentPurged) {
            audioEngine.play('green_button');
            triggerEscape();
          } else {
            audioEngine.play('click_metal');
            showBriefMessage('AIRLOCK SEALED — PURGE STRAIN C2 VIA HEPA CONSOLE');
          }
          return;
        }

        if (hs.targetId === 'bio_pickup_wetlab_vials') {
          if (!bioStorageCollected.wetlab) {
            audioEngine.play('vial_clink');
            collectBioStorage('wetlab');
            showBriefMessage('Retrieved 5-vial buffer rack from Cold Storage Fridge.');
          }
          return;
        }

        if (hs.targetId === 'bio_pickup_genetics_cartridges') {
          if (!bioStorageCollected.genetics) {
            audioEngine.play('bio_cartridge');
            collectBioStorage('genetics');
            showBriefMessage('Retrieved 8 nucleotide base cartridges from Cryo Drawer.');
          }
          return;
        }

        if (hs.targetId === 'bio_pickup_microlab_antibiotics') {
          if (!bioStorageCollected.microlab) {
            audioEngine.play('vial_clink');
            collectBioStorage('microlab');
            showBriefMessage('Retrieved 4 antibiotic vials from Incubator Cabinet.');
          }
          return;
        }
      }
    },
    [
      threatPhase,
      markActive,
      transitionToRoom,
      openCloseup,
      collectClue,
      showBriefMessage,
      bioPpeEquipped,
      equipBioPpe,
      bioVentPurged,
      triggerEscape,
      bioStorageCollected,
      collectBioStorage,
    ]
  );

  const handleCollectWeight = useCallback(
    (weight: RemovableWeightSpec) => {
      if (threatPhase === 'passing') {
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

  // Filter out completed one-time Biology cabinet/storage pickup glints so rooms stay crisp
  const visibleHotspots = useMemo(() => {
    if (!currentRoom) return [];
    if (!isBiology) return currentRoom.hotspots;
    return currentRoom.hotspots.filter((hs) => {
      if (hs.targetId === 'bio_equip_ppe' && bioPpeEquipped) return false;
      if (hs.targetId === 'bio_pickup_wetlab_vials' && bioStorageCollected.wetlab) return false;
      if (hs.targetId === 'bio_pickup_genetics_cartridges' && bioStorageCollected.genetics) return false;
      if (hs.targetId === 'bio_pickup_microlab_antibiotics' && bioStorageCollected.microlab) return false;
      return true;
    });
  }, [currentRoom, isBiology, bioPpeEquipped, bioStorageCollected]);

  if (!currentRoom) return null;

  // Fullscreen Escape Finale overrides active gameplay cleanly
  if (escaped) {
    return <EndingEscapeOverlay activeCase={activeCase} />;
  }

  // Unified Defeat / Death sequence (00:00 timeout or entity catch) overrides any active view
  if (defeatCause !== null) {
    return <DefeatSequenceOverlay activeCase={activeCase} cause={defeatCause} />;
  }

  // Dynamic room scene for Biology Airlock progression: bio_02a -> bio_02b -> bio_16a
  const activeRoomScene: SceneAssetPair =
    isBiology && currentRoom.id === 'bio_room1_airlock'
      ? bioVentPurged
        ? BIO_AIRLOCK_UNLOCKED_SCENE
        : bioPpeEquipped
          ? BIO_AIRLOCK_NOSUIT_SCENE
          : currentRoom.scene
      : currentRoom.scene;

  const activeAmbientHint =
    isBiology && currentRoom.id === 'bio_room1_airlock'
      ? bioVentPurged
        ? 'HEPA purge complete — press green exit button!'
        : bioPpeEquipped && bioCanisterSynthesized
          ? 'Canister ready! Open HEPA console right to purge.'
          : bioPpeEquipped
            ? 'PPE sealed. Explore Wet, Genetics & Micro Labs.'
            : currentRoom.ambientHint
      : currentRoom.ambientHint;

  const lampColor = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const lampCore = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);

  // Alternate Specimen C2 stalking poses cleanly between Wet Lab (bio_09a) and Micro Lab (bio_09b)
  const activeStalkImage =
    isBiology &&
    currentRoom.id === 'bio_room4_microlab' &&
    activeCase.threat.stalkSilhouetteAltImage
      ? activeCase.threat.stalkSilhouetteAltImage
      : activeCase.threat.stalkSilhouetteImage;

  const showWindowStalk =
    intensity === 'horror' &&
    stalkRoomId === currentRoom.id &&
    Boolean(currentRoom.stalkWindowRect) &&
    Boolean(activeStalkImage) &&
    threatPhase === 'calm';

  const cooldownRem = getCooldownRemainingSec();

  return (
    <div className="explore-root" data-threat-phase={threatPhase} data-case-id={activeCase.id}>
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
            scene={activeRoomScene}
            fitMode="cover"
            anaglyphEnabled={anaglyphEnabled}
            stereoScale={stereoScale}
            flashlightOn={flashlightOn}
            ambientLevel={threatPhase === 'passing' ? 0.05 : 0.18}
            lightRadius={0.54}
            dustAmount={0.88}
            shakeIntensity={warningShake}
            flickerOverride={flickerOverride}
            pannable={activeRoomScene.aspect === '21:9' && threatPhase !== 'passing'}
            initialPan={roomInitialPan}
            panRequest={panRequest}
            interactiveLight={true}
            debugCoords={debugCoords}
            wasDragRef={wasDragRef}
            onPanChange={handlePanChange}
            onLightSceneMove={handleLightMove}
            onInteraction={markActive}
          >
            {/* Window Stalking Silhouette (Horror Mode only, behind dirty glass) */}
            {showWindowStalk && currentRoom.stalkWindowRect && activeStalkImage && (
              <WindowStalkOverlay
                windowRect={currentRoom.stalkWindowRect}
                windowClipPath={currentRoom.stalkWindowClipPath}
                silhouetteImage={activeStalkImage}
                lightSceneU={lightSceneUv.u}
                lightSceneV={lightSceneUv.v}
                flashlightOn={flashlightOn}
                onVanishComplete={() => setStalkRoomId(null)}
              />
            )}

            {/* Phase 1 Physics only: Progressive overhead pilot lamps above Primary Airlock blast door */}
            {isPhysics && currentRoom.id === 'room1_airlock' && (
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

            {/* Phase 2 Biology only: subtle pulsing beacon on green Exit Release Button after HEPA Purge */}
            {isBiology && currentRoom.id === 'bio_room1_airlock' && bioVentPurged && (
              <span
                className="bio-exit-ready-pulse"
                data-bio-exit-ready="true"
                aria-hidden="true"
                style={{
                  left: '57.1%',
                  top: '52.0%',
                }}
              />
            )}

            {/* Phase 1 Physics only: collectible room counterweights */}
            {isPhysics && (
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
            )}

            <SilverGlintHotspots
              hotspots={visibleHotspots}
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

          {/* Subtle non-obstructing Level-4 PPE visor corner framing (never blocks HUD or 844x390 controls) */}
          {isBiology && bioPpeEquipped && (
            <div className="bio-ppe-visor-frame" data-ppe-visor="active" aria-hidden="true">
              <span className="ppe-corner ppe-tl" />
              <span className="ppe-corner ppe-tr" />
              <span className="ppe-corner ppe-bl" />
              <span className="ppe-corner ppe-br" />
            </div>
          )}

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
              {threatStripMessage ?? contextMessage ?? activeAmbientHint}
            </span>
          </footer>
        </>
      )}

      {/* Collectible Field Notes overlay synchronized with active case's live RunConfig */}
      <FieldNotesDrawer
        isOpen={fieldNotesOpen}
        caseId={activeCase.id}
        sectorTag={activeCase.sectorTag}
        clues={activeCase.clues}
        collectedClueIds={collectedClueIds}
        activeNoteId={activeNoteId}
        physicsRun={physicsRun}
        biologyRun={biologyRun}
        readableMode={readableNotesMode}
        onSelectNote={selectNote}
        onToggleReadable={toggleReadableNotesMode}
        onClose={closeFieldNotes}
      />

      {/* Active Horror Mode Passing Shadow Overlay (Jumpscare & Game Over handled in DefeatSequenceOverlay) */}
      {intensity === 'horror' && (
        <ThreatOverlays
          activeCase={activeCase}
          threatPhase={threatPhase}
          passDirection={passDirection}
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
          <button type="button" data-qa-btn="caught" onClick={qaTriggerCaught}>
            CAUGHT
          </button>
          <button
            type="button"
            data-qa-btn="win"
            onClick={() => {
              for (const cu of activeCase.closeups) {
                markPuzzleSolved(cu.id);
              }
              triggerEscape();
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
