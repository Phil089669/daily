import { Sparkles } from 'lucide-react';
import { AiCost } from '../../../src/components/AiPlanUi.jsx';
import { PhotoAiError } from '../photoUi.jsx';
import TopicProposalList from '../TopicProposalList.jsx';
import { MATERIAL_PRACTICE_AI_COST } from '../materialPractice.js';
import { toggleProposalItem, updateProposalTitle } from '../topicImport.js';

/** Optional AI topic proposal with cards/quiz selection for this material. */
export default function MaterialTopicSection({
  hasSourceText,
  mode,
  aiReady,
  hasKey,
  quotaBlocked,
  quota,
  busy,
  recognizing,
  intakePreparing,
  topicProposal,
  setTopicProposal,
  topicBusy,
  topicError,
  setTopicError,
  topicNotice,
  setTopicNotice,
  autoPractice,
  setAutoPractice,
  selectedTopics,
  canAutoPractice,
  autoPracticeOn,
  onSuggestTopics,
  onOpenSettings,
  onOpenPlans,
}) {
  return (
    <section
      className="topic-material-topics"
      data-material-topics
      aria-labelledby="material-topics-title"
    >
      <div className="topic-material-topics__head">
        <span className="icon-tile tone-violet" aria-hidden="true">
          <Sparkles size={17} />
        </span>
        <div>
          <h3 id="material-topics-title">Themen vorschlagen &amp; Lernkarten bauen</h3>
          <p>
            Die KI schlägt Themen aus diesem Material vor. Du wählst per Haken, was passt –
            daraus entstehen Karteikarten und ein Quiz.
          </p>
        </div>
      </div>
      {!hasSourceText ? (
        <p className="learn-quiet" data-material-topics-hint>
          {mode === 'files'
            ? 'Erkenne zuerst den Text aus dem Foto oder PDF. Danach kann die KI Themen vorschlagen.'
            : 'Füge zuerst Text ein. Danach kann die KI Themen vorschlagen.'}
        </p>
      ) : null}
      {!topicProposal ? (
        <>
          {hasSourceText ? (
            <div className="topic-material-topics__actions">
              <span className="ai-action-stack">
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={onSuggestTopics}
                  disabled={
                    !aiReady || !hasSourceText || topicBusy || busy || recognizing || intakePreparing
                  }
                  data-material-topics-suggest
                >
                  <Sparkles size={15} aria-hidden="true" />
                  {topicBusy ? 'Themen werden vorgeschlagen …' : 'Themen vorschlagen'}
                </button>
                <AiCost quota={quota} />
              </span>
              <span className="learn-quiet">1 Aktion</span>
            </div>
          ) : null}
          {hasSourceText && !aiReady ? (
            <p className="learn-quiet">
              {!hasKey
                ? 'Für den Themenvorschlag fehlt ein KI-Schlüssel. Du kannst das Material normal speichern.'
                : 'Für den Themenvorschlag sind gerade keine KI-Aktionen verfügbar. Du kannst das Material normal speichern.'}
            </p>
          ) : null}
        </>
      ) : (
        <div className="topic-material-topics__proposal" data-material-topics-proposal>
          <p className="learn-quiet">
            Hake an, was zu diesem Material gehört. Titel kannst du anpassen. Erst mit dem
            Speichern wird etwas angelegt.
          </p>
          {topicNotice ? (
            <p className="topic-proposal__note" role="status" data-material-topics-note>
              {topicNotice}
            </p>
          ) : null}
          <TopicProposalList
            items={topicProposal.items}
            onToggle={(id) =>
              setTopicProposal((previous) =>
                previous
                  ? { ...previous, items: toggleProposalItem(previous.items, id) }
                  : previous,
              )
            }
            onRename={(id, value) =>
              setTopicProposal((previous) =>
                previous
                  ? { ...previous, items: updateProposalTitle(previous.items, id, value) }
                  : previous,
              )
            }
            label="Themenvorschlag für dieses Material"
            idPrefix="material-proposal"
          />
          <label
            className={`learn-check-item topic-material-topics__auto${
              canAutoPractice ? '' : ' is-disabled'
            }`}
          >
            <input
              type="checkbox"
              checked={autoPracticeOn}
              disabled={!canAutoPractice}
              onChange={(event) => setAutoPractice(event.target.checked)}
              data-material-topics-auto
            />
            <span className="learn-check-item__text">
              <strong>Karteikarten und Quiz für diese Themen erstellen</strong>
              <small>
                {selectedTopics.length === 1 ? '1 Thema' : `${selectedTopics.length} Themen`} ·
                kostet {MATERIAL_PRACTICE_AI_COST} Aktionen
              </small>
            </span>
          </label>
          {!canAutoPractice ? (
            <p className="learn-quiet" role="status">
              {!selectedTopics.length
                ? 'Wähle mindestens ein Thema aus, wenn Karteikarten und Quiz entstehen sollen.'
                : 'Für Karteikarten und Quiz fehlen KI-Aktionen oder der Schlüssel. Du kannst das Material trotzdem speichern.'}
            </p>
          ) : null}
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              setTopicProposal(null);
              setTopicError(null);
              setTopicNotice('');
            }}
            disabled={busy || topicBusy}
          >
            Andere Themen vorschlagen
          </button>
        </div>
      )}
      <PhotoAiError
        message={topicError?.message}
        code={topicError?.code}
        onOpenSettings={onOpenSettings}
        onOpenPlans={onOpenPlans}
      />
    </section>
  );
}
