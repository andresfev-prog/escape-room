import { useEffect } from 'preact/hooks';
import type { ClueDefinition } from '../../cases/types';
import type { PhysicsRunConfig } from '../../cases/physics-blackout/rngGenerator';
import type { BiologyRunConfig } from '../../cases/biology-outbreak/rngGenerator';
import { resolveClueCopy } from '../../cases/physics-blackout/clueContent';
import { resolveBiologyClueCopy } from '../../cases/biology-outbreak/clueContent';
import { audioEngine } from '../audio/OfflineAudioEngine';
import { ClueDiagram } from './ClueDiagrams';

interface FieldNotesDrawerProps {
  isOpen: boolean;
  caseId: string;
  sectorTag?: string;
  clues: ClueDefinition[];
  collectedClueIds: string[];
  activeNoteId: string | null;
  physicsRun: PhysicsRunConfig;
  biologyRun: BiologyRunConfig;
  readableMode: boolean;
  onSelectNote: (clueId: string) => void;
  onToggleReadable: () => void;
  onClose: () => void;
}

/**
 * Collectible Field Notes binder (starts empty — zero prefilled manuals).
 * Reuses the real physical paper textures across Physics & Biology with strict
 * .fn-paper-safe-box viewports and routes copy/diagrams cleanly by active caseId.
 */
export function FieldNotesDrawer({
  isOpen,
  caseId,
  sectorTag,
  clues,
  collectedClueIds,
  activeNoteId,
  physicsRun,
  biologyRun,
  readableMode,
  onSelectNote,
  onToggleReadable,
  onClose,
}: FieldNotesDrawerProps) {
  const isBiology = caseId === 'biology-outbreak';
  const difficulty = isBiology ? biologyRun.difficulty : physicsRun.difficulty;
  const stampLabel = sectorTag ?? (isBiology ? 'BIO-CONTAINMENT C2' : 'SUB-LEVEL B4');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const availableForDifficulty = clues.filter(
    (c) => !c.difficultyOnly || c.difficultyOnly === difficulty
  );
  const collectedClues = availableForDifficulty.filter((c) =>
    collectedClueIds.includes(c.id)
  );
  const activeClue =
    collectedClues.find((c) => c.id === activeNoteId) ??
    collectedClues[collectedClues.length - 1] ??
    null;

  const copy = activeClue
    ? isBiology
      ? resolveBiologyClueCopy(activeClue, biologyRun)
      : resolveClueCopy(activeClue, physicsRun)
    : null;
  const isBlueprint = activeClue?.paperStyle === 'blueprint';
  const useLightInk = readableMode || Boolean(isBlueprint);

  return (
    <div
      className="field-notes-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Field Notes Binder"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="field-notes-sheet">
        <header className="field-notes-header">
          <div className="field-notes-title-group">
            <span className="fn-eyebrow">FIELD NOTES // COLLECTED EVIDENCE</span>
            <span className="fn-count">
              {collectedClues.length} / {availableForDifficulty.length} FOUND
            </span>
          </div>

          <div className="field-notes-actions">
            {activeClue && (
              <button
                type="button"
                className={`fn-btn ${readableMode ? 'is-active' : ''}`}
                aria-pressed={readableMode}
                onClick={() => {
                  audioEngine.play('paper_pickup');
                  onToggleReadable();
                }}
              >
                {readableMode ? 'PAPER VIEW' : 'READABLE VIEW'}
              </button>
            )}
            <button
              type="button"
              className="fn-btn fn-close-btn"
              onClick={() => {
                audioEngine.play('paper_pickup');
                onClose();
              }}
            >
              CLOSE ✕
            </button>
          </div>
        </header>

        {collectedClues.length === 0 ? (
          <div className="field-notes-empty">
            <p className="fn-empty-title">BINDER EMPTY</p>
            <p className="fn-empty-sub">
              {isBiology
                ? 'Search airlock notices, lab benches, biosafety hoods, and clipboards across Sector C2 for lab notes. Notes remain accessible inside machine close-ups.'
                : 'Search lockers, turbine clipboards, drawers, and archive desks for physical notes. Collected schematics remain accessible inside machine close-ups.'}
            </p>
          </div>
        ) : (
          <div className="field-notes-body">
            <nav className="fn-tabs" aria-label="Collected notes">
              {collectedClues.map((clue) => {
                const selected = activeClue?.id === clue.id;
                return (
                  <button
                    key={clue.id}
                    type="button"
                    className={`fn-tab ${selected ? 'is-selected' : ''}`}
                    aria-current={selected ? 'page' : undefined}
                    onClick={() => {
                      audioEngine.play('paper_pickup');
                      onSelectNote(clue.id);
                    }}
                  >
                    <span className="fn-tab-code">{clue.code}</span>
                    <span className="fn-tab-name">{clue.title}</span>
                    <span className="fn-tab-room">{clue.foundInLabel}</span>
                  </button>
                );
              })}
            </nav>

            {activeClue && copy && (
              <section className="fn-viewer" aria-label={activeClue.title}>
                {readableMode ? (
                  <article className="fn-readable-card">
                    <div className="fn-readable-meta">
                      <span>{activeClue.code}</span>
                      <span>{activeClue.foundInLabel}</span>
                    </div>
                    <h2>{copy.heading}</h2>
                    <p className="fn-readable-summary">{copy.summary}</p>
                    <div className="fn-diagram-frame is-readable">
                      <ClueDiagram
                        kind={activeClue.diagram}
                        physicsRun={physicsRun}
                        biologyRun={biologyRun}
                        lightInk={true}
                      />
                    </div>
                    {copy.bullets.length > 0 && (
                      <ul className="fn-readable-list">
                        {copy.bullets.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    )}
                    <p className="fn-readable-callout">{copy.callout}</p>
                  </article>
                ) : (
                  <div className={`fn-paper-stage paper-${activeClue.paperStyle}`}>
                    <img
                      src={activeClue.paperImage}
                      alt=""
                      className="fn-paper-bg"
                      draggable={false}
                    />
                    {/* Strictly bounded inset safe print box: scrolls internally without ever crossing clip/borders */}
                    <div
                      className={`fn-paper-safe-box ${isBlueprint ? 'ink-blueprint' : 'ink-paper'}`}
                    >
                      <div className="fn-paper-meta">
                        <span>{activeClue.code}</span>
                        <span>{stampLabel}</span>
                      </div>
                      <h2 className="fn-paper-heading">{copy.heading}</h2>
                      <p className="fn-paper-summary">{copy.summary}</p>
                      <div className="fn-diagram-frame">
                        <ClueDiagram
                          kind={activeClue.diagram}
                          physicsRun={physicsRun}
                          biologyRun={biologyRun}
                          lightInk={useLightInk}
                        />
                      </div>
                      {copy.bullets.length > 0 && (
                        <ul className="fn-paper-bullets">
                          {copy.bullets.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      )}
                      <p className="fn-paper-callout">{copy.callout}</p>
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
