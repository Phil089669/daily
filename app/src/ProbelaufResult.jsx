import { ArrowRight, CheckCircle2, Printer, TriangleAlert } from 'lucide-react';
import { PROBELAUF_STRONG_PCT } from './probelaufData.js';
import { formatProbelaufClock, probelaufGradeRows } from './probelauf.js';

/**
 * Runde 40: Auswertung eines Probelaufs – Punkte, Note, Zeit, Themen,
 * offener Notenschlüssel und jede Aufgabe nach Thema sortiert.
 */
export default function ProbelaufResult({
  exam,
  result,
  session,
  focusRef,
  onClose,
  onPrint,
  onToMistakes,
}) {
  const rows = probelaufGradeRows(exam);
  const autoTime = session?.finishReason === 'time';
  const wrongWrong = result.wrongAnswered > 0;
  const mistakeNote =
    result.mistakeBookSaved === false
      ? 'Das Fehlerheft konnte nicht gespeichert werden (Speicher nicht verfügbar).'
      : wrongWrong
        ? 'Falsche Antworten stehen im Fehlerheft. Nicht beantwortete Aufgaben stehen nicht im Fehlerheft.'
        : 'Keine falsch beantwortete Aufgabe – das Fehlerheft bleibt unverändert.';
  const saveNote =
    result.saved === false
      ? 'Ergebnis nicht im Fortschritt gespeichert (Speicher nicht verfügbar).'
      : 'Ergebnis im Fortschritt gespeichert.';

  return (
    <div
      className="dc-pl-result"
      data-probelauf-result
      tabIndex={-1}
      ref={focusRef}
      role="region"
      aria-label={`Ergebnis des Probelaufs ${exam.fach}`}
    >
      <p className="dc-sr-only" role="status" aria-live="polite">
        {autoTime ? 'Zeit abgelaufen. Probelauf automatisch abgegeben. ' : ''}
        Probelauf {exam.fach} abgeschlossen: {result.points} von {result.maxPoints} Punkten,
        Note {result.grade} ({result.gradeLabel}).
      </p>

      {autoTime ? (
        <p className="dc-pl-notice is-warn" role="status" data-probelauf-auto-note>
          <TriangleAlert size={17} aria-hidden="true" />
          Die Zeit ist abgelaufen. Der Probelauf wurde automatisch abgegeben.
        </p>
      ) : null}

      <div className="dc-pl-result__hero">
        <div>
          <p className="dc-pl-result__eyebrow">
            {exam.fach} · Klasse 10 · {exam.minutes} Minuten · {result.total} Aufgaben
          </p>
          <h2>Probelauf abgeschlossen</h2>
          <p className="dc-pl-result__lead" data-probelauf-points>
            <strong>
              {result.points} von {result.maxPoints} Punkten
            </strong>{' '}
            · {result.percent} % · Note {result.grade} ({result.gradeLabel})
          </p>
          <p className="dc-pl-result__time" data-probelauf-time>
            Genutzte Zeit: {formatProbelaufClock(result.timeUsedSeconds)} von {exam.minutes}:00
            Minuten. {result.passed ? 'Bestanden ab 50 % (Note 4).' : 'Noch nicht bestanden – nötig sind 50 % (Note 4).'}
          </p>
          <p className="dc-pl-result__honesty">
            Übungsnote auf genau diese Aufgaben. Sie ist keine Vorhersage für deine echte
            Abschlussprüfung.
          </p>
        </div>
        <div className="dc-pl-result__ring" aria-hidden="true">
          <strong data-probelauf-grade>
            {result.grade}
          </strong>
          <span>Note</span>
        </div>
      </div>

      <p className="dc-pl-result__save" role="status" data-probelauf-save-note>
        {saveNote} {mistakeNote}
      </p>

      <section className="dc-pl-result__block" data-probelauf-topics aria-labelledby="dc-pl-topics-title">
        <h3 id="dc-pl-topics-title">Welches Thema saß – und welches nicht</h3>
        <div className="dc-pl-topicgrid">
          <div className="dc-pl-topiccol is-strong" data-probelauf-topic-strong>
            <h4>
              <CheckCircle2 size={16} aria-hidden="true" />
              Das saß (ab {PROBELAUF_STRONG_PCT} %)
            </h4>
            {result.strongTopics.length ? (
              <ul>
                {result.strongTopics.map((topic) => (
                  <li key={topic.topic}>
                    <strong>{topic.topic}</strong>
                    <span>
                      {topic.points} von {topic.maxPoints} P. · {topic.percent} %
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Noch kein Thema erreichte {PROBELAUF_STRONG_PCT} %.</p>
            )}
          </div>
          <div className="dc-pl-topiccol is-weak" data-probelauf-topic-weak>
            <h4>
              <TriangleAlert size={16} aria-hidden="true" />
              Das saß noch nicht
            </h4>
            {result.weakTopics.length ? (
              <ul>
                {result.weakTopics.map((topic) => (
                  <li key={topic.topic}>
                    <strong>{topic.topic}</strong>
                    <span>
                      {topic.points} von {topic.maxPoints} P. · {topic.percent} %
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Alle Themen lagen bei mindestens {PROBELAUF_STRONG_PCT} %.</p>
            )}
          </div>
        </div>
        <p className="dc-pl-result__sentence" data-probelauf-review-sentence>
          {result.reviewSentence}
        </p>
      </section>

      <section className="dc-pl-result__block" data-probelauf-grade-table aria-labelledby="dc-pl-key-title">
        <h3 id="dc-pl-key-title">Notenschlüssel – offen erklärt</h3>
        <p>
          Die Note ergibt sich aus dem Anteil der erreichten Punkte, ohne Rundung. Der Schlüssel
          gilt für diesen Probelauf und ist kein amtlicher Schlüssel deines Bundeslands. Bestanden
          ab 50 % (Note 4).
        </p>
        <div className="dc-pl-tablewrap">
          <table>
            <thead>
              <tr>
                <th>Note</th>
                <th>ab Prozent</th>
                <th>ab Punkten (von {exam.totalPoints})</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.note} className={row.note === result.grade ? 'is-current' : ''}>
                  <td>
                    Note {row.note} ({row.label})
                  </td>
                  <td>{row.minPercent} %</td>
                  <td>
                    {row.minPoints}–{row.maxPoints} P.
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="dc-pl-result__block dc-pl-review" aria-labelledby="dc-pl-review-title">
        <h3 id="dc-pl-review-title">Jede Aufgabe – nach Thema sortiert</h3>
        <p>
          Deine Antwort, die richtige Antwort und eine kurze Erklärung. Aufgaben mit Punktabzug
          stehen zuerst in ihrer Themengruppe.
        </p>
        {result.reviewByTopic.map((topic) => {
          const ordered = [...topic.results].sort(
            (a, b) => Number(a.correct) - Number(b.correct) || a.number - b.number,
          );
          return (
            <section
              key={topic.topic}
              className="dc-pl-review__topic"
              data-probelauf-review-topic={topic.topic}
            >
              <header>
                <h4>{topic.topic}</h4>
                <p>
                  {topic.points} von {topic.maxPoints} P. · {topic.percent} % · {topic.label}
                </p>
              </header>
              <ol>
                {ordered.map((row) => (
                  <li
                    key={row.id}
                    className={`dc-pl-review__task ${row.correct ? 'is-correct' : row.answered ? 'is-wrong' : 'is-empty'}`}
                    data-probelauf-review-task={row.id}
                    data-correct={String(row.correct)}
                  >
                    <div className="dc-pl-review__head">
                      <strong>
                        Aufgabe {row.number} · {row.answered ? (row.correct ? 'Richtig' : 'Falsch') : 'Nicht beantwortet'}
                      </strong>
                      <span>
                        {row.earnedPoints} von {row.points} P.
                      </span>
                    </div>
                    <p className="dc-pl-review__q">{row.frage}</p>
                    <p className="dc-pl-review__a">
                      <strong>Deine Antwort:</strong> {row.answered ? row.userAnswer : '– keine Antwort –'}
                    </p>
                    <p className="dc-pl-review__a">
                      <strong>Richtige Antwort:</strong> {row.correctAnswer}
                    </p>
                    <p className="dc-pl-review__e">
                      <strong>Erklärung:</strong> {row.erklaerung}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
        {exam.aufbauHinweis ? <p className="dc-pl-result__small">{exam.aufbauHinweis}</p> : null}
      </section>

      <div className="dc-pl-result__actions">
        <button type="button" className="btn btn--primary" onClick={onClose} data-probelauf-close>
          Schließen
        </button>
        {onToMistakes ? (
          <button type="button" className="btn btn--soft" onClick={onToMistakes} data-probelauf-to-mistakes>
            <ArrowRight size={16} aria-hidden="true" />
            Zum Fehlerheft
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => onPrint('tasks')}
          data-probelauf-result-print-tasks
        >
          <Printer size={16} aria-hidden="true" />
          Aufgabenblatt drucken
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => onPrint('solutions')}
          data-probelauf-result-print-solutions
        >
          <Printer size={16} aria-hidden="true" />
          Lösungsblatt drucken
        </button>
      </div>
    </div>
  );
}
