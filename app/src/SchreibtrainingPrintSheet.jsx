import { SCHREIBTRAINING_CLASS } from './schreibtrainingData.js';
import { buildWritingPrintModel } from './schreibtraining.js';

/**
 * Runde 41: A4-Druckblatt für das Schreibtraining. Zeigt Aufgabe, den eigenen
 * Text und die Prüfliste mit Häkchen und Gut-/Nicht-gut-Beispielen. Keine
 * Bewertung, keine Note, kein Beispieltext.
 */
export default function SchreibtrainingPrintSheet({ sort, draft }) {
  const model = buildWritingPrintModel(sort, draft);
  if (!model) return null;
  const paragraphs = model.hasText
    ? model.text.split(/\n{2,}/).filter((paragraph) => paragraph.trim())
    : [];
  return (
    <div className="dc-print-root dc-ws-print-root" data-writing-print-root>
      <article className="dc-print-sheet dc-ws-sheet" data-writing-print-sheet={model.sortId}>
        <header className="dc-ws-sheet__head">
          <div>
            <p className="dc-ws-sheet__eyebrow">
              Dayclear · Schreibtraining {model.fach} · Klasse {SCHREIBTRAINING_CLASS}
            </p>
            <h1>{model.titel}</h1>
            <p className="dc-ws-sheet__subtitle">
              Dein Text und deine Prüfliste zum Selbstprüfen – keine Bewertung, keine Note.
            </p>
          </div>
          <dl className="dc-ws-sheet__meta">
            <div>
              <dt>Fach</dt>
              <dd data-writing-print-fach>{model.fach}</dd>
            </div>
            <div>
              <dt>Klasse</dt>
              <dd>{SCHREIBTRAINING_CLASS}</dd>
            </div>
            <div>
              <dt>Wörter</dt>
              <dd data-writing-print-words>{model.words}</dd>
            </div>
            <div>
              <dt>Schreibzeit</dt>
              <dd data-writing-print-time>{model.timeLabel}</dd>
            </div>
          </dl>
        </header>

        <p className="dc-ws-sheet__note" data-writing-print-note>
          {model.note}
        </p>

        <section className="dc-ws-sheet__section" data-writing-print-task>
          <h2>Aufgabe</h2>
          <p>{model.aufgabe}</p>
          <p className="dc-ws-sheet__meta-line">
            Richtwert: {model.wordRange} · {model.zeitraum} · Stand: {model.updatedLabel}
          </p>
        </section>

        <section className="dc-ws-sheet__section" data-writing-print-text>
          <h2>Dein Text</h2>
          {paragraphs.length ? (
            <div className="dc-ws-sheet__text">
              {paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          ) : (
            <p className="dc-ws-sheet__empty">Noch kein Text geschrieben.</p>
          )}
        </section>

        <section className="dc-ws-sheet__section" data-writing-print-checklist>
          <h2>
            Prüfliste ({model.checkedCount} von {model.totalChecks} angehakt)
          </h2>
          <ul className="dc-ws-sheet__checks">
            {model.checklist.map((item, index) => (
              <li
                key={item.id}
                data-writing-print-check={item.id}
                data-writing-print-checked={item.checked ? 'true' : 'false'}
              >
                <div className="dc-ws-sheet__checkhead">
                  <span className="dc-ws-sheet__box" aria-hidden="true">
                    {item.checked ? '✓' : ''}
                  </span>
                  <strong>
                    {index + 1}. {item.punkt}
                  </strong>
                  <span className="dc-ws-sheet__checkstate">
                    {item.checked ? 'angehakt' : 'offen'}
                  </span>
                </div>
                <p>
                  <b>Gut:</b> {item.gut}
                </p>
                <p>
                  <b>Nicht gut:</b> {item.schlecht}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <footer className="dc-ws-sheet__foot">
          <span>
            Dayclear Schreibtraining · {model.fach} · {model.sorte}
          </span>
          <span>Gedruckt: {model.printedLabel}</span>
        </footer>
      </article>
    </div>
  );
}
