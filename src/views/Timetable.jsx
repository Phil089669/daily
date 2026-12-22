import { useEffect, useState } from 'react';
import { CalendarClock, CalendarDays, Clock3, Plus, Trash2 } from 'lucide-react';
import Modal from '../components/Modal.jsx';
import { DAYS, formatDuration, formatEventDate, toMinutes, weekdayKey } from '../lib/dates.js';
import { toneFor } from '../lib/format.js';

function LessonEditor({ editor, subjectNames, onSave, onDelete, onClose }) {
  const lesson = editor.lesson;
  const [day, setDay] = useState(editor.day);
  const [subject, setSubject] = useState(lesson?.subject || '');
  const [room, setRoom] = useState(lesson?.room || '');
  const [start, setStart] = useState(lesson?.start || '08:00');
  const [end, setEnd] = useState(lesson?.end || '08:45');
  const [error, setError] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const cleanSubject = subject.trim();
    if (!cleanSubject) {
      setError('Bitte gib ein Fach ein.');
      return;
    }
    if (!start || !end) {
      setError('Bitte gib eine Start- und eine Endzeit an.');
      return;
    }
    if (end <= start) {
      setError('Die Endzeit muss nach der Startzeit liegen.');
      return;
    }

    onSave({
      id: lesson?.id || null,
      originalDay: editor.day,
      day,
      subject: cleanSubject,
      room: room.trim(),
      start,
      end,
    });
  };

  return (
    <Modal
      title={lesson ? 'Stunde bearbeiten' : 'Neue Stunde'}
      subtitle="Die Stunde gilt jede Woche an diesem Wochentag."
      onClose={onClose}
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="lesson-day">Wochentag</label>
          <select id="lesson-day" value={day} onChange={(event) => setDay(event.target.value)}>
            {DAYS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.long}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="lesson-subject">Fach</label>
          <input
            id="lesson-subject"
            type="text"
            list="lesson-subjects"
            value={subject}
            onChange={(event) => {
              setSubject(event.target.value);
              setError('');
            }}
            placeholder="z. B. Mathematik"
            maxLength={40}
            required
            autoComplete="off"
            data-autofocus
          />
        </div>

        <div className="field">
          <label htmlFor="lesson-room">Raum (optional)</label>
          <input
            id="lesson-room"
            type="text"
            value={room}
            onChange={(event) => setRoom(event.target.value)}
            placeholder="z. B. B204"
            maxLength={20}
            autoComplete="off"
          />
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="lesson-start">Von</label>
            <input
              id="lesson-start"
              type="time"
              value={start}
              onChange={(event) => {
                setStart(event.target.value);
                setError('');
              }}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="lesson-end">Bis</label>
            <input
              id="lesson-end"
              type="time"
              value={end}
              onChange={(event) => {
                setEnd(event.target.value);
                setError('');
              }}
              required
            />
          </div>
        </div>

        <datalist id="lesson-subjects">
          {subjectNames.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="modal__actions modal__actions--split">
          {lesson ? (
            <button
              type="button"
              className="btn btn--danger-ghost"
              onClick={() => onDelete(editor.day, lesson.id)}
            >
              <Trash2 size={16} aria-hidden="true" />
              Löschen
            </button>
          ) : (
            <span />
          )}
          <div className="modal__actions-right">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Abbrechen
            </button>
            <button type="submit" className="btn btn--primary">
              {lesson ? 'Speichern' : 'Hinzufügen'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default function Timetable({
  state,
  selectedDate,
  onSaveLesson,
  onDeleteLesson,
  photoImport = null,
  onDeleteTimetableWeek,
}) {
  const [activeDay, setActiveDay] = useState(() => weekdayKey(selectedDate) || 'mon');
  const [editor, setEditor] = useState(null);

  useEffect(() => {
    const day = weekdayKey(selectedDate);
    if (day) setActiveDay(day);
  }, [selectedDate]);

  const lessonsByDay = {};
  let totalLessons = 0;
  let totalMinutes = 0;
  const subjectSet = new Set();

  for (const day of DAYS) {
    const lessons = [...(state.timetable[day.key] || [])].sort(
      (a, b) => toMinutes(a.start) - toMinutes(b.start) || toMinutes(a.end) - toMinutes(b.end),
    );
    lessonsByDay[day.key] = lessons;
    totalLessons += lessons.length;
    for (const lesson of lessons) {
      subjectSet.add(lesson.subject);
      totalMinutes += Math.max(0, toMinutes(lesson.end) - toMinutes(lesson.start));
    }
  }

  const subjectNames = [...subjectSet].sort((a, b) => a.localeCompare(b, 'de'));
  const activeDays = DAYS.filter((day) => lessonsByDay[day.key].length > 0).length;

  // Date-specific lessons imported from WebUntis (next two weeks).
  const importedByDate = new Map();
  for (const lesson of [...(state.schoolLessons || [])].sort(
    (a, b) => a.date.localeCompare(b.date) || toMinutes(a.start) - toMinutes(b.start),
  )) {
    if (!importedByDate.has(lesson.date)) importedByDate.set(lesson.date, []);
    importedByDate.get(lesson.date).push(lesson);
  }
  const importedDays = [...importedByDate.entries()].map(([date, lessons]) => ({
    date,
    lessons,
  }));
  // Photo-imported A/B or special weeks (public only; empty in the private app).
  const photoWeeks = Array.isArray(state.timetableWeeks) ? state.timetableWeeks : [];
  const photoWeekGroups = [];
  for (const item of photoWeeks) {
    const week = String(item.week || '').trim() || '—';
    let group = photoWeekGroups.find((entry) => entry.week === week);
    if (!group) {
      group = { week, items: [] };
      photoWeekGroups.push(group);
    }
    group.items.push(item);
  }
  for (const group of photoWeekGroups) {
    group.items.sort(
      (a, b) =>
        DAYS.findIndex((day) => day.key === a.day) - DAYS.findIndex((day) => day.key === b.day) ||
        toMinutes(a.start) - toMinutes(b.start),
    );
  }
  photoWeekGroups.sort((a, b) => a.week.localeCompare(b.week, 'de'));

  const importedTotal = (state.schoolLessons || []).length;
  const importedCancelled = (state.schoolLessons || []).filter((lesson) => lesson.cancelled).length;
  const importedSummary = `${importedTotal} ${importedTotal === 1 ? 'Stunde' : 'Stunden'} in den nächsten zwei Wochen${
    importedCancelled ? ` · ${importedCancelled} Entfall` : ''
  } · wird beim Abgleich mit WebUntis aktualisiert`;

  const summary =
    totalLessons === 0
      ? 'Noch keine Stunden eingetragen. Starte mit deiner ersten Stunde.'
      : `${formatDuration(totalMinutes)} Unterricht · ${subjectSet.size} ${
          subjectSet.size === 1 ? 'Fach' : 'Fächer'
        } · ${activeDays} ${activeDays === 1 ? 'Tag' : 'Tage'}`;

  const handleSave = (input) => {
    onSaveLesson(input);
    setActiveDay(input.day);
    setEditor(null);
  };

  const handleDeleteFromModal = (dayKey, lessonId) => {
    onDeleteLesson(dayKey, lessonId);
    setEditor(null);
  };

  return (
    <div className="view">
      <section className="week-summary glass">
        <div className="week-summary__main">
          <span className="icon-tile tone-blue" aria-hidden="true">
            <CalendarDays size={20} />
          </span>
          <div>
            <h2>Deine Woche</h2>
            <p>{summary}</p>
          </div>
        </div>
        <div className="week-summary__actions">
          {photoImport}
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setEditor({ day: activeDay, lesson: null })}
          >
            <Plus size={18} aria-hidden="true" />
            Stunde hinzufügen
          </button>
        </div>
      </section>

      <div className="day-tabs" role="group" aria-label="Wochentag wählen">
        {DAYS.map((day) => {
          const active = activeDay === day.key;
          return (
            <button
              key={day.key}
              type="button"
              className={`day-tab${active ? ' is-active' : ''}`}
              aria-pressed={active}
              onClick={() => setActiveDay(day.key)}
            >
              <span>{day.short}</span>
              <small>{lessonsByDay[day.key].length}</small>
            </button>
          );
        })}
      </div>

      <div className="timetable-board">
        {DAYS.map((day) => {
          const lessons = lessonsByDay[day.key];
          const isActive = activeDay === day.key;
          return (
            <section
              key={day.key}
              className={`day-column glass${isActive ? ' is-active-mobile' : ''}`}
              aria-label={day.long}
            >
              <header className="day-column__head">
                <div>
                  <h3>{day.long}</h3>
                  <p>
                    {lessons.length === 0
                      ? 'Frei'
                      : `${lessons.length} ${lessons.length === 1 ? 'Stunde' : 'Stunden'}`}
                  </p>
                </div>
                <span className="pill">{lessons.length}</span>
              </header>

              <div className="day-column__list">
                {lessons.length === 0 ? (
                  <p className="day-column__empty">Kein Unterricht eingetragen.</p>
                ) : (
                  lessons.map((lesson) => (
                    <article
                      key={lesson.id}
                      className={`lesson tone-${toneFor(lesson.subject)}`}
                    >
                      <button
                        type="button"
                        className="lesson__main"
                        onClick={() => setEditor({ day: day.key, lesson })}
                        aria-label={`${lesson.subject} am ${day.long} bearbeiten`}
                      >
                        <span className="lesson__time">
                          <Clock3 size={13} aria-hidden="true" />
                          {lesson.start} – {lesson.end}
                        </span>
                        <span className="lesson__subject">{lesson.subject}</span>
                        {lesson.room ? (
                          <span className="lesson__room">Raum {lesson.room}</span>
                        ) : null}
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--quiet lesson__delete"
                        onClick={() => onDeleteLesson(day.key, lesson.id)}
                        aria-label={`${lesson.subject} am ${day.long} löschen`}
                        title="Stunde löschen"
                      >
                        <Trash2 size={16} />
                      </button>
                    </article>
                  ))
                )}
              </div>

              <button
                type="button"
                className="day-column__add"
                onClick={() => setEditor({ day: day.key, lesson: null })}
              >
                <Plus size={15} aria-hidden="true" />
                Stunde hinzufügen
              </button>
            </section>
          );
        })}
      </div>

      {photoWeekGroups.length > 0 ? (
        <section className="import-board glass photo-weeks" aria-labelledby="photo-weeks-title">
          <header className="import-board__head">
            <span className="icon-tile tone-amber" aria-hidden="true">
              <CalendarClock size={20} />
            </span>
            <div className="import-board__copy">
              <h2 id="photo-weeks-title">Abweichende Wochen</h2>
              <p>
                {photoWeeks.length} {photoWeeks.length === 1 ? 'Stunde' : 'Stunden'} aus Foto oder
                Eintrag · gelten nur in der genannten Woche
              </p>
            </div>
          </header>
          <div className="import-days">
            {photoWeekGroups.map((group) => (
              <article key={group.week} className="import-day">
                <h3>Woche {group.week}</h3>
                <ul className="import-day__list">
                  {group.items.map((item) => {
                    const day = DAYS.find((entry) => entry.key === item.day);
                    return (
                      <li key={item.id} className={`import-lesson tone-${toneFor(item.subject)}`}>
                        <span className="import-lesson__time">
                          <Clock3 size={13} aria-hidden="true" />
                          {item.start} – {item.end}
                        </span>
                        <span className="import-lesson__subject">
                          {item.subject}
                          {day ? <em className="import-lesson__tag">{day.long}</em> : null}
                        </span>
                        {item.room ? (
                          <span className="import-lesson__room">Raum {item.room}</span>
                        ) : null}
                        {onDeleteTimetableWeek ? (
                          <button
                            type="button"
                            className="icon-btn icon-btn--quiet photo-week-delete"
                            onClick={() => onDeleteTimetableWeek(item.id)}
                            aria-label={`${item.subject} in Woche ${group.week} löschen`}
                            title="Stunde löschen"
                          >
                            <Trash2 size={15} />
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {importedDays.length > 0 ? (
        <section className="import-board glass" aria-labelledby="import-title">
          <header className="import-board__head">
            <span className="icon-tile tone-teal" aria-hidden="true">
              <CalendarClock size={20} />
            </span>
            <div className="import-board__copy">
              <h2 id="import-title">Aus WebUntis</h2>
              <p>{importedSummary}</p>
            </div>
            <span className="pill pill--accent">Nächste 2 Wochen</span>
          </header>
          <div className="import-days">
            {importedDays.map((day) => (
              <article key={day.date} className="import-day">
                <h3>{formatEventDate(day.date)}</h3>
                <ul className="import-day__list">
                  {day.lessons.map((lesson) => (
                    <li
                      key={lesson.id}
                      className={`import-lesson tone-${toneFor(lesson.subject)}${
                        lesson.cancelled ? ' is-cancelled' : ''
                      }`}
                    >
                      <span className="import-lesson__time">
                        <Clock3 size={13} aria-hidden="true" />
                        {lesson.start} – {lesson.end}
                      </span>
                      <span className="import-lesson__subject">
                        {lesson.subject}
                        {lesson.cancelled ? <em className="import-lesson__tag">Entfall</em> : null}
                      </span>
                      {lesson.room ? (
                        <span className="import-lesson__room">Raum {lesson.room}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {editor ? (
        <LessonEditor
          key={editor.lesson?.id || `new-${editor.day}`}
          editor={editor}
          subjectNames={subjectNames}
          onSave={handleSave}
          onDelete={handleDeleteFromModal}
          onClose={() => setEditor(null)}
        />
      ) : null}
    </div>
  );
}
