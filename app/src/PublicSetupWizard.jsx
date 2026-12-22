import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  GraduationCap,
  Info,
  LayoutGrid,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { SubjectGlyph } from '../../src/components/learn/SubjectGlyph.jsx';
import { EXAM_TYPES, examTypeLabel } from '../../src/lib/learning.js';
import { DAYS } from '../../src/lib/dates.js';
import PhotoTimetableButton from './PhotoTimetable.jsx';
import PhotoExamButton from './PhotoExam.jsx';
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
  isPublicExamType,
  validatePublicExams,
} from './publicSetup.js';
import {
  LEGACY_MODULES,
  MODULE_CATALOG,
  MODULE_GROUPS,
  ROLES,
  hasLearningModules,
  moduleLabels,
  normalizeModules,
  normalizeRole,
  roleById,
  rolePreset,
  toggleModule,
} from './modules.js';
import { ModulePreview, RoleGlyph } from './moduleUi.jsx';
import { legalHref } from './legal.js';

const STEP_DEFS = {
  role: { key: 'role', label: 'Rolle', icon: GraduationCap },
  modules: { key: 'modules', label: 'Module', icon: LayoutGrid },
  class: { key: 'class', label: 'Klasse', icon: GraduationCap },
  subjects: { key: 'subjects', label: 'Fächer', icon: BookOpen },
  timetable: { key: 'timetable', label: 'Stundenplan', icon: Camera },
  exams: { key: 'exams', label: 'Prüfungen', icon: CalendarDays },
  reminders: { key: 'reminders', label: 'Erinnerungen', icon: Bell },
};

function stepsForRole(role, modules = []) {
  if (role !== 'schueler') return ['role', 'modules', 'reminders'].map((key) => STEP_DEFS[key]);
  const keys = ['role', 'modules', 'class', 'subjects'];
  if (Array.isArray(modules) && modules.includes('timetable')) keys.push('timetable');
  keys.push('exams', 'reminders');
  return keys.map((key) => STEP_DEFS[key]);
}

export default function PublicSetupWizard({
  initialName = '',
  initialProfile = {},
  remindersEnabled = true,
  today,
  onFinish,
  quota = null,
  onRunAiAction,
}) {
  // New users always choose their role explicitly in the first step.
  const [step, setStep] = useState(0);
  const [role, setRole] = useState('');
  const [modules, setModules] = useState(() => normalizeModules([]));
  const [roleError, setRoleError] = useState('');
  const [schoolOpen, setSchoolOpen] = useState(false);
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
  const [timetableRows, setTimetableRows] = useState([]);
  const [wantsReminders, setWantsReminders] = useState(Boolean(remindersEnabled));
  const headingRef = useRef(null);
  const rowCounter = useRef(1);
  const initialReminders = Boolean(remindersEnabled);
  const steps = stepsForRole(role || 'schueler', modules);
  const currentStep = steps[step] || steps[0];
  const currentKey = currentStep.key;
  const StepIcon = currentStep.icon;
  const activeRole = roleById(role || 'schueler');
  const learningSelected = hasLearningModules(modules);
  const schoolModules = MODULE_CATALOG.filter((entry) => entry.group === 'school');
  const generalModules = MODULE_CATALOG.filter((entry) => entry.group === 'general');

  useEffect(() => {
    headingRef.current?.focus();
  }, [currentKey]);

  const selectRole = (nextRole) => {
    setRole(nextRole);
    setRoleError('');
    setModules(rolePreset(nextRole));
    setSchoolOpen(nextRole === 'schueler');
  };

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

  const applyPhotoExams = (detected) => {
    if (!Array.isArray(detected) || !detected.length) return;
    setExams((previous) => {
      const next = previous.map((row) => ({ ...row }));
      for (const item of detected) {
        const row = {
          subject: normalizeSubjectName(item.subject),
          date: item.date || '',
          type: isPublicExamType(item.type) ? item.type : 'klassenarbeit',
        };
        const emptyIndex = next.findIndex(
          (entry) => !String(entry.subject || '').trim() && !String(entry.date || '').trim(),
        );
        if (emptyIndex >= 0) {
          next[emptyIndex] = { ...next[emptyIndex], ...row };
        } else {
          rowCounter.current += 1;
          next.push({ id: `exam-row-${rowCounter.current}`, ...row });
        }
      }
      return next;
    });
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
    const isSchoolRole = normalizeRole(role) === 'schueler';
    onFinish({
      name: normalizeFirstName(name),
      role: normalizeRole(role),
      modules: normalizeModules(modules),
      grade: isSchoolRole ? grade : '',
      schoolState: isSchoolRole ? schoolState : '',
      schoolType: isSchoolRole ? schoolType : '',
      graduation: isSchoolRole ? graduation : '',
      subjectNames: isSchoolRole ? collectSubjects() : [],
      exams: isSchoolRole ? cleanExams() : [],
      timetable: isSchoolRole ? timetableRows : [],
      remindersEnabled: wantsReminders,
    });
  };

  const goNext = () => {
    setStep((previous) => Math.min(steps.length - 1, previous + 1));
  };

  const handleNext = () => {
    if (currentKey === 'role') {
      if (!role) {
        setRoleError('Bitte wähle eine Rolle aus.');
        return;
      }
      setRoleError('');
      goNext();
      return;
    }
    if (currentKey === 'modules') {
      goNext();
      return;
    }
    if (currentKey === 'subjects') {
      const merged = collectSubjects();
      setSubjectNames(merged);
      setCustomSubject('');
      syncExamSubject(merged);
      setExamError('');
      goNext();
      return;
    }
    if (currentKey === 'exams') {
      const error = validatePublicExams(exams, today);
      if (error) {
        setExamError(error);
        return;
      }
      setExamError('');
      goNext();
      return;
    }
    if (currentKey === 'reminders') {
      finish();
      return;
    }
    goNext();
  };

  const handleSkipStep = () => {
    if (currentKey === 'reminders') {
      finish();
      return;
    }
    if (currentKey === 'subjects') {
      setCustomSubject('');
      syncExamSubject(subjectNames);
    }
    if (currentKey === 'exams') setExamError('');
    goNext();
  };

  const handleBack = () => {
    setExamError('');
    setStep((previous) => Math.max(0, previous - 1));
  };

  const handleSkipAll = () => {
    onFinish({
      name: '',
      role: 'schueler',
      modules: LEGACY_MODULES,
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
    currentKey === 'role'
      ? 'Wer bist du?'
      : currentKey === 'modules'
        ? 'Welche Bereiche willst du?'
        : currentKey === 'class'
          ? 'In welche Klasse gehst du?'
          : currentKey === 'subjects'
            ? 'Welche Fächer hast du?'
            : currentKey === 'timetable'
              ? 'Stundenplan abfotografieren?'
              : currentKey === 'exams'
                ? 'Welche Prüfungstermine stehen an?'
                : 'Willst du Erinnerungen?';
  const subline =
    currentKey === 'role'
      ? 'Wähle deine Rolle. Sie schlägt passende Module vor und schränkt nichts dauerhaft ein.'
      : currentKey === 'modules'
        ? 'Tippe Module an oder ab. „Heute“ bleibt immer dabei; alles änderst du später unter „Meine Bereiche“.'
        : currentKey === 'class'
          ? 'Klasse, Bundesland und Schulart sind freiwillig. Sie helfen nur, Themen passend einzuordnen.'
          : currentKey === 'subjects'
            ? 'Tippe übliche Fächer an oder trage eigene ein. Du kannst alles später ändern.'
            : currentKey === 'timetable'
              ? 'Fotografiere deinen Stundenplan. Die KI liest die Tabelle; du prüfst und bestätigst jede Zeile, bevor etwas gespeichert wird.'
              : currentKey === 'exams'
                ? 'Fach, Datum und Art. Du kannst so viele Prüfungen eintragen, wie du brauchst.'
                : 'Ruhige Hinweise, kein Druck. Du entscheidest.';

  return (
    <div className="setup public-setup">
      <header className="setup-topbar">
        <div className="setup-brand">
          <img
            src={`${import.meta.env.BASE_URL}icons/dayclear-icon-192.png`}
            width="36"
            height="36"
            alt=""
          />
          <div>
            <strong>Dayclear</strong>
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
            {role ? `Schritt ${step + 1} von ${steps.length}` : 'Schritt 1'} · {currentStep.label}
          </p>
          <div className="setup-progress" aria-hidden="true">
            {steps.map((entry, index) => (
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
            {currentKey === 'role' ? (
              <>
                <div className="setup-role-grid" role="radiogroup" aria-label="Rolle wählen">
                  {ROLES.map((entry) => {
                    const selected = role === entry.id;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        data-role={entry.id}
                        className={`setup-role-card${selected ? ' is-selected' : ''}`}
                        onClick={() => selectRole(entry.id)}
                      >
                        <span className="setup-role-card__icon" aria-hidden="true">
                          <RoleGlyph id={entry.id} size={22} />
                        </span>
                        <span className="setup-role-card__copy">
                          <strong>{entry.label}</strong>
                          <span>{entry.sentence}</span>
                        </span>
                        <span className="setup-role-card__check" aria-hidden="true">
                          {selected ? <Check size={15} strokeWidth={3} /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {roleError ? (
                  <p className="form-error" role="alert">
                    {roleError}
                  </p>
                ) : null}
                <div className="field setup-name-field">
                  <label htmlFor="setup-name">Wie heißt du? (freiwillig)</label>
                  <input
                    id="setup-name"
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
                <p className="setup-hint setup-privacy-hint">
                  <ShieldCheck size={15} aria-hidden="true" />
                  Alles bleibt in diesem Browser auf diesem Gerät. Kein Konto, keine Werbung.
                </p>
              </>
            ) : null}

            {currentKey === 'modules' ? (
              <>
                <div className="setup-module-head">
                  <p className="setup-hint">
                    <strong>Vorschlag für {activeRole.label}:</strong>{' '}
                    {moduleLabels(modules).length} Module sind vorgewählt. Tippe Karten an oder ab.
                  </p>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm setup-module-reset"
                    onClick={() => setModules(rolePreset(role || 'schueler'))}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    Vorschlag neu laden
                  </button>
                </div>

                <section className="setup-module-group" aria-labelledby="setup-modules-general">
                  <h2 id="setup-modules-general">
                    {MODULE_GROUPS.general}
                    <span>{generalModules.length} Module</span>
                  </h2>
                  <div className="setup-module-grid">
                    {generalModules.map((entry) => {
                      const selected = modules.includes(entry.id);
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          role="switch"
                          aria-checked={selected}
                          data-module-id={entry.id}
                          disabled={entry.locked}
                          className={`setup-module-card${selected ? ' is-selected' : ''}${
                            entry.locked ? ' is-locked' : ''
                          }`}
                          onClick={() => setModules((previous) => toggleModule(previous, entry.id))}
                        >
                          <ModulePreview id={entry.id} size="sm" />
                          <span className="setup-module-card__copy">
                            <strong>{entry.label}</strong>
                            <span>{entry.sentence}</span>
                          </span>
                          <span className="setup-module-switch" aria-hidden="true">
                            {entry.locked ? (
                              <Lock size={13} strokeWidth={2.2} />
                            ) : selected ? (
                              <Check size={14} strokeWidth={3} />
                            ) : null}
                          </span>
                          {entry.locked ? (
                            <span className="setup-module-card__lock">Immer dabei</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="setup-module-group" aria-labelledby="setup-modules-school">
                  <h2 id="setup-modules-school">
                    {MODULE_GROUPS.school}
                    <span>{schoolModules.length} Module</span>
                  </h2>
                  {role === 'schueler' || schoolOpen ? (
                    <div className="setup-module-grid">
                      {schoolModules.map((entry) => {
                        const selected = modules.includes(entry.id);
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            role="switch"
                            aria-checked={selected}
                            data-module-id={entry.id}
                            className={`setup-module-card${selected ? ' is-selected' : ''}`}
                            onClick={() => setModules((previous) => toggleModule(previous, entry.id))}
                          >
                            <ModulePreview id={entry.id} size="sm" />
                            <span className="setup-module-card__copy">
                              <strong>{entry.label}</strong>
                              <span>{entry.sentence}</span>
                            </span>
                            <span className="setup-module-switch" aria-hidden="true">
                              {selected ? <Check size={14} strokeWidth={3} /> : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm setup-module-more"
                      onClick={() => setSchoolOpen(true)}
                    >
                      <Plus size={14} aria-hidden="true" />
                      Schul-Module anzeigen (optional)
                    </button>
                  )}
                  {role === 'schueler' ? (
                    <p className="setup-hint">
                      Für Klasse, Fächer und Prüfungstermine kommt gleich die gewohnte
                      Schülereinrichtung.
                    </p>
                  ) : null}
                </section>
              </>
            ) : null}

            {currentKey === 'class' ? (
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

            {currentKey === 'subjects' ? (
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

            {currentKey === 'timetable' ? (
              <>
                <div className="setup-photo-block">
                  <PhotoTimetableButton
                    quota={quota}
                    onRunAiAction={onRunAiAction}
                    hasExisting={false}
                    triggerClassName="btn btn--primary"
                    doneHint="Gespeichert wird der Stundenplan mit „Fertig – los geht's“ am Ende der Einrichtung."
                    onApply={(rows) => {
                      setTimetableRows(rows);
                      return { total: rows.length };
                    }}
                  />
                  <p className="setup-hint">
                    Du kannst den Schritt überspringen und die Stunden später im Bereich
                    Stundenplan eintragen – von Hand oder per Foto. Ohne KI-Schlüssel bleibt die
                    manuelle Eingabe.
                  </p>
                </div>
                {timetableRows.length > 0 ? (
                  <div className="setup-timetable-summary">
                    <p className="setup-hint" role="status">
                      <strong>
                        {timetableRows.length} {timetableRows.length === 1 ? 'Stunde' : 'Stunden'}{' '}
                        vorgemerkt.
                      </strong>{' '}
                      Gespeichert wird mit „Fertig – los geht's“ am Ende der Einrichtung.
                    </p>
                    <ul className="photo-summary-list">
                      {timetableRows.map((row, index) => {
                        const day = DAYS.find((entry) => entry.key === row.day);
                        return (
                          <li key={`${row.day}-${row.start}-${row.subject}-${index}`}>
                            {day ? day.short : row.day} · {row.start}–{row.end} · {row.subject}
                            {row.room ? ` · Raum ${row.room}` : ''}
                            {row.week && row.week !== 'every' ? ` · Woche ${row.week}` : ''}
                          </li>
                        );
                      })}
                    </ul>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => setTimetableRows([])}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      Vorgemerkte Stunden verwerfen
                    </button>
                  </div>
                ) : null}
              </>
            ) : null}

            {currentKey === 'exams' ? (
              <>
                <div className="setup-photo-block setup-exam-photo">
                  <PhotoExamButton
                    quota={quota}
                    onRunAiAction={onRunAiAction}
                    today={today}
                    pickOne={false}
                    applyHint="Die Termine werden in die Liste übernommen. Gespeichert wird erst mit „Fertig – los geht's“."
                    onApply={applyPhotoExams}
                  />
                  <p className="setup-hint">
                    Termin und Fach aus einem Elternbrief oder einer Nachricht übernehmen. Du kannst
                    die Zeilen danach ändern oder Termine von Hand ergänzen.
                  </p>
                </div>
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

            {currentKey === 'reminders' ? (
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
                      {learningSelected
                        ? 'Ruhige Hinweise auf Termine, Aufgaben und Lernen.'
                        : 'Ruhige Hinweise auf Termine und Aufgaben.'}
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
                    Erinnerungen laufen nur, solange Dayclear geöffnet oder im Hintergrund offen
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
                  {step === steps.length - 1 ? 'Überspringen' : 'Schritt überspringen'}
                </button>
              ) : null}
              <button type="submit" className="btn btn--primary">
                {step === steps.length - 1 ? "Fertig – los geht's" : 'Weiter'}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>

        <p className="setup-footnote">
          Alles lässt sich später in den Einstellungen ändern – ohne Konto und ohne Kosten.
        </p>
        <nav className="setup-legal" aria-label="Rechtliches">
          <a href={legalHref('')}>Rechtliches</a>
          <a href={legalHref('impressum')}>Impressum</a>
          <a href={legalHref('datenschutz')}>Datenschutz</a>
        </nav>
      </main>
    </div>
  );
}
