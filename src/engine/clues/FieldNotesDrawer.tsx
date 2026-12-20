import { useEffect } from 'preact/hooks';
import type { ClueDefinition } from '../../cases/types';
import type { PhysicsRunConfig } from '../../cases/physics-blackout/rngGenerator';
import { resolveClueCopy } from '../../cases/physics-blackout/clueContent';
import { audioEngine } from '../audio/OfflineAudioEngine';
import { ClueDiagram } from './ClueDiagrams';

interface FieldNotesDrawerProps {
  isOpen: boolean;
  clues: ClueDefinition[];
  collectedClueIds: string[];
  activeNoteId: string | null;
  physicsRun: PhysicsRunConfig;
  readableMode: boolean;
  onSelectNote: (clueId: string) => void;
  onToggleReadable: () => void;
  onClose: () => void;
}

/**
 * Collectible Field Notes binder (starts empty — zero prefilled manuals).
 * Uses strict absolute .fn-paper-safe-box viewports inside each real Google Flow paper
 * so text can NEVER touch torn fibers, overlap the rusty binder clip, or cross the white
 * blueprint frame. Uses Special Elite typewriter ink in Paper View and IBM Plex Sans in Readable View.
 */
export function FieldNotesDrawer({
  isOpen,
  clues,
  collectedClueIds,
  activeNoteId,
  physicsRun,
  readableMode,
  onSelectNote,
  onToggleReadable,
  onClose,
}: FieldNotesDrawerProps) {
  const { difficulty } = physicsRun;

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

  const copy = activeClue ? resolveClueCopy(activeClue, physicsRun) : null;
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
              Search lockers, turbine clipboards, drawers, and archive desks for physical notes.
              Collected schematics remain accessible inside machine close-ups.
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
                        <span>SUB-LEVEL B4</span>
                      </div>
                      <h2 className="fn-paper-heading">{copy.heading}</h2>
                      <p className="fn-paper-summary">{copy.summary}</p>
                      <div className="fn-diagram-frame">
                        <ClueDiagram
                          kind={activeClue.diagram}
                          physicsRun={physicsRun}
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
