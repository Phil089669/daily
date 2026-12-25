import { PROBELAUF_SOURCE_NOTE } from './probelaufData.js';
import { buildProbelaufPrintModel } from './probelauf.js';

const LETTERS = ['A', 'B', 'C', 'D'];

function materialBlock(title, text) {
  if (!text) return null;
  return (
    <div className="dc-pl-sheet__material">
      {title ? <p className="dc-pl-sheet__materialtitle">{title}</p> : null}
      {String(text)
        .split(/\n+/)
        .filter(Boolean)
        .map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
    </div>
  );
}

/**
 * Runde 40: druckbares A4-Aufgabenblatt oder Lösungsblatt eines Probelaufs.
 * Das Aufgabenblatt bekommt aus dem Druckmodell keine Lösungen oder
 * Erklärungen – sie sind dort gar nicht enthalten.
 */
export default function ProbelaufPrintSheet({ exam, mode = 'tasks' }) {
  const model = buildProbelaufPrintModel(exam, mode);
  if (!model) return null;
  const solutions = model.mode === 'solutions';

  return (
    <div className="dc-print-root dc-pl-print-root" data-probelauf-print-root>
      <article
        className="dc-print-sheet dc-pl-sheet"
        data-probelauf-print-sheet={model.mode}
      >
        <header className="dc-print-head dc-pl-sheet__head">
          <div>
            <p className="dc-print-eyebrow">
              Dayclear · Probelauf Abschlussprüfung Klasse 10
            </p>
            <h1>
              {model.fach} · {solutions ? 'Lösungsblatt' : 'Aufgabenblatt'}
            </h1>
            <p className="dc-pl-sheet__subtitle">
              {solutions
                ? 'Lösungsblatt mit Erklärungen – nicht zum Bearbeiten vor der Prüfung.'
                : 'Aufgabenblatt ohne Lösungen – bearbeite es unter Prüfungsbedingungen.'}
            </p>
          </div>
          <dl className="dc-pl-sheet__meta">
            <div>
              <dt>Fach</dt>
              <dd data-probelauf-print-fach>{model.fach}</dd>
            </div>
            <div>
              <dt>Klasse</dt>
              <dd data-probelauf-print-klasse>{model.klasse}</dd>
            </div>
            <div>
              <dt>Zeit</dt>
              <dd data-probelauf-print-zeit>{model.minutes} Minuten</dd>
            </div>
            <div>
              <dt>Punkte</dt>
              <dd data-probelauf-print-punkte>{model.totalPoints} Punkte</dd>
            </div>
          </dl>
        </header>

        <p className="dc-pl-sheet__note">{PROBELAUF_SOURCE_NOTE}</p>

        {solutions ? (
          <section className="dc-pl-sheet__key">
            <h2>Notenschlüssel für diesen Probelauf</h2>
            <table>
              <thead>
                <tr>
                  <th>Note</th>
                  <th>ab Prozent</th>
                  <th>ab Punkten (von {model.totalPoints})</th>
                </tr>
              </thead>
              <tbody>
                {model.gradeRows.map((row) => (
                  <tr key={row.note}>
                    <td>
                      Note {row.note} ({row.label})
                    </td>
                    <td>{row.minPercent} %</td>
                    <td>{row.minPoints}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Offener Schlüssel: Die Note ergibt sich aus dem Anteil der erreichten Punkte.
              Bestanden im Sinne dieses Probelaufs ab 50 % (Note 4). Kein amtlicher Schlüssel
              deines Bundeslands.
            </p>
          </section>
        ) : null}

        {model.sections.map((section) => (
          <section key={section.id} className="dc-pl-sheet__section" data-probelauf-print-section={section.id}>
            <h2>{section.title}</h2>
            {section.hint ? <p className="dc-pl-sheet__sectionhint">{section.hint}</p> : null}
            {section.material
              ? materialBlock(section.materialTitle || 'Material', section.material)
              : null}
            <ol className="dc-pl-sheet__tasks">
              {section.tasks.map((task) => (
                <li
                  key={task.id}
                  className="dc-pl-sheet__task"
                  data-probelauf-print-task={task.id}
                >
                  <div className="dc-pl-sheet__taskhead">
                    <p className="dc-pl-sheet__prompt">
                      <strong>Aufgabe {task.number}.</strong> {task.frage}
                    </p>
                    <span className="dc-pl-sheet__points">
                      {task.points} {task.points === 1 ? 'Punkt' : 'Punkte'}
                    </span>
                  </div>
                  {task.material
                    ? materialBlock(task.materialTitle || 'Material', task.material)
                    : null}
                  {task.type === 'mc' ? (
                    <ul className="dc-pl-sheet__options">
                      {task.antworten.map((option, index) => (
                        <li key={option}>
                          <span className="dc-pl-sheet__letter" aria-hidden="true">
                            {LETTERS[index]}
                          </span>
                          <span>{option}</span>
                        </li>
                      ))}
                    </ul>
                  ) : solutions ? null : (
                    <div className="dc-pl-sheet__lines" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </div>
                  )}
                  {solutions && task.loesung ? (
                    <div className="dc-pl-sheet__solution" data-probelauf-print-solution={task.id}>
                      <p>
                        <strong>Richtige Antwort:</strong> {task.loesung.antwort}
                      </p>
                      <p>
                        <strong>Erklärung:</strong> {task.loesung.erklaerung}
                      </p>
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          </section>
        ))}

        <footer className="dc-pl-sheet__foot">
          <span>
            {model.fach} · Klasse {model.klasse} · {model.minutes} Minuten · {model.totalPoints}{' '}
            Punkte
          </span>
          <span>{solutions ? 'Lösungsblatt' : 'Aufgabenblatt'}</span>
        </footer>
      </article>
    </div>
  );
}
