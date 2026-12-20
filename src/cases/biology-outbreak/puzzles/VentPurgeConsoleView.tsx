import { useEffect, useRef, useState } from 'preact/hooks';
import { DIEGETIC_PALETTE, toDuboisOverlayColor } from '../../../engine/renderer/duboisColor';
import { audioEngine } from '../../../engine/audio/OfflineAudioEngine';

interface VentPurgeConsoleViewProps {
  ppeEquipped: boolean;
  canisterSynthesized: boolean;
  canisterDocked: boolean;
  purged: boolean;
  anaglyphEnabled: boolean;
  onDockCanister: () => void;
  onCompletePurge: () => void;
  onStepBackAfterPurge: () => void;
  onNoise: (kind: 'bio_purge_blocked', intensity?: number) => void;
  onStatusChange: (msg: string) => void;
}

// Visually calibrated on bio_17_closeup_ventpurge_rgb.webp (1600 x 900)
const SCREEN_RECT = { x: 598, y: 238, w: 404, h: 138 };
const BAY_RECT = { x: 560, y: 474, w: 196, h: 294 };
const LEVER_SLOT = { x: 924, y: 468, w: 112, h: 300 };

export function VentPurgeConsoleView({
  ppeEquipped,
  canisterSynthesized,
  canisterDocked,
  purged,
  anaglyphEnabled,
  onDockCanister,
  onCompletePurge,
  onStepBackAfterPurge,
  onNoise,
  onStatusChange,
}: VentPurgeConsoleViewProps) {
  const [purgingAnim, setPurgingAnim] = useState(false);
  const [ppeWarningFlash, setPpeWarningFlash] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const colBone = toDuboisOverlayColor(DIEGETIC_PALETTE.boneWhite, anaglyphEnabled);
  const colAmber = toDuboisOverlayColor(DIEGETIC_PALETTE.amberMuted, anaglyphEnabled);
  const colPhosphor = toDuboisOverlayColor(DIEGETIC_PALETTE.phosphorSoft, anaglyphEnabled);
  const colSteel = toDuboisOverlayColor(DIEGETIC_PALETTE.steelLight, anaglyphEnabled);
  const colAlert = toDuboisOverlayColor(DIEGETIC_PALETTE.alertMuted, anaglyphEnabled);

  const handleDock = () => {
    if (purged || purgingAnim) return;
    if (!canisterSynthesized) {
      audioEngine.play('click_metal');
      onStatusChange('NO CANISTER — Complete Stages 1 → 2 → 3 to synthesize C2 Neutralizing Canister.');
      return;
    }
    if (!canisterDocked) {
      audioEngine.play('latch_unlock', -0.15);
      onDockCanister();
      onStatusChange(
        ppeEquipped
          ? 'C2 Canister docked & pressurized! Pull VENT PURGE lever on the right.'
          : 'C2 Canister docked! Equip Level-4 PPE suit from Airlock cabinet before pulling VENT PURGE.'
      );
    }
  };

  const handlePullLever = () => {
    if (purged || purgingAnim) return;

    // Mandatory PPE safety interlock check
    if (!ppeEquipped) {
      setPpeWarningFlash(true);
      audioEngine.play('bolt_clang');
      onNoise('bio_purge_blocked', 0.25);
      onStatusChange('PURGE BLOCKED — Equip Level-4 PPE suit from the Airlock cabinet first!');
      return;
    }

    if (!canisterSynthesized) {
      audioEngine.play('bolt_clang');
      onStatusChange('PURGE BLOCKED — Synthesize C2 Neutralizing Canister in Microbiology Lab first.');
      return;
    }

    if (!canisterDocked) {
      audioEngine.play('click_metal');
      onStatusChange('Dock the C2 Neutralizing Canister into the left bay before pulling VENT PURGE.');
      return;
    }

    setPpeWarningFlash(false);
    setPurgingAnim(true);
    audioEngine.play('vent_purge');
    onStatusChange('HEPA VENT PURGE ACTIVE — Neutralizing Specimen C2 & unlocking Airlock...');
    onCompletePurge();

    // Return automatically to green-lit Airlock (bio_16a) so player can press the green exit button
    timerRef.current = window.setTimeout(() => {
      onStepBackAfterPurge();
    }, 1750);
  };

  const leverDown = purged || purgingAnim;
  const leverY = leverDown ? 684 : 520;
  const readyToPurge = ppeEquipped && canisterDocked && !purged;

  return (
    <svg
      viewBox="0 0 1600 900"
      className="machine-svg-overlay"
      role="group"
      aria-label="HEPA Vent Purge Console interactive panel"
    >
      {/* 1. Top Dark Status Screen */}
      <g>
        <rect
          x={SCREEN_RECT.x}
          y={SCREEN_RECT.y}
          width={SCREEN_RECT.w}
          height={SCREEN_RECT.h}
          rx="6"
          fill="#091012"
          fillOpacity="0.9"
          stroke={purged || purgingAnim ? colPhosphor : ppeWarningFlash ? colAlert : colSteel}
          strokeWidth="2.2"
        />
        <text x={SCREEN_RECT.x + 18} y={SCREEN_RECT.y + 30} fill={colSteel} fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">
          HEPA VENT PURGE INTERLOCK · C2-01
        </text>
        <text
          x={SCREEN_RECT.x + 18}
          y={SCREEN_RECT.y + 62}
          fill={ppeEquipped ? colPhosphor : colAlert}
          fontSize="17"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          1. LEVEL-4 PPE SUIT: {ppeEquipped ? 'SEALED ✓' : 'MISSING ✖'}
        </text>
        <text
          x={SCREEN_RECT.x + 18}
          y={SCREEN_RECT.y + 92}
          fill={canisterDocked ? colPhosphor : canisterSynthesized ? colAmber : colSteel}
          fontSize="17"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          2. C2 CANISTER: {canisterDocked ? 'DOCKED ✓' : canisterSynthesized ? 'READY (TAP BAY)' : 'NOT SYNTHESIZED'}
        </text>
        <text
          x={SCREEN_RECT.x + 18}
          y={SCREEN_RECT.y + 122}
          fill={purged || purgingAnim ? colPhosphor : ppeWarningFlash ? colAlert : readyToPurge ? colAmber : colBone}
          fontSize="14.5"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {purged || purgingAnim
            ? 'STRAIN C2 NEUTRALIZED — EXIT BUTTON GREEN'
            : ppeWarningFlash
              ? 'BLOCKED: EQUIP PPE SUIT IN AIRLOCK FIRST!'
              : readyToPurge
                ? 'INTERLOCK CLEAR — PULL VENT PURGE LEVER'
                : 'COMPLETE INTERLOCKS 1 & 2 TO PURGE'}
        </text>
      </g>

      {/* 2. Bottom-Left Hinged Cylindrical Canister Bay */}
      <g
        role="button"
        tabIndex={0}
        aria-label={
          canisterDocked
            ? 'C2 Neutralizing Canister docked'
            : canisterSynthesized
              ? 'Dock C2 Neutralizing Canister into HEPA bay'
              : 'Empty HEPA canister bay'
        }
        style={{ cursor: canisterSynthesized && !canisterDocked ? 'pointer' : 'default' }}
        onClick={handleDock}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleDock();
          }
        }}
      >
        {canisterDocked ? (
          <g>
            {/* Pressurized C2 Neutralizing Canister locked inside cylindrical bay */}
            <rect
              x={BAY_RECT.x + 28}
              y={BAY_RECT.y + 34}
              width="140"
              height="222"
              rx="18"
              fill="#16272b"
              fillOpacity="0.94"
              stroke={purged || purgingAnim ? colPhosphor : colAmber}
              strokeWidth="3.2"
            />
            <rect x={BAY_RECT.x + 56} y={BAY_RECT.y + 18} width="84" height="22" rx="4" fill="#2e3d42" stroke={colSteel} strokeWidth="1.8" />
            <rect
              x={BAY_RECT.x + 44}
              y={BAY_RECT.y + 84}
              width="108"
              height="104"
              rx="6"
              fill={purged || purgingAnim ? colPhosphor : colAmber}
              fillOpacity="0.22"
              stroke={purged || purgingAnim ? colPhosphor : colAmber}
              strokeWidth="1.6"
            />
            <text x={BAY_RECT.x + 98} y={BAY_RECT.y + 132} textAnchor="middle" fill={colBone} fontSize="28" fontFamily="var(--font-mono)" fontWeight="700">
              C2
            </text>
            <text
              x={BAY_RECT.x + 98}
              y={BAY_RECT.y + 162}
              textAnchor="middle"
              fill={purged || purgingAnim ? colPhosphor : colAmber}
              fontSize="13.5"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              {purged || purgingAnim ? 'PURGED ✓' : 'LOCKED'}
            </text>
          </g>
        ) : (
          <g>
            <rect
              x={BAY_RECT.x + 18}
              y={BAY_RECT.y + 36}
              width="160"
              height="220"
              rx="14"
              fill="#0b1113"
              fillOpacity={canisterSynthesized ? 0.72 : 0.45}
              stroke={canisterSynthesized ? colAmber : colSteel}
              strokeWidth={canisterSynthesized ? 3 : 1.6}
              strokeDasharray="8 6"
            />
            <text
              x={BAY_RECT.x + 98}
              y={BAY_RECT.y + 138}
              textAnchor="middle"
              fill={canisterSynthesized ? colBone : colSteel}
              fontSize="18"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              {canisterSynthesized ? 'TAP TO DOCK' : 'EMPTY BAY'}
            </text>
            <text
              x={BAY_RECT.x + 98}
              y={BAY_RECT.y + 166}
              textAnchor="middle"
              fill={canisterSynthesized ? colAmber : colSteel}
              fontSize="13.5"
              fontFamily="var(--font-mono)"
            >
              {canisterSynthesized ? 'C2 CANISTER' : 'NEED STAGE 03'}
            </text>
          </g>
        )}
      </g>

      {/* 3. Bottom-Right Vertical Heavy VENT PURGE Lever */}
      <g
        role="button"
        tabIndex={0}
        aria-label="Pull HEPA Vent Purge lever"
        style={{ cursor: purged ? 'default' : 'pointer' }}
        onClick={handlePullLever}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handlePullLever();
          }
        }}
      >
        {/* Invisible generous touch hitbox around vertical slot */}
        <rect x={LEVER_SLOT.x - 16} y={LEVER_SLOT.y - 10} width={LEVER_SLOT.w + 32} height={LEVER_SLOT.h + 20} fill="transparent" />

        {/* Engraved VENT PURGE label plate above slot */}
        <rect x={LEVER_SLOT.x - 14} y={LEVER_SLOT.y - 34} width="140" height="28" rx="4" fill="#0b1113" fillOpacity="0.9" stroke={readyToPurge ? colAmber : colSteel} strokeWidth="1.5" />
        <text x={LEVER_SLOT.x + 56} y={LEVER_SLOT.y - 15} textAnchor="middle" fill={readyToPurge ? colAmber : colBone} fontSize="14.5" fontFamily="var(--font-mono)" fontWeight="700">
          VENT PURGE
        </text>

        {/* Lever shaft */}
        <rect x={LEVER_SLOT.x + 48} y={leverDown ? 598 : 532} width="16" height="92" rx="4" fill="#465258" stroke={colSteel} strokeWidth="1.6" />

        {/* Heavy metallic T-handle */}
        <rect
          x={LEVER_SLOT.x + 6}
          y={leverY - 22}
          width="100"
          height="44"
          rx="8"
          fill={purged || purgingAnim ? colPhosphor : readyToPurge ? colAmber : '#232c30'}
          fillOpacity={purged || purgingAnim ? 0.35 : readyToPurge ? 0.32 : 0.94}
          stroke={purged || purgingAnim ? colPhosphor : ppeWarningFlash ? colAlert : readyToPurge ? colAmber : colSteel}
          strokeWidth="3"
        />
        <text
          x={LEVER_SLOT.x + 56}
          y={leverY + 6}
          textAnchor="middle"
          fill={colBone}
          fontSize="15.5"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {leverDown ? 'PURGED' : 'PULL ↓'}
        </text>
      </g>
    </svg>
  );
}
