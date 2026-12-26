import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileText,
  Info,
  ListChecks,
  PenLine,
  Printer,
  Quote,
  Save,
} from 'lucide-react';
import SchreibtrainingPrintSheet from './SchreibtrainingPrintSheet.jsx';
import {
  SCHREIBTRAINING_CLASS,
  SCHREIBTRAINING_NOTE,
  schreibtrainingBySubject,
  schreibtrainingSort,
} from './schreibtrainingData.js';
import {
  WRITING_SECONDS_MAX,
  WRITING_TEXT_MAX,
  cleanWritingChecklist,
  commitWritingDraft,
  countWords,
  createWritingDraft,
  formatWritingDate,
  formatWritingTime,
  loadWritingStore,
  saveWritingStore,
  writingDraftSummary,
} from './schreibtraining.js';
import './css/schreibtraining.css';

/**
 * Runde 41: Schreibtraining für Deutsch und Englisch als eigener Bereich neben
 * den Probeläufen. Aufgabe, Aufbau, Satzanfänge, Beispieltext und Prüfliste
 * helfen beim Selbstprüfen. Die App zählt nur Wörter und Schreibzeit, speichert
 * den Text lokal und druckt Text plus Prüfliste als A4-Blatt. Sie benotet Stil
 * und Inhalt nicht.
 */
export default function PublicSchreibtraining() {
  const subjects = useMemo(() => schreibtrainingBySubject(), []);
  const [store, setStore] = useState(() => loadWritingStore());
  const [activeId, setActiveId] = useState('');
  const [text, setText] = useState('');
  const [checklist, setChecklist] = useState({});
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [status, setStatus] = useState({ tone: '', text: '' });
  const [printJob, setPrintJob] = useState(null);
  const workspaceRef = useRef(null);

  const activeSort = activeId ? schreibtrainingSort(activeId) : null;
  const storedDraft = activeId ? store.drafts[activeId] : null;
  const baseSeconds = storedDraft?.writingSeconds || 0;
  const liveSeconds = Math.min(WRITING_SECONDS_MAX, baseSeconds + sessionSeconds);
  const words = useMemo(() => countWords(text), [text]);
  const checklistItems = activeSort?.pruefliste || [];
  const checkedCount = checklistItems.filter((item) => checklist[item.id] === true).length;

  // Aktive Schreibzeit: läuft nur, solange der Schreibplatz offen ist und die
  // Seite sichtbar ist. Sie wird beim Speichern oder Verlassen mitgesichert.
  useEffect(() => {
    if (!activeId || typeof window === 'undefined') return undefined;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        setSessionSeconds((value) => Math.min(WRITING_SECONDS_MAX, value + 1));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeId]);

  // A4-Druck über window.print; das Blatt bleibt bis afterprint oder Fallback stehen.
  useEffect(() => {
    if (!printJob) return undefined;
    let closed = false;
    let fallback = 0;
    const clear = () => {
      if (closed) return;
      closed = true;
      setPrintJob(null);
    };
    window.addEventListener('afterprint', clear);
    const timer = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        clear();
        return;
      }
      if (!closed) fallback = window.setTimeout(clear, 3000);
    }, 90);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(fallback);
      window.removeEventListener('afterprint', clear);
    };
  }, [printJob]);

  function persistDraft(nextText, nextChecklist) {
    if (!activeSort) return { ok: false, total: 0, nextStore: store };
    const nextStore = commitWritingDraft(
      store,
      activeId,
      { text: nextText, checklist: nextChecklist, addSeconds: sessionSeconds },
      new Date(),
    );
    const ok = saveWritingStore(nextStore);
    if (ok) {
      setStore(nextStore);
      setSessionSeconds(0);
    }
    const total = nextStore.drafts[activeId]?.writingSeconds || 0;
    return { ok, total, nextStore };
  }

  function openSort(sortId) {
    const sort = schreibtrainingSort(sortId);
    if (!sort) return;
    const draft = store.drafts[sortId] || createWritingDraft(sortId);
    setActiveId(sortId);
    setText(draft?.text || '');
    setChecklist(cleanWritingChecklist(sort, draft?.checklist));
    setSessionSeconds(0);
    setPrintJob(null);
    const summary = writingDraftSummary(sort, draft);
    setStatus(
      summary.hasDraft
        ? {
            tone: 'saved',
            text: `Gespeicherter Entwurf vom ${formatWritingDate(draft.updatedAt, { withTime: true })} geladen.`,
          }
        : { tone: '', text: '' },
    );
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        workspaceRef.current?.scrollIntoView?.({ block: 'start' });
      });
    }
  }

  function leaveWorkspace() {
    if (activeSort) {
      const unsavedText = text !== (storedDraft?.text || '');
      const unsavedChecklist =
        JSON.stringify(cleanWritingChecklist(activeSort, checklist)) !==
        JSON.stringify(cleanWritingChecklist(activeSort, storedDraft?.checklist));
      if (unsavedText || unsavedChecklist || sessionSeconds > 0) {
        const result = persistDraft(text, checklist);
        if (!result.ok) {
          setStatus({
            tone: 'error',
            text: 'Speichern war auf diesem Gerät nicht möglich. Dein Text bleibt im Feld, damit du ihn sichern kannst.',
          });
          return;
        }
      }
    }
    setActiveId('');
    setText('');
    setChecklist({});
    setSessionSeconds(0);
    setStatus({ tone: '', text: '' });
    setPrintJob(null);
  }

  function handleSave() {
    if (!activeSort) return;
    const result = persistDraft(text, checklist);
    if (result.ok) {
      setStatus({
        tone: 'saved',
        text: `Gespeichert um ${formatWritingDate(new Date(), { withTime: true })} · ${countWords(text)} Wörter · ${formatWritingTime(result.total)} Schreibzeit.`,
      });
    } else {
      setStatus({
        tone: 'error',
        text: 'Speichern war auf diesem Gerät nicht möglich. Der Text bleibt bis zum Neuladen im Feld.',
      });
    }
  }

  function handleCheck(itemId, checked) {
    if (!activeSort) return;
    const nextChecklist = { ...cleanWritingChecklist(activeSort, checklist) };
    if (checked) nextChecklist[itemId] = true;
    else delete nextChecklist[itemId];
    setChecklist(nextChecklist);
    const result = persistDraft(text, nextChecklist);
    setStatus(
      result.ok
        ? { tone: 'saved', text: 'Prüfliste gespeichert.' }
        : {
            tone: 'error',
            text: 'Speichern war auf diesem Gerät nicht möglich. Der Haken bleibt bis zum Neuladen gesetzt.',
          },
    );
  }

  function handlePrint() {
    if (!activeSort) return;
    const result = persistDraft(text, checklist);
    if (!result.ok) {
      setStatus({
        tone: 'error',
        text: 'Speichern vor dem Druck war nicht möglich. Bitte prüfe den Speicherplatz des Browsers.',
      });
      return;
    }
    const draft = result.nextStore.drafts[activeId];
    setStatus({
      tone: 'saved',
      text: `Gespeichert · ${countWords(text)} Wörter · ${formatWritingTime(result.total)} Schreibzeit. Das A4-Blatt wird vorbereitet.`,
    });
    setPrintJob({ sortId: activeId, draft });
  }

  return (
    <section
      className="glass panel-pad dc-writetrain"
      aria-labelledby="dc-writetrain-title"
      data-schreibtraining
    >
      <div className="dc-wt-head">
        <div>
          <p className="dc-bank__eyebrow">
            <PenLine size={16} aria-hidden="true" />
            Abschlussprüfung Klasse {SCHREIBTRAINING_CLASS} · Schreibtraining
          </p>
          <h2 id="dc-writetrain-title" className="learn-section-title">
            {activeSort
              ? activeSort.titel
              : 'Schreibtraining: Erörterung, Textanalyse, Bericht und Beschreibung'}
          </h2>
          <p className="learn-quiet">
            {activeSort
              ? `${activeSort.fach} · ${activeSort.sorte} · eigene Übungsaufgabe mit Aufbau, Satzanfängen, Beispieltext und Prüfliste.`
              : 'Acht Schreibsorten für Deutsch und Englisch: Erörterung, Textanalyse, Bericht, Beschreibung, E-Mail, Report, Meinungstext und Mediation. Mit Schreibplatz, Wortzahl, Schreibzeit, Speicherung und A4-Druck für Text und Prüfliste.'}
          </p>
        </div>
      </div>

      <div className="dc-wt-honesty" data-writing-honesty>
        <Info size={17} aria-hidden="true" />
        <p>{SCHREIBTRAINING_NOTE}</p>
      </div>

      {activeSort ? (
        <div className="dc-wt-workspace" ref={workspaceRef} data-writing-workspace={activeSort.id}>
          <div className="dc-wt-backrow">
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={leaveWorkspace}
              data-writing-back
            >
              <ArrowLeft size={15} aria-hidden="true" />
              Alle Schreibsorten
            </button>
            <span className="dc-wt-backrow__facts">
              {activeSort.fach} · {activeSort.sorte} · Richtwert {activeSort.wortrahmen.min}–
              {activeSort.wortrahmen.max} Wörter · {activeSort.zeitMinuten} Minuten
            </span>
          </div>

          <div className="dc-wt-top">
            <section className="dc-wt-write" aria-labelledby="dc-wt-write-title">
              <div className="dc-wt-write__head">
                <h3 id="dc-wt-write-title">Dein Text</h3>
                <span className="dc-wt-notgraded" data-writing-not-graded>
                  <Info size={14} aria-hidden="true" />
                  Die App benotet Stil und Inhalt nicht.
                </span>
              </div>
              <label className="dc-wt-label" htmlFor="dc-wt-text">
                Schreibplatz – hier tippst du deinen Text.
              </label>
              <textarea
                id="dc-wt-text"
                className="dc-wt-textarea"
                data-writing-text
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Beginne mit deinem Text …"
                rows={16}
                maxLength={WRITING_TEXT_MAX}
                spellCheck
                lang={activeSort.sprache}
                aria-describedby="dc-wt-counters dc-wt-write-hint"
              />
              <div className="dc-wt-counters" id="dc-wt-counters">
                <span className="dc-wt-counter" data-writing-wordcount>
                  <strong>{words}</strong> {words === 1 ? 'Wort' : 'Wörter'}
                </span>
                <span className="dc-wt-counter" data-writing-time>
                  <Clock3 size={15} aria-hidden="true" />
                  <strong>{formatWritingTime(liveSeconds)}</strong> Schreibzeit
                </span>
                <span className="dc-wt-range">
                  Richtwert {activeSort.wortrahmen.min}–{activeSort.wortrahmen.max} Wörter ·{' '}
                  {activeSort.zeitMinuten} Minuten
                </span>
              </div>
              <p className="dc-wt-hint" id="dc-wt-write-hint">
                Die Schreibzeit läuft, solange dieser Schreibplatz offen ist und du die Seite
                siehst. Speichere deinen Text, damit du später weiterschreiben kannst. Bis{' '}
                {WRITING_TEXT_MAX.toLocaleString('de-DE')} Zeichen; längere Eingaben nimmt das Feld
                nicht an.
              </p>
              <div className="dc-wt-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={handleSave}
                  data-writing-save
                >
                  <Save size={16} aria-hidden="true" />
                  Speichern
                </button>
                <button
                  type="button"
                  className="btn btn--soft"
                  onClick={handlePrint}
                  data-writing-print
                >
                  <Printer size={16} aria-hidden="true" />
                  Text und Prüfliste drucken (A4)
                </button>
              </div>
              {status.text ? (
                <p
                  className={`dc-wt-status ${status.tone === 'error' ? 'is-error' : ''}`}
                  role="status"
                  data-writing-status
                >
                  {status.text}
                </p>
              ) : null}
            </section>

            <section className="dc-wt-brief" aria-labelledby="dc-wt-task-title">
              <h3 id="dc-wt-task-title">Aufgabe</h3>
              <p className="dc-wt-task" data-writing-task>
                {activeSort.aufgabe}
              </p>
              {activeSort.material ? (
                <div className="dc-wt-material" data-writing-material>
                  <p className="dc-wt-material__title">{activeSort.materialTitel}</p>
                  {activeSort.material
                    .split(/\n+/)
                    .filter(Boolean)
                    .map((line, index) => (
                      <p key={index}>{line}</p>
                    ))}
                </div>
              ) : null}
            </section>
          </div>

          <div className="dc-wt-guides">
            <section className="dc-wt-guide" aria-labelledby="dc-wt-structure-title" data-writing-structure>
              <h3 id="dc-wt-structure-title">
                <ListChecks size={18} aria-hidden="true" />
                Aufbau in klaren Schritten
              </h3>
              <p className="dc-wt-guide__lead">
                Was in welchen Absatz gehört. Ein Absatz = ein Gedanke.
              </p>
              <ol className="dc-wt-steps">
                {activeSort.aufbau.map((step, index) => (
                  <li key={`${step.teil}-${step.absatz}-${index}`} className="dc-wt-step">
                    <div className="dc-wt-step__head">
                      <span className="dc-wt-step__num" aria-hidden="true">
                        {index + 1}
                      </span>
                      <div>
                        <strong>{step.teil}</strong>
                        <span>{step.absatz}</span>
                      </div>
                    </div>
                    <p className="dc-wt-step__title">{step.titel}</p>
                    <p className="dc-wt-step__text">{step.inhalt}</p>
                    <p className="dc-wt-step__tip">
                      <b>Tipp:</b> {step.tipp}
                    </p>
                  </li>
                ))}
              </ol>
            </section>

            <section className="dc-wt-guide" aria-labelledby="dc-wt-starters-title" data-writing-starters>
              <h3 id="dc-wt-starters-title">
                <Quote size={18} aria-hidden="true" />
                Hilfreiche Satzanfänge
              </h3>
              <p className="dc-wt-guide__lead">
                Bausteine für Einleitung, Hauptteil und Schluss – passe sie an deinen Inhalt an.
              </p>
              <div className="dc-wt-starters">
                {activeSort.satzanfaenge.map((group) => (
                  <div key={group.teil} className="dc-wt-starters__group">
                    <p className="dc-wt-starters__label">{group.teil}</p>
                    <ul>
                      {group.saetze.map((sentence) => (
                        <li key={sentence}>{sentence}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            <section className="dc-wt-guide" aria-labelledby="dc-wt-sample-title" data-writing-sample>
              <h3 id="dc-wt-sample-title">
                <FileText size={18} aria-hidden="true" />
                Beispieltext{' '}
                <span className="dc-wt-guide__count">
                  ({countWords(activeSort.beispieltext)} Wörter)
                </span>
              </h3>
              <p className="dc-wt-guide__lead">
                Ein möglicher Text zur Orientierung. Dein Text darf anders aufgebaut sein.
              </p>
              <div className="dc-wt-sample">
                {activeSort.beispieltext
                  .split(/\n{2,}/)
                  .filter((paragraph) => paragraph.trim())
                  .map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
              </div>
            </section>

            <section className="dc-wt-guide" aria-labelledby="dc-wt-checklist-title" data-writing-checklist>
              <h3 id="dc-wt-checklist-title">
                <CheckCircle2 size={18} aria-hidden="true" />
                Prüfliste{' '}
                <span className="dc-wt-guide__count" data-writing-check-count>
                  {checkedCount} von {checklistItems.length} angehakt
                </span>
              </h3>
              <p className="dc-wt-guide__lead">
                Geh deinen Text Zeile für Zeile durch und hake an, was du wirklich erfüllt hast.
                Die Beispiele zeigen, wie es gut und wie es nicht gut aussieht.
              </p>
              <ul className="dc-wt-checks">
                {checklistItems.map((item, index) => {
                  const checked = checklist[item.id] === true;
                  return (
                    <li
                      key={item.id}
                      className={`dc-wt-check ${checked ? 'is-checked' : ''}`}
                      data-writing-check-item={item.id}
                    >
                      <div className="dc-wt-check__copy">
                        <label className="dc-wt-check__label">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) => handleCheck(item.id, event.target.checked)}
                            data-writing-check={item.id}
                          />
                          <strong className="dc-wt-check__point">
                            {index + 1}. {item.punkt}
                          </strong>
                        </label>
                        <span className="dc-wt-example dc-wt-example--good">
                          <b>Gut:</b> {item.gut}
                        </span>
                        <span className="dc-wt-example dc-wt-example--bad">
                          <b>Nicht gut:</b> {item.schlecht}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {checklistItems.length > 0 && checkedCount === checklistItems.length ? (
                <p className="dc-wt-alldone" role="status">
                  Alle Punkte angehakt. Lies deinen Text trotzdem noch einmal laut.
                </p>
              ) : null}
            </section>
          </div>
        </div>
      ) : (
        <>
          <div className="dc-wt-subjects">
            {subjects.map((group) => (
              <section
                key={group.fachId}
                className="dc-wt-subject"
                aria-labelledby={`dc-wt-subject-${group.fachId}`}
                data-writing-subject={group.fachId}
              >
                <div className="dc-wt-subject__head">
                  <h3 id={`dc-wt-subject-${group.fachId}`}>
                    <BookOpen size={18} aria-hidden="true" />
                    {group.fach}
                  </h3>
                  <span>{group.sorts.length} Schreibsorten</span>
                </div>
                <div className="dc-wt-grid">
                  {group.sorts.map((sort) => {
                    const summary = writingDraftSummary(sort, store.drafts[sort.id]);
                    return (
                      <article key={sort.id} className="dc-wt-card" data-writing-card={sort.id}>
                        <header className="dc-wt-card__head">
                          <div>
                            <p className="dc-wt-card__eyebrow">{sort.sorte}</p>
                            <h4>{sort.titel}</h4>
                          </div>
                          <span className="dc-wt-card__time">
                            <Clock3 size={14} aria-hidden="true" />
                            {sort.zeitMinuten} Min.
                          </span>
                        </header>
                        <p className="dc-wt-card__short">{sort.kurz}</p>
                        <p className="dc-wt-card__range">
                          Richtwert {sort.wortrahmen.min}–{sort.wortrahmen.max} Wörter · Aufgabe,
                          Aufbau, Satzanfänge, Beispieltext und Prüfliste
                        </p>
                        {summary.hasDraft ? (
                          <p className="dc-wt-card__draft" data-writing-card-draft={sort.id}>
                            Entwurf: {summary.words} {summary.words === 1 ? 'Wort' : 'Wörter'} ·
                            Prüfliste {summary.checked}/{summary.total} · {summary.timeLabel}
                          </p>
                        ) : null}
                        <button
                          type="button"
                          className={`btn ${summary.hasDraft ? 'btn--primary' : 'btn--soft'} dc-wt-card__btn`}
                          onClick={() => openSort(sort.id)}
                          aria-label={`${summary.hasDraft ? 'Weiter schreiben' : 'Schreiben starten'}: ${sort.titel}`}
                          data-writing-open={sort.id}
                        >
                          <PenLine size={15} aria-hidden="true" />
                          {summary.hasDraft ? 'Weiter schreiben' : 'Schreiben starten'}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      {printJob && typeof document !== 'undefined'
        ? createPortal(
            <SchreibtrainingPrintSheet
              sort={schreibtrainingSort(printJob.sortId)}
              draft={printJob.draft}
            />,
            document.body,
          )
        : null}
    </section>
  );
}
