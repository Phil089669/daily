import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  BookOpen,
  CalendarDays,
  Check,
  FolderOpen,
  Info,
  Plus,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { SubjectGlyph } from './learn/SubjectGlyph.jsx';
import { pickText } from '../lib/runtime.js';
import {
  GRADE10_SUBJECTS,
  isValidSetupDate,
  normalizeFirstName,
  normalizeSubjectName,
  validateSetupExams,
} from '../lib/setup.js';

const STEPS = [
  { key: 'name', label: 'Name', icon: User },
  { key: 'subjects', label: 'Fächer', icon: BookOpen },
  { key: 'exams', label: 'Prüfungen', icon: CalendarDays },
  { key: 'reminders', label: 'Erinnerungen', icon: Bell },
  { key: 'materials', label: 'Unterlagen', icon: FolderOpen },
];

export default function SetupWizard({
  initialName = '',
  remindersEnabled = true,
  today,
  onFinish,
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName || '');
  const [subjectNames, setSubjectNames] = useState([]);
  const [customSubject, setCustomSubject] = useState('');
  const [exams, setExams] = useState([{ id: 'exam-row-1', subject: '', date: '' }]);
  const [examError, setExamError] = useState('');
  const [wantsReminders, setWantsReminders] = useState(Boolean(remindersEnabled));
  const headingRef = useRef(null);
  const nameInputRef = useRef(null);
  const rowCounter = useRef(1);
  const initialReminders = Boolean(remindersEnabled);
  const StepIcon = STEPS[step].icon;

  useEffect(() => {
    if (step === 0) nameInputRef.current?.focus();
    else headingRef.current?.focus();
  }, [step]);

  const toggleSuggestion = (subjectName) => {
    setSubjectNames((previous) =>
      previous.some((entry) => entry.toLowerCase() === subjectName.toLowerCase())
        ? previous.filter((entry) => entry.toLowerCase() !== subjectName.toLowerCase())
        : [...previous, subjectName],
    );
  };

  const removeSubject = (subjectName) => {
    setSubjectNames((previous) =>
      previous.filter((entry) => entry.toLowerCase() !== subjectName.toLowerCase()),
    );
  };

  const collectSubjects = () => {
    const pending = normalizeSubjectName(customSubject);
    const list = [...subjectNames];
    if (pending && !list.some((entry) => entry.toLowerCase() === pending.toLowerCase())) {
      list.push(pending);
    }
    return list;
  };

  const addCustomSubject = () => {
    const clean = normalizeSubjectName(customSubject);
    if (!clean) return;
    setSubjectNames((previous) =>
      previous.some((entry) => entry.toLowerCase() === clean.toLowerCase())
        ? previous
        : [...previous, clean],
    );
    setCustomSubject('');
  };

  const syncExamSubject = (names) => {
    if (!names.length) return;
    setExams((previous) =>
      previous.map((row, index) =>
        index === 0 && !row.subject ? { ...row, subject: names[0] } : row,
      ),
    );
  };

  const addExamRow = () => {
    if (exams.length >= 8) return;
    rowCounter.current += 1;
    setExams((previous) => [
      ...previous,
      { id: `exam-row-${rowCounter.current}`, subject: '', date: '' },
    ]);
    setExamError('');
  };

  const updateExamRow = (id, patch) => {
    setExams((previous) =>
      previous.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
    setExamError('');
  };

  const removeExamRow = (id) => {
    setExams((previous) =>
      previous.length > 1 ? previous.filter((row) => row.id !== id) : previous,
    );
    setExamError('');
  };

  const finish = () => {
    const cleanExams = exams
      .map((row) => ({
        subject: normalizeSubjectName(row.subject),
        date: String(row.date || '').trim(),
      }))
      .filter(
        (row) =>
          row.subject &&
          isValidSetupDate(row.date) &&
          (!today || row.date >= today),
      );
    onFinish({
      name: normalizeFirstName(name),
      subjectNames: collectSubjects(),
      exams: cleanExams,
      remindersEnabled: wantsReminders,
    });
  };

  const handleNext = () => {
    if (step === 0) {
      setStep(1);
      return;
    }
    if (step === 1) {
      const merged = collectSubjects();
      setSubjectNames(merged);
      setCustomSubject('');
      syncExamSubject(merged);
      setExamError('');
      setStep(2);
      return;
    }
    if (step === 2) {
      const error = validateSetupExams(exams, today);
      if (error) {
        setExamError(error);
        return;
      }
      setExamError('');
      setStep(3);
      return;
    }
    if (step === 3) {
      setStep(4);
      return;
    }
    finish();
  };

  const handleSkipStep = () => {
    if (step === 4) {
      finish();
      return;
    }
    if (step === 1) {
      setCustomSubject('');
      syncExamSubject(subjectNames);
    }
    if (step === 2) setExamError('');
    setStep((previous) => Math.min(STEPS.length - 1, previous + 1));
  };

  const handleBack = () => {
    setExamError('');
    setStep((previous) => Math.max(0, previous - 1));
  };

  const handleSkipAll = () => {
    onFinish({
      name: '',
      subjectNames: [],
      exams: [],
      remindersEnabled: initialReminders,
    });
  };

  const customSubjects = subjectNames.filter(
    (entry) => !GRADE10_SUBJECTS.some((item) => item.name.toLowerCase() === entry.toLowerCase()),
  );
  const subjectOptions = [
    ...subjectNames,
    ...GRADE10_SUBJECTS.map((entry) => entry.name).filter(
      (entry) => !subjectNames.some((nameItem) => nameItem.toLowerCase() === entry.toLowerCase()),
    ),
  ];

  return (
    <div className="setup">
      <header className="setup-topbar">
        <div className="setup-brand">
          <img
            src={`${import.meta.env.BASE_URL}icons/tagesklar-icon-192.png`}
            width="36"
            height="36"
            alt=""
          />
          <div>
            <strong>Tagesklar</strong>
            <span>Einrichtung</span>
          </div>
        </div>
        <button type="button" className="text-link setup-skip-all" onClick={handleSkipAll}>
          Einrichtung überspringen
        </button>
      </header>

      <main className="setup-main">
        <div className="setup-progress-wrap">
          <p className="setup-step-count">
            Schritt {step + 1} von {STEPS.length} · etwa zwei Minuten
          </p>
          <div className="setup-progress" aria-hidden="true">
            {STEPS.map((entry, index) => (
              <span
                key={entry.key}
                className={`setup-progress__bar${
                  index < step ? ' is-done' : index === step ? ' is-current' : ''
                }`}
              />
            ))}
          </div>
        </div>

        <form
          className="setup-card glass"
          onSubmit={(event) => {
            event.preventDefault();
            handleNext();
          }}
          noValidate
        >
          {step === 0 ? (
            <div className="setup-head">
              <span className="icon-tile tone-violet" aria-hidden="true">
                <StepIcon size={21} />
              </span>
              <div>
                <h1 ref={headingRef} tabIndex={-1}>
                  Wie heißt du?
                </h1>
                <p>Nur der Vorname reicht.</p>
              </div>
            </div>
          ) : (
            <div className="setup-head">
              <span className="icon-tile tone-violet" aria-hidden="true">
                <StepIcon size={21} />
              </span>
              <div>
                <h1 ref={headingRef} tabIndex={-1}>
                  {step === 1
                    ? 'Welche Fächer hast du?'
                    : step === 2
                      ? 'Wann ist deine Abschlussprüfung?'
                      : step === 3
                        ? 'Willst du Erinnerungen?'
                        : 'Wo liegen deine Unterlagen?'}
                </h1>
                <p>
                  {step === 1
                    ? 'Vorschlag für Klasse 10. Ein Klick, dann ist das Fach drin – anpassen kannst du alles.'
                    : step === 2
                      ? 'Fach und Datum, mehrere möglich. Daraus entsteht dein Countdown auf der Startseite.'
                      : step === 3
                        ? 'Ruhige Hinweise, kein Druck. Du entscheidest.'
                        : pickText(
                            'Am PC mit start.cmd kommen Kalender, WebUntis und große PDFs dazu. Die KI funktioniert auch online mit deinem Schlüssel.',
                            'Am PC mit start.cmd kommen Kalender, WebUntis und KI dazu.',
                          )}
                </p>
              </div>
            </div>
          )}

          <div className="setup-body">
            {step === 0 ? (
              <div className="field">
                <label htmlFor="setup-name">Vorname</label>
                <input
                  id="setup-name"
                  ref={nameInputRef}
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="z. B. Phil"
                  maxLength={40}
                  autoComplete="given-name"
                />
                <p className="field__hint">
                  Erscheint nur als Begrüßung auf der Startseite und lässt sich später ändern.
                </p>
              </div>
            ) : null}

            {step === 1 ? (
              <>
                <div className="setup-chips" role="group" aria-label="Fächervorschläge">
                  {GRADE10_SUBJECTS.map((suggestion) => {
                    const selected = subjectNames.some(
                      (entry) => entry.toLowerCase() === suggestion.name.toLowerCase(),
                    );
                    return (
                      <button
                        key={suggestion.name}
                        type="button"
                        className={`setup-chip tone-${suggestion.color}${
                          selected ? ' is-selected' : ''
                        }`}
                        aria-pressed={selected}
                        onClick={() => toggleSuggestion(suggestion.name)}
                      >
                        <SubjectGlyph icon={suggestion.icon} size={15} />
                        <span>{suggestion.name}</span>
                        <span className="setup-chip__mark" aria-hidden="true">
                          {selected ? <Check size={12} strokeWidth={3} /> : <Plus size={12} />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="setup-custom">
                  <label className="field__label" htmlFor="setup-custom-subject">
                    Weiteres Fach
                  </label>
                  <div className="setup-custom__row">
                    <input
                      id="setup-custom-subject"
                      type="text"
                      value={customSubject}
                      onChange={(event) => setCustomSubject(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          addCustomSubject();
                        }
                      }}
                      placeholder="z. B. Französisch"
                      maxLength={40}
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={addCustomSubject}
                      disabled={!normalizeSubjectName(customSubject)}
                    >
                      <Plus size={15} aria-hidden="true" />
                      Hinzufügen
                    </button>
                  </div>
                </div>

                {customSubjects.length > 0 ? (
                  <div className="setup-custom-chips" aria-label="Eigene Fächer">
                    {customSubjects.map((entry) => (
                      <button
                        key={entry}
                        type="button"
                        className="setup-tag"
                        onClick={() => removeSubject(entry)}
                        aria-label={`${entry} entfernen`}
                        title="Entfernen"
                      >
                        {entry}
                        <X size={13} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                ) : null}

                <p className="setup-hint" role="status">
                  {subjectNames.length === 0
                    ? 'Noch nichts ausgewählt. Du kannst diesen Schritt auch überspringen.'
                    : subjectNames.length === 1
                      ? '1 Fach ausgewählt.'
                      : `${subjectNames.length} Fächer ausgewählt.`}
                </p>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <div className="setup-exams">
                  {exams.map((row, index) => (
                    <div key={row.id} className="setup-exam-row">
                      <div className="field">
                        <label htmlFor={`setup-exam-subject-${row.id}`}>
                          {exams.length > 1 ? `Fach ${index + 1}` : 'Fach'}
                        </label>
                        <input
                          id={`setup-exam-subject-${row.id}`}
                          type="text"
                          list="setup-subject-options"
                          value={row.subject}
                          onChange={(event) =>
                            updateExamRow(row.id, { subject: event.target.value })
                          }
                          placeholder="z. B. Mathematik"
                          maxLength={40}
                          autoComplete="off"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`setup-exam-date-${row.id}`}>Datum</label>
                        <input
                          id={`setup-exam-date-${row.id}`}
                          type="date"
                          value={row.date}
                          min={today}
                          onChange={(event) => updateExamRow(row.id, { date: event.target.value })}
                        />
                      </div>
                      {exams.length > 1 ? (
                        <button
                          type="button"
                          className="icon-btn icon-btn--quiet setup-exam-row__remove"
                          onClick={() => removeExamRow(row.id)}
                          aria-label={`Prüfung ${index + 1} entfernen`}
                          title="Prüfung entfernen"
                        >
                          <Trash2 size={16} />
                        </button>
                      ) : null}
                    </div>
                  ))}
                  <datalist id="setup-subject-options">
                    {subjectOptions.map((entry) => (
                      <option key={entry} value={entry} />
                    ))}
                  </datalist>
                  <button
                    type="button"
                    className="btn btn--soft btn--sm setup-add-row"
                    onClick={addExamRow}
                    disabled={exams.length >= 8}
                  >
                    <Plus size={15} aria-hidden="true" />
                    Weitere Prüfung
                  </button>
                </div>
                {examError ? (
                  <p className="form-error" role="alert">
                    {examError}
                  </p>
                ) : null}
                <p className="setup-hint">
                  Mehrere Prüfungen sind möglich. Später änderst du sie unter Lernen → Arbeiten.
                </p>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <div
                  className="setup-choice-grid"
                  role="radiogroup"
                  aria-label="Erinnerungen"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={wantsReminders}
                    className={`setup-choice${wantsReminders ? ' is-active' : ''}`}
                    onClick={() => setWantsReminders(true)}
                  >
                    <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
                      <Bell size={17} />
                    </span>
                    <strong>Ja, erinnern</strong>
                    <span className="setup-choice__text">
                      Ruhige Hinweise auf Termine, Aufgaben und Lernen.
                    </span>
                    <span className="setup-choice__radio" aria-hidden="true">
                      {wantsReminders ? <Check size={13} strokeWidth={3} /> : null}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!wantsReminders}
                    className={`setup-choice${!wantsReminders ? ' is-active' : ''}`}
                    onClick={() => setWantsReminders(false)}
                  >
                    <span className="icon-tile icon-tile--sm tone-amber" aria-hidden="true">
                      <BellOff size={17} />
                    </span>
                    <strong>Nein, danke</strong>
                    <span className="setup-choice__text">Ich schaue selbst nach.</span>
                    <span className="setup-choice__radio" aria-hidden="true">
                      {!wantsReminders ? <Check size={13} strokeWidth={3} /> : null}
                    </span>
                  </button>
                </div>
                <div className="setup-note" role="note">
                  <Info size={16} aria-hidden="true" />
                  <p>
                    Erinnerungen laufen nur, solange Tagesklar geöffnet oder im Hintergrund offen
                    ist. Ist die App ganz geschlossen, kommt nichts. Du kannst sie jederzeit in den
                    Einstellungen ändern.
                  </p>
                </div>
              </>
            ) : null}

            {step === 4 ? (
              <>
                <ul className="setup-points">
                  <li>
                    <span className="icon-tile icon-tile--sm tone-blue" aria-hidden="true">
                      <FolderOpen size={17} />
                    </span>
                    <div>
                      <strong>Am PC mit start.cmd</strong>
                      <p>
                        {pickText(
                          'Dort laufen Kalender, WebUntis und große PDFs. Die KI funktioniert auch ohne PC, wenn du deinen Schlüssel in den Einstellungen einträgst.',
                          'Dort startet Tagesklar mit kleinem Server. Kalender, WebUntis und KI kommen dazu.',
                        )}
                      </p>
                    </div>
                  </li>
                  <li>
                    <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
                      <Sparkles size={17} />
                    </span>
                    <div>
                      <strong>Unterlagen hinzufügen</strong>
                      <p>
                        {pickText(
                          'Online fügst du Text ein oder nimmst ein Foto auf. Die KI macht daraus Lernzettel und Karteikarten. PDFs kommen am PC dazu.',
                          'Am PC lädst du PDFs und Fotos hoch oder fügst Text ein. Die KI macht daraus Lernzettel und Karteikarten.',
                        )}
                      </p>
                    </div>
                  </li>
                  <li>
                    <span className="icon-tile icon-tile--sm tone-violet" aria-hidden="true">
                      <BookOpen size={17} />
                    </span>
                    <div>
                      <strong>Online und am Handy</strong>
                      <p>
                        {pickText(
                          'Text einfügen, Foto aufnehmen, Lernzettel und Karten mit KI: Dafür brauchst du nur deinen Schlüssel in den Einstellungen. Alles bleibt in diesem Browser gespeichert.',
                          'Text einfügen und eigene Karten anlegen geht sofort. Alles bleibt in diesem Browser gespeichert.',
                        )}
                      </p>
                    </div>
                  </li>
                </ul>
                <p className="setup-hint">
                  Du musst jetzt nichts hochladen. Unter Lernen findest du den Knopf „Erste
                  Lernkarten aus meinen Unterlagen“.
                </p>
              </>
            ) : null}
          </div>

          <div className="setup-actions">
            {step > 0 ? (
              <button type="button" className="btn btn--ghost" onClick={handleBack}>
                <ArrowLeft size={16} aria-hidden="true" />
                Zurück
              </button>
            ) : null}
            <div className="setup-actions__right">
              <button
                type="button"
                className="btn btn--ghost setup-skip-step"
                onClick={handleSkipStep}
              >
                {step === STEPS.length - 1 ? 'Überspringen' : 'Schritt überspringen'}
              </button>
              <button type="submit" className="btn btn--primary">
                {step === STEPS.length - 1 ? "Fertig – los geht's" : 'Weiter'}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>

        <p className="setup-footnote">
          Jeder Schritt ist freiwillig. Alles lässt sich später in den Einstellungen ändern.
        </p>
      </main>
    </div>
  );
}
