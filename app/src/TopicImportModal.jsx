import { useEffect, useId, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ClipboardPaste,
  Info,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { AiCost } from '../../src/components/AiPlanUi.jsx';
import { aiApi } from '../../src/lib/aiApi.js';
import { cleanAndNotify, cleanUserText } from '../../src/lib/cleanInput.js';
import { PhotoAiError, PhotoAiNotice } from './photoUi.jsx';
import { PublicIntakePicker, usePublicIntake } from './PublicFilePicker.jsx';
import TopicProposalList from './TopicProposalList.jsx';
import {
  TOPIC_IMPORT_NO_TOPICS_MESSAGE,
  TOPIC_IMPORT_PRIVACY_PHOTO,
  TOPIC_IMPORT_PRIVACY_TEXT,
  applyTopicProposal,
  buildTopicProposal,
  proposalSelectedCount,
  stripListMarkers,
  toggleProposalItem,
  topicLinesFromText,
  updateProposalTitle,
} from './topicImport.js';
import { getSubjectTopics } from './topicList.js';

const MAX_TOPIC_TEXT = 8000;
const FALLBACK_AI = {
  loading: false,
  offline: false,
  hasKey: false,
  limitReached: false,
  providerName: '',
};

function duplicateNotice(built) {
  if (!built?.duplicates) return '';
  const parts = [];
  if (built.mergedDuplicates) {
    parts.push(
      `${built.mergedDuplicates} ${built.mergedDuplicates === 1 ? 'doppelter Vorschlag wurde' : 'doppelte Vorschläge wurden'} zusammengelegt`,
    );
  }
  if (built.existingDuplicates) {
    parts.push(
      `${built.existingDuplicates} ${built.existingDuplicates === 1 ? 'Thema steht' : 'Themen stehen'} schon auf deiner Liste und ${built.existingDuplicates === 1 ? 'wird' : 'werden'} nicht erneut eingetragen`,
    );
  }
  return `${parts.join(' · ')}.`;
}

/**
 * "Themen aus Foto oder Text holen": photo or text goes to the configured AI
 * provider, the answer becomes an editable checklist, and only the confirmed
 * selection is written to the topic list. Without an AI key the pasted text
 * can still be cleaned and added by hand.
 */
export default function TopicImportModal({
  subject,
  learning,
  mutate,
  ai = null,
  quota = null,
  onAiState,
  onRunAiAction,
  onOpenSettings,
  onOpenPlans,
  onImported,
  onClose,
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [mode, setMode] = useState('photo');
  const [text, setText] = useState('');
  const [phase, setPhase] = useState('input');
  const [proposal, setProposal] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [aiError, setAiError] = useState(null);
  const [busy, setBusy] = useState(false);
  const aliveRef = useRef(true);
  const intake = usePublicIntake({ maxFiles: 1, photoOnly: true });

  useEffect(
    () => () => {
      aliveRef.current = false;
    },
    [],
  );

  const aiState = ai && typeof ai === 'object' ? ai : FALLBACK_AI;
  const subjectName = subject?.name || 'dieses Fach';
  const existingTitles = getSubjectTopics(learning, subject?.id).map((topic) => topic.title);
  const readyFile = intake.readyFiles[0] || null;
  const page = readyFile?.pages?.[0] || null;
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const hasKey = Boolean(aiState.hasKey);
  const aiAvailable = Boolean(
    ai && !aiState.loading && !aiState.offline && hasKey && !aiState.limitReached && !quotaBlocked,
  );
  const cleanText = cleanUserText(text, { maxLength: MAX_TOPIC_TEXT }).text.trim();
  const selectedCount = proposalSelectedCount(proposal?.items || []);
  const privacyText = mode === 'photo' ? TOPIC_IMPORT_PRIVACY_PHOTO : TOPIC_IMPORT_PRIVACY_TEXT;
  const photoNoticeManual =
    'Du kannst deinen Text einfügen und die Liste ohne KI übernehmen. Aufzählungszeichen und Nummern entfernt der Helfer.';

  const switchMode = (next) => {
    if (busy || phase === 'review' || next === mode) return;
    setMode(next);
    setError('');
    setAiError(null);
    setNotice('');
  };

  const showProposal = (built) => {
    if (!built.items.length) {
      setError(
        built.duplicates
          ? 'Alle vorgeschlagenen Themen stehen schon auf deiner Liste. Du kannst weitere Themen von Hand eintragen.'
          : TOPIC_IMPORT_NO_TOPICS_MESSAGE,
      );
      return false;
    }
    setProposal(built);
    setPhase('review');
    setError('');
    setAiError(null);
    setNotice(duplicateNotice(built));
    return true;
  };

  const runProposal = async () => {
    if (busy) return;
    setError('');
    setAiError(null);
    const proposalText = cleanAndNotify(text, { maxLength: MAX_TOPIC_TEXT }).trim();
    if (mode === 'photo' && !page) {
      setError('Bitte wähle zuerst ein Foto aus.');
      return;
    }
    if (mode === 'text' && !proposalText) {
      setError('Bitte füge zuerst Text ein.');
      return;
    }
    if (!hasKey) {
      setError(
        'Ohne KI-Schlüssel geht es von Hand: Wechsle zu „Text“, füge deine Liste ein und übernimm sie ohne KI.',
      );
      return;
    }
    if (aiState.loading) {
      setError('Der KI-Zugang wird noch geprüft. Bitte warte einen Moment.');
      return;
    }
    if (aiState.offline) {
      setError('Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Du kannst die Liste ohne KI von Hand übernehmen.');
      return;
    }
    if (quotaBlocked || aiState.limitReached) {
      setError('Das KI-Limit ist erreicht. Du kannst die Liste ohne KI von Hand übernehmen.');
      return;
    }
    setBusy(true);
    const task = () =>
      mode === 'photo'
        ? aiApi.proposeTopics({
            subjectName: subject?.name || '',
            mime: page.mime,
            base64: page.dataBase64,
            fileName: page.name || 'Foto.jpg',
          })
        : aiApi.proposeTopics({
            subjectName: subject?.name || '',
            text: proposalText,
          });
    try {
      const data = await (typeof onRunAiAction === 'function'
        ? onRunAiAction('topics', task)
        : task());
      if (!aliveRef.current) return;
      if (data?.state) onAiState?.(data.state);
      const built = buildTopicProposal(existingTitles, data?.result?.topics || []);
      showProposal(built);
    } catch (err) {
      if (!aliveRef.current) return;
      if (err?.data?.state) onAiState?.(err.data.state);
      const code = err?.code || 'error';
      const message =
        err?.message ||
        'Die KI konnte keine Themen vorschlagen. Bitte versuche es noch einmal oder übernimm die Liste von Hand.';
      setAiError({ message, code });
      if (code === 'missing_key') setError('');
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  };

  const cleanManualText = () => {
    const rawText = cleanAndNotify(text, { maxLength: MAX_TOPIC_TEXT }).trim();
    if (!rawText) {
      setError('Bitte füge zuerst Text ein.');
      return;
    }
    const cleaned = stripListMarkers(rawText);
    if (!cleaned) {
      setError('Bitte füge zuerst Text mit Themenzeilen ein.');
      return;
    }
    setText(cleaned);
    setError('');
    setAiError(null);
    setNotice('Aufzählungszeichen und Nummern entfernt. Du kannst die Liste jetzt übernehmen.');
  };

  const proposeManual = () => {
    setError('');
    setAiError(null);
    const cleanedText = cleanAndNotify(text, { maxLength: MAX_TOPIC_TEXT }).trim();
    const lines = topicLinesFromText(cleanedText);
    if (!lines.length) {
      setError('Bitte füge zuerst Text mit Themenzeilen ein.');
      return;
    }
    showProposal(buildTopicProposal(existingTitles, lines));
  };

  const toggleItem = (id) => {
    setProposal((previous) =>
      previous ? { ...previous, items: toggleProposalItem(previous.items, id) } : previous,
    );
  };

  const editItem = (id, value) => {
    setProposal((previous) =>
      previous ? { ...previous, items: updateProposalTitle(previous.items, id, value) } : previous,
    );
  };

  const confirmProposal = () => {
    if (!proposal) return;
    const result = applyTopicProposal(learning, subject?.id, proposal.items, {
      now: new Date().toISOString(),
    });
    if (result.error) {
      setError(result.error);
      return;
    }
    if (typeof mutate === 'function') mutate(() => ({ learning: result.learning }));
    onImported?.(result);
    onClose?.();
  };

  if (phase === 'review' && proposal) {
    return (
      <Modal
        key="proposal-review"
        title="Vorschlag prüfen"
        subtitle={`Für ${subjectName} · Erst nach „Übernehmen“ landet es in der Stoffliste.`}
        onClose={onClose}
      >
        <div className="topic-import topic-import--review" data-topic-import-review>
          <p className="topic-import__lead">
            Jeder Punkt hat einen Haken. Wähle ab, was du nicht brauchst, und passe Titel bei
            Bedarf an. Nichts wird ungefragt gespeichert.
          </p>
          {notice ? (
            <p className="topic-proposal__note" role="status" data-topic-import-duplicates>
              {notice}
            </p>
          ) : null}
          <TopicProposalList
            items={proposal.items}
            onToggle={toggleItem}
            onRename={editItem}
            label={`Vorschlag für ${subjectName}`}
            idPrefix="proposal"
          />
          {error ? (
            <p className="form-error" role="alert" data-topic-import-error>
              {error}
            </p>
          ) : null}
          <div className="topic-import__actions">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={confirmProposal}
              disabled={busy || selectedCount === 0}
              data-topic-import-confirm
            >
              <Check size={15} aria-hidden="true" />
              {selectedCount === 1 ? '1 Thema übernehmen' : `${selectedCount} Themen übernehmen`}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setPhase('input');
                setProposal(null);
                setError('');
                setNotice('');
              }}
              disabled={busy}
            >
              Zurück
            </button>
          </div>
          {selectedCount === 0 ? (
            <p className="learn-quiet" role="status">
              Wähle mindestens ein Thema aus, um es zu übernehmen.
            </p>
          ) : null}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      key="proposal-input"
      title="Themen aus Foto oder Text holen"
      subtitle={`Für ${subjectName} · Nichts wird ohne deine Bestätigung gespeichert.`}
      onClose={onClose}
    >
      <div className="topic-import" data-topic-import>
        <div className="topic-import__modes learn-type-options learn-type-options--2" role="group" aria-label="Quelle wählen">
          <button
            type="button"
            aria-pressed={mode === 'photo'}
            className={`learn-choice${mode === 'photo' ? ' is-active' : ''}`}
            onClick={() => switchMode('photo')}
            disabled={busy}
            data-topic-import-mode="photo"
          >
            <Camera size={17} aria-hidden="true" />
            <span>
              <strong>Foto</strong>
              <small>Arbeitsblatt, Heftseite oder Stundenplan</small>
            </span>
          </button>
          <button
            type="button"
            aria-pressed={mode === 'text'}
            className={`learn-choice${mode === 'text' ? ' is-active' : ''}`}
            onClick={() => switchMode('text')}
            disabled={busy}
            data-topic-import-mode="text"
          >
            <ClipboardPaste size={17} aria-hidden="true" />
            <span>
              <strong>Text</strong>
              <small>Liste einfügen oder abtippen</small>
            </span>
          </button>
        </div>

        {mode === 'photo' ? (
          <div className="topic-import__source" data-topic-import-source="photo">
            <PublicIntakePicker
              intake={intake}
              disabled={busy}
              privacy=""
              photoOnly
              hint="Ein Foto auswählen – Arbeitsblatt, Heftseite, Stundenplan oder per Kamera aufnehmen."
            />
          </div>
        ) : (
          <div className="topic-import__source" data-topic-import-source="text">
            <label className="topic-import__label" htmlFor={`${uid}-text`}>
              Themen oder Text einfügen
            </label>
            <textarea
              id={`${uid}-text`}
              value={text}
              rows={7}
              maxLength={MAX_TOPIC_TEXT}
              onChange={(event) => {
                setText(event.target.value);
                if (error) setError('');
                if (notice) setNotice('');
              }}
              placeholder={'z. B.\n1. Lineare Funktionen\n- Satz des Pythagoras\n• Quadratische Gleichungen'}
              aria-label="Themen oder Text für den Vorschlag"
              disabled={busy}
            />
            <div className="topic-import__helper-row">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={cleanManualText}
                disabled={busy}
                data-topic-import-clean
              >
                <Sparkles size={15} aria-hidden="true" />
                Aufzählungszeichen und Nummern entfernen
              </button>
            </div>
            <p className="topic-import__hint">
              Der Helfer macht aus Aufzählungen eine saubere Zeilenliste. Du kannst die Liste danach
              prüfen und ohne KI übernehmen.
            </p>
          </div>
        )}

        <p className="topic-import__privacy">
          <ShieldCheck size={15} aria-hidden="true" />
          <span>{privacyText}</span>
        </p>

        <PhotoAiNotice
          ai={aiState}
          quota={quota}
          onOpenSettings={onOpenSettings}
          onOpenPlans={onOpenPlans}
          manualText={photoNoticeManual}
        />

        {notice && phase === 'input' ? (
          <p className="learn-feedback" role="status" data-topic-import-helper-note>
            {notice}
          </p>
        ) : null}

        {error ? (
          <p className="form-error" role="alert" data-topic-import-error>
            {error}
          </p>
        ) : null}
        <PhotoAiError
          message={aiError?.message || ''}
          code={aiError?.code}
          onOpenSettings={onOpenSettings}
          onOpenPlans={onOpenPlans}
        />

        <div className="topic-import__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={runProposal}
            disabled={busy || intake.preparing}
            data-topic-import-propose
          >
            {busy ? (
              <>
                <Sparkles size={15} aria-hidden="true" className="learn-spin" />
                KI liest …
              </>
            ) : (
              <>
                <Sparkles size={15} aria-hidden="true" />
                Vorschlag holen
              </>
            )}
          </button>
          {mode === 'text' ? (
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={proposeManual}
              disabled={busy}
              data-topic-import-manual
            >
              Liste ohne KI übernehmen
            </button>
          ) : null}
        </div>
        <div className="topic-import__foot">
          <AiCost quota={quota} cost={1} />
          <span className="topic-import__hint">
            {aiAvailable
              ? 'Die KI schlägt nur Themen vor. Du entscheidest, was übernommen wird.'
              : 'Ohne KI geht es von Hand: Text einfügen, Helfer nutzen und die Liste übernehmen.'}
          </span>
        </div>

        <p className="topic-import__examples">
          <Info size={14} aria-hidden="true" />
          <span>
            Geeignet sind Arbeitsblätter, Heftseiten mit Themenlisten, Inhaltsverzeichnisse und
            Stundenplan-Fotos. Doppelte Themen werden erkannt und zusammengelegt.
          </span>
        </p>
      </div>
    </Modal>
  );
}
