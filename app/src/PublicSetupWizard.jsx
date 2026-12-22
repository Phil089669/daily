import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  BookOpen,
  CalendarDays,
  Check,
  GraduationCap,
  Info,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { SubjectGlyph } from '../../src/components/learn/SubjectGlyph.jsx';
import { EXAM_TYPES, examTypeLabel } from '../../src/lib/learning.js';
import {
  isValidSetupDate,
  normalizeFirstName,
  normalizeSubjectName,
} from '../../src/lib/setup.js';
import {
  COMMON_SUBJECTS,
  PUBLIC_GRADES,
  PUBLIC_GRADUATIONS,
  PUBLIC_SCHOOL_TYPES,
  PUBLIC_STATES,
  validatePublicExams,
} from './publicSetup.js';

const STEPS = [
  { key: 'start', label: 'Start', icon: Sparkles },
  { key: 'class', label: 'Klasse', icon: GraduationCap },
  { key: 'subjects', label: 'Fächer', icon: BookOpen },
  { key: 'exams', label: 'Prüfungen', icon: CalendarDays },
  { key: 'reminders', label: 'Erinnerungen', icon: Bell },
];

export default function PublicSetupWizard({
  initialName = '',
  initialProfile = {},
  remindersEnabled = true,
  today,
  onFinish,
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName || '');
  const [grade, setGrade] = useState(initialProfile.grade || '');
  const [schoolState, setSchoolState] = useState(initialProfile.schoolState || '');
  const [schoolType, setSchoolType] = useState(initialProfile.schoolType || '');
  const [graduation, setGraduation] = useState(initialProfile.graduation || '');
  const [subjectNames, setSubjectNames] = useState([]);
  const [customSubject, setCustomSubject] = useState('');
  const [exams, setExams] = useState([
    { id: 'exam-row-1', subject: '', date: '', type: 'klassenarbeit' },
  ]);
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
    rowCounter.current += 1;
    setExams((previous) => [
      ...previous,
      { id: `exam-row-${rowCounter.current}`, subject: '', date: '', type: 'klassenarbeit' },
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

  const cleanExams = () =>
    exams
      .map((row) => ({
        subject: normalizeSubjectName(row.subject),
        date: String(row.date || '').trim(),
        type: EXAM_TYPES.some((entry) => entry.id === row.type) ? row.type : 'klassenarbeit',
      }))
      .filter(
        (row) =>
          row.subject && isValidSetupDate(row.date) && (!today || row.date >= today),
      );

  const finish = () => {
    onFinish({
      name: normalizeFirstName(name),
      grade,
      schoolState,
      schoolType,
      graduation,
      subjectNames: collectSubjects(),
      exams: cleanExams(),
      remindersEnabled: wantsReminders,
    });
  };

  const handleNext = () => {
    if (step === 1) {
      setStep(2);
      return;
    }
    if (step === 2) {
      const merged = collectSubjects();
      setSubjectNames(merged);
      setCustomSubject('');
      syncExamSubject(merged);
      setExamError('');
      setStep(3);
      return;
    }
    if (step === 3) {
      const error = validatePublicExams(exams, today);
      if (error) {
        setExamError(error);
        return;
      }
      setExamError('');
      setStep(4);
      return;
    }
    if (step === 4) {
      finish();
      return;
    }
    setStep(1);
  };

  const handleSkipStep = () => {
    if (step === 4) {
      finish();
      return;
    }
    if (step === 2) {
      setCustomSubject('');
      syncExamSubject(subjectNames);
    }
    if (step === 3) setExamError('');
    setStep((previous) => Math.min(STEPS.length - 1, previous + 1));
  };

  const handleBack = () => {
    setExamError('');
    setStep((previous) => Math.max(0, previous - 1));
  };

  const handleSkipAll = () => {
    onFinish({
      name: '',
      grade: '',
      schoolState: '',
      schoolType: '',
      graduation: '',
      subjectNames: [],
      exams: [],
      remindersEnabled: initialReminders,
    });
  };

  const customSubjects = subjectNames.filter(
    (entry) => !COMMON_SUBJECTS.some((item) => item.name.toLowerCase() === entry.toLowerCase()),
  );
  const subjectOptions = [
    ...subjectNames,
    ...COMMON_SUBJECTS.map((entry) => entry.name).filter(
      (entry) => !subjectNames.some((nameItem) => nameItem.toLowerCase() === entry.toLowerCase()),
    ),
  ];

  const heading =
    step === 0
      ? 'Willkommen bei Tagesklar'
      : step === 1
        ? 'In welche Klasse gehst du?'
        : step === 2
          ? 'Welche Fächer hast du?'
          : step === 3
            ? 'Welche Prüfungstermine stehen an?'
            : 'Willst du Erinnerungen?';
  const subline =
    step === 0
      ? 'Dein Schulalltag an einem Ort – ohne Konto und ohne Kosten.'
      : step === 1
        ? 'Klasse, Bundesland und Schulart sind freiwillig. Sie helfen nur, Themen passend einzuordnen.'
        : step === 2
          ? 'Tippe übliche Fächer an oder trage eigene ein. Du kannst alles später ändern.'
          : step === 3
            ? 'Fach, Datum und Art. Du kannst so viele Prüfungen eintragen, wie du brauchst.'
            : 'Ruhige Hinweise, kein Druck. Du entscheidest.';

  return (
    <div className="setup public-setup">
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
          <div className="setup-head">
            <span className="icon-tile tone-violet" aria-hidden="true">
              <StepIcon size={21} />
            </span>
            <div>
              <h1 ref={headingRef} tabIndex={-1}>
                {heading}
              </h1>
              <p>{subline}</p>
            </div>
          </div>

          <div className="setup-body">
            {step === 0 ? (
              <>
                <ul className="setup-points public-setup-points">
                  <li>
                    <span className="icon-tile icon-tile--sm tone-blue" aria-hidden="true">
                      <BookOpen size={17} />
                    </span>
                    <div>
                      <strong>Was Tagesklar kann</strong>
                      <p>
                        Aufgaben, Stundenplan, Termine, Lernen mit Karteikarten, Quiz und
                        Prüfungstrainer, Tagesabschluss, Serie und Wochenübersicht.
                      </p>
                    </div>
                  </li>
                  <li>
                    <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
                      <ShieldCheck size={17} />
                    </span>
                    <div>
                      <strong>Wo deine Daten liegen</strong>
                      <p>
                        Alles bleibt in diesem Browser auf diesem Gerät gespeichert. Kein Konto,
                        keine Werbung, keine Daten an uns. Für ein anderes Gerät gibt es eine
                        Sicherungsdatei.
                      </p>
                    </div>
                  </li>
                  <li>
                    <span className="icon-tile icon-tile--sm tone-violet" aria-hidden="true">
                      <Sparkles size={17} />
                    </span>
                    <div>
                      <strong>KI ist freiwillig</strong>
                      <p>
                        Mit einem eigenen Schlüssel hilft die KI bei Lernzetteln, Karten und
                        Aufgaben. Ohne Schlüssel funktioniert der Rest vollständig.
                      </p>
                    </div>
                  </li>
                </ul>
                <div className="field">
                  <label htmlFor="setup-name">Wie heißt du? (freiwillig)</label>
                  <input
                    id="setup-name"
                    ref={nameInputRef}
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Nur der Vorname reicht"
                    maxLength={40}
                    autoComplete="given-name"
                  />
                  <p className="field__hint">
                    Erscheint nur als Begrüßung auf der Startseite und lässt sich später ändern.
                  </p>
                </div>
              </>
            ) : null}

            {step === 1 ? (
              <div className="public-profile-grid">
                <div className="field">
                  <label htmlFor="setup-grade">Klasse</label>
                  <select
                    id="setup-grade"
                    value={grade}
                    onChange={(event) => setGrade(event.target.value)}
                  >
                    <option value="">Klasse wählen</option>
                    {PUBLIC_GRADES.map((value) => (
                      <option key={value} value={value}>
                        Klasse {value}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="setup-graduation">Abschlussart (freiwillig)</label>
                  <select
                    id="setup-graduation"
                    value={graduation}
                    onChange={(event) => setGraduation(event.target.value)}
                  >
                    {PUBLIC_GRADUATIONS.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="setup-state">Bundesland (freiwillig)</label>
                  <select
                    id="setup-state"
                    value={schoolState}
                    onChange={(event) => setSchoolState(event.target.value)}
                  >
                    <option value="">Keine Angabe</option>
                    {PUBLIC_STATES.map((entry) => (
                      <option key={entry} value={entry}>
                        {entry}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="setup-school-type">Schulart (freiwillig)</label>
                  <select
                    id="setup-school-type"
                    value={schoolType}
                    onChange={(event) => setSchoolType(event.target.value)}
                  >
                    <option value="">Keine Angabe</option>
                    {PUBLIC_SCHOOL_TYPES.map((entry) => (
                      <option key={entry} value={entry}>
                        {entry}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <>
                <div className="setup-chips" role="group" aria-label="Fächervorschläge">
                  {COMMON_SUBJECTS.map((suggestion) => {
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
                      placeholder="z. B. Darstellen und Gestalten"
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

            {step === 3 ? (
              <>
                <div className="setup-exams">
                  {exams.map((row, index) => (
                    <div key={row.id} className="setup-exam-row public-exam-row">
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
                          onChange={(event) =>
                            updateExamRow(row.id, { date: event.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`setup-exam-type-${row.id}`}>Art</label>
                        <select
                          id={`setup-exam-type-${row.id}`}
                          value={row.type}
                          onChange={(event) =>
                            updateExamRow(row.id, { type: event.target.value })
                          }
                        >
                          {EXAM_TYPES.map((entry) => (
                            <option key={entry.id} value={entry.id}>
                              {entry.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      {exams.length > 1 ? (
                        <button
                          type="button"
                          className="icon-btn icon-btn--quiet setup-exam-row__remove"
                          onClick={() => removeExamRow(row.id)}
                          aria-label={`${examTypeLabel(row.type)} ${index + 1} entfernen`}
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
                  Du kannst beliebig viele Termine eintragen. Leere Zeilen werden einfach
                  übersprungen. Später änderst du sie unter Lernen → Arbeiten.
                </p>
              </>
            ) : null}

            {step === 4 ? (
              <>
                <div className="setup-choice-grid" role="radiogroup" aria-label="Erinnerungen">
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
                    ist. Ist die App ganz geschlossen, kommt nichts – es gibt keine Push-Nachrichten
                    und kein Konto. Du kannst sie jederzeit in den Einstellungen ändern.
                  </p>
                </div>
                <div className="setup-note" role="note">
                  <ShieldCheck size={16} aria-hidden="true" />
                  <p>
                    Deine Eingaben bleiben in diesem Browser. Eine Sicherung in den Einstellungen
                    bringt sie auf ein anderes Gerät.
                  </p>
                </div>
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
              {step > 0 ? (
                <button
                  type="button"
                  className="btn btn--ghost setup-skip-step"
                  onClick={handleSkipStep}
                >
                  {step === STEPS.length - 1 ? 'Überspringen' : 'Schritt überspringen'}
                </button>
              ) : null}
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
