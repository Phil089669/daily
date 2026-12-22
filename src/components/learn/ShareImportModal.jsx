import { useEffect, useState } from 'react';
import { CheckCircle2, Info, Share2 } from 'lucide-react';
import Modal from '../Modal.jsx';
import {
  addSharedArtifact,
  decodeShareCode,
  findDuplicateSharedArtifact,
  libraryKindLabel,
} from '../../lib/library.js';

function dateLabel(value) {
  const date = new Date(value || '');
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/**
 * Opens a share code/link, previews what is inside and saves it locally without
 * generating anything. Used by "Meine Materialien" and by ?material= links.
 */
export default function ShareImportModal({
  initialCode = '',
  learning,
  mutate,
  onImported,
  onClose,
}) {
  const [input, setInput] = useState(initialCode || '');
  const [decoded, setDecoded] = useState(null);
  const [error, setError] = useState('');
  const [duplicate, setDuplicate] = useState(null);
  const [done, setDone] = useState(false);

  const decode = (value) => {
    const result = decodeShareCode(value);
    if (!result.ok) {
      setDecoded(null);
      setDuplicate(null);
      setError(result.error);
      return;
    }
    setError('');
    setDecoded(result.artifact);
    const existing = findDuplicateSharedArtifact(learning, result.artifact);
    setDuplicate(existing);
    setDone(false);
  };

  useEffect(() => {
    if (initialCode) decode(initialCode);
    // Decode the link target once when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleImport = () => {
    if (!decoded || duplicate) return;
    const next = addSharedArtifact(learning, decoded);
    const imported = next.library[0] || decoded;
    mutate({ learning: next });
    setDone(true);
    if (onImported) onImported(imported);
  };

  return (
    <Modal
      title="Material teilen oder öffnen"
      subtitle="Code oder Link einfügen. Der Inhalt reist mit und wird nicht neu erzeugt."
      onClose={onClose}
      size="lg"
    >
      <div className="form-stack">
        {!decoded && !done ? (
          <>
            <div className="field">
              <label htmlFor="learn-share-input">Teilen-Code oder Link</label>
              <textarea
                id="learn-share-input"
                rows={4}
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  setError('');
                }}
                placeholder="DCL1.… oder https://…/?material=DCL1.…"
                spellCheck={false}
                autoComplete="off"
                data-autofocus
              />
            </div>
            <div className="learn-hint" role="note">
              <Info size={17} aria-hidden="true" />
              <div>
                <p>
                  Codes werden vor dem Öffnen geprüft (Länge, Typen, Grenzen). Es werden keine
                  KI-Aufrufe ausgelöst.
                </p>
              </div>
            </div>
          </>
        ) : null}

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        {decoded && !done ? (
          <div className="learn-share-preview">
            <span className="learn-pill tone-sky">{libraryKindLabel(decoded.kind)}</span>
            <h3 className="learn-section-title">{decoded.title}</h3>
            <p className="learn-quiet">
              {decoded.subjectName ? `${decoded.subjectName} · ` : ''}
              {dateLabel(decoded.createdAt)}
              {' · '}
              {decoded.kind === 'quiz'
                ? `${decoded.questions.length} ${decoded.questions.length === 1 ? 'Frage' : 'Fragen'}`
                : `${decoded.cards.length} ${decoded.cards.length === 1 ? 'Karte' : 'Karten'}`}
            </p>
            {decoded.sources.length ? (
              <p className="learn-quiet">
                Quelle: {decoded.sources.map((source) => source.title).join(' · ')}
              </p>
            ) : null}
            {decoded.kind === 'quiz' ? (
              <p className="learn-quiet">
                Enthält {decoded.questions.filter((question) => question.type === 'mc').length}{' '}
                Auswahlfragen und {decoded.questions.filter((question) => question.type === 'open').length}{' '}
                freie Fragen.
              </p>
            ) : null}
            {duplicate ? (
              <div className="learn-hint" role="status">
                <CheckCircle2 size={17} aria-hidden="true" />
                <div>
                  <p>
                    Das ist schon in deinen Materialien: „{duplicate.title}“. Es wird keine zweite
                    Kopie angelegt.
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {done ? (
          <div className="learn-practice-done" role="status">
            <span className="learn-practice-done__icon tone-teal" aria-hidden="true">
              <CheckCircle2 size={26} />
            </span>
            <h3>In Meine Materialien gespeichert</h3>
            <p>Der Inhalt ist jetzt auf diesem Gerät und kann ohne KI wiederholt werden.</p>
          </div>
        ) : null}

        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            {done ? 'Schließen' : 'Abbrechen'}
          </button>
          {!done ? (
            <button
              type="button"
              className="btn btn--soft"
              onClick={() => decode(input)}
              disabled={!input.trim()}
            >
              <Share2 size={16} aria-hidden="true" />
              Prüfen
            </button>
          ) : null}
          {decoded && !done && !duplicate ? (
            <button type="button" className="btn btn--primary" onClick={handleImport}>
              In Dayclear übernehmen
            </button>
          ) : null}
          {decoded && !done && duplicate ? (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                if (onImported) onImported(duplicate, duplicate.id);
                else onClose();
              }}
            >
              Vorhandenes öffnen
            </button>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
