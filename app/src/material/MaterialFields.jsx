import { formatWeekdayDate } from '../../../src/lib/dates.js';
import { examDisplayTitle } from '../../../src/lib/learning.js';
import { MAX_TEXT } from './texts.js';

/** Text, title, subject and exam fields of the material dialog. */
export default function MaterialFields({
  mode,
  text,
  onTextChange,
  title,
  onTitleChange,
  subjectId,
  onSubjectChange,
  examId,
  onExamChange,
  examOptions,
  subjects,
}) {
  return (
    <>
      {mode === 'text' ? (
        <div className="field">
          <label htmlFor="learn-material-input-text">Text oder Notizen</label>
          <textarea
            id="learn-material-input-text"
            rows={6}
            value={text}
            onChange={(event) => onTextChange(event.target.value)}
            placeholder="Schreibe oder füge hier den Stoff ein, z. B. Merksätze, Formeln oder eine Zusammenfassung."
            maxLength={MAX_TEXT}
          />
          <p className="field__hint">
            {text.length.toLocaleString('de-DE')} / {MAX_TEXT.toLocaleString('de-DE')} Zeichen
          </p>
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="learn-material-title">Titel</label>
        <input
          id="learn-material-title"
          type="text"
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          placeholder={
            mode === 'files'
              ? 'Aus Dateiname, wenn leer'
              : 'z. B. Merkblatt Ableitungen'
          }
          maxLength={80}
          autoComplete="off"
        />
      </div>

      <div className="form-row dc-material-meta-row">
        <div className="field">
          <label htmlFor="learn-material-subject">Fach</label>
          <select
            id="learn-material-subject"
            value={subjectId}
            onChange={(event) => onSubjectChange(event.target.value)}
          >
            <option value="">Ohne Fach</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="learn-material-exam">Arbeit (optional)</label>
          <select
            id="learn-material-exam"
            value={examId}
            onChange={(event) => onExamChange(event.target.value)}
          >
            <option value="">Keine bestimmte Arbeit</option>
            {examOptions.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {examDisplayTitle(exam)} · {formatWeekdayDate(exam.date)}
              </option>
            ))}
          </select>
        </div>
      </div>
    </>
  );
}
