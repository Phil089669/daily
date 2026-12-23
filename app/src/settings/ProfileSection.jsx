import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Check,
  FolderOpen,
  ShieldCheck,
  User,
} from 'lucide-react';
import CardHead from '../../../src/components/CardHead.jsx';
import { normalizeFirstName } from '../../../src/lib/setup.js';
import {
  PUBLIC_GRADES,
  PUBLIC_GRADUATIONS,
  PUBLIC_SCHOOL_TYPES,
  PUBLIC_STATES,
} from '../publicSetup.js';

export default function ProfileSection({
  state,
  schoolSelected,
  learningSelected,
  weeklySelected,
  closureSelected,
  subjectsCount,
  examsCount,
  onNavigate,
  onChangeName,
  onChangeProfile,
}) {
  const [nameDraft, setNameDraft] = useState(() => state?.meta?.ownerName || '');
  const [nameSaved, setNameSaved] = useState(false);
  const [profileDraft, setProfileDraft] = useState(() => ({
    grade: state?.meta?.grade || '',
    schoolState: state?.meta?.schoolState || '',
    schoolType: state?.meta?.schoolType || '',
    graduation: state?.meta?.graduation || '',
  }));
  const [profileSaved, setProfileSaved] = useState(false);
  const savedName = state?.meta?.ownerName || '';
  const nameDirty = normalizeFirstName(nameDraft) !== savedName;
  const profileDirty =
    profileDraft.grade !== (state?.meta?.grade || '') ||
    profileDraft.schoolState !== (state?.meta?.schoolState || '') ||
    profileDraft.schoolType !== (state?.meta?.schoolType || '') ||
    profileDraft.graduation !== (state?.meta?.graduation || '');

  useEffect(() => {
    setNameDraft(state?.meta?.ownerName || '');
  }, [state?.meta?.ownerName]);

  useEffect(() => {
    setProfileDraft({
      grade: state?.meta?.grade || '',
      schoolState: state?.meta?.schoolState || '',
      schoolType: state?.meta?.schoolType || '',
      graduation: state?.meta?.graduation || '',
    });
  }, [state?.meta?.grade, state?.meta?.schoolState, state?.meta?.schoolType, state?.meta?.graduation]);

  const handleNameSubmit = (event) => {
    event.preventDefault();
    if (!onChangeName) return;
    onChangeName(nameDraft);
    setNameSaved(true);
  };

  const handleProfileSubmit = (event) => {
    event.preventDefault();
    if (!onChangeProfile) return;
    onChangeProfile(profileDraft);
    setProfileSaved(true);
  };

  const updateProfile = (patch) => {
    setProfileDraft((previous) => ({ ...previous, ...patch }));
    setProfileSaved(false);
  };

  return (
    <>
      <section className="card glass settings-section" aria-labelledby="profile-title">
        <CardHead
          icon={User}
          tone="blue"
          titleId="profile-title"
          title="Profil & Einrichtung"
          subtitle={
            schoolSelected
              ? 'Name, Klasse, Fächer und Prüfungen – jederzeit änderbar.'
              : 'Name und Rolle – jederzeit änderbar.'
          }
        />

        <form className="settings-profile-form" onSubmit={handleNameSubmit}>
          <div className="field">
            <label htmlFor="settings-owner-name">Vorname</label>
            <input
              id="settings-owner-name"
              type="text"
              value={nameDraft}
              onChange={(event) => {
                setNameDraft(event.target.value);
                setNameSaved(false);
              }}
              placeholder="Dein Vorname"
              maxLength={40}
              autoComplete="given-name"
            />
          </div>
          <button
            type="submit"
            className="btn btn--soft btn--sm"
            disabled={!nameDirty || !onChangeName}
          >
            <Check size={15} aria-hidden="true" />
            Name speichern
          </button>
        </form>
        {nameSaved ? (
          <p className="settings-permission-note" role="status">
            Name gespeichert.
          </p>
        ) : null}

        {schoolSelected ? (
          <>
        <form className="settings-profile-form" onSubmit={handleProfileSubmit}>
          <div className="public-settings-profile-grid">
            <div className="field">
              <label htmlFor="settings-grade">Klasse</label>
              <select
                id="settings-grade"
                value={profileDraft.grade}
                onChange={(event) => updateProfile({ grade: event.target.value })}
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
              <label htmlFor="settings-graduation">Abschlussart (freiwillig)</label>
              <select
                id="settings-graduation"
                value={profileDraft.graduation}
                onChange={(event) => updateProfile({ graduation: event.target.value })}
              >
                {PUBLIC_GRADUATIONS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="settings-school-state">Bundesland (freiwillig)</label>
              <select
                id="settings-school-state"
                value={profileDraft.schoolState}
                onChange={(event) => updateProfile({ schoolState: event.target.value })}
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
              <label htmlFor="settings-school-type">Schulart (freiwillig)</label>
              <select
                id="settings-school-type"
                value={profileDraft.schoolType}
                onChange={(event) => updateProfile({ schoolType: event.target.value })}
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
          <button
            type="submit"
            className="btn btn--soft btn--sm"
            disabled={!profileDirty || !onChangeProfile}
          >
            <Check size={15} aria-hidden="true" />
            Profil speichern
          </button>
        </form>
        {profileSaved ? (
          <p className="settings-permission-note" role="status">
            Profil gespeichert.
          </p>
        ) : null}
          </>
        ) : null}

        {learningSelected ? (
          <>
        <div className="settings-row">
          <span className="icon-tile icon-tile--sm tone-violet" aria-hidden="true">
            <BookOpen size={17} />
          </span>
          <div className="settings-row__text">
            <strong>Fächer &amp; Prüfungen</strong>
            <p>
              {subjectsCount} {subjectsCount === 1 ? 'Fach' : 'Fächer'} · {examsCount}{' '}
              {examsCount === 1 ? 'Prüfung' : 'Prüfungen'} eingetragen. Fächer und Prüfungen
              legst du unter Lernen an oder änderst sie dort.
            </p>
          </div>
          <div className="settings-profile-actions">
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => onNavigate('learn', 'subjects')}
            >
              Fächer
            </button>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => onNavigate('learn', 'exams')}
            >
              Prüfungen
            </button>
          </div>
        </div>

        <div className="settings-row">
          <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
            <FolderOpen size={17} />
          </span>
          <div className="settings-row__text">
            <strong>Lernunterlagen</strong>
            <p>
              Materialien, Lernzettel und Karteikarten findest du unter Lernen. Die KI richtest du
              oben mit deinem Schlüssel ein. Fotos, PDFs und Texte bleiben in diesem Browser.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--soft btn--sm settings-row__btn"
            onClick={() => onNavigate('learn', 'materials')}
          >
            Materialien
          </button>
        </div>
          </>
        ) : null}

        <p className="settings-note">
          <ShieldCheck size={14} aria-hidden="true" />
          Erinnerungen stellst du unter „Erinnerungen“ ein. Name und Einrichtung bleiben in diesem
          Browser gespeichert.
        </p>
      </section>

      {weeklySelected ? (
      <section className="card glass settings-section" aria-labelledby="weekly-settings-title">
        <CardHead
          icon={CalendarClock}
          tone="teal"
          titleId="weekly-settings-title"
          title="Wochenübersicht"
          subtitle="Die letzten sieben Tage im Rückblick."
        />

        <div className="settings-row">
          <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
            <CalendarClock size={17} />
          </span>
          <div className="settings-row__text">
            <strong>Was in dieser Woche lief</strong>
            <p>
              {learningSelected
                ? 'Erledigte Aufgaben, Lernzeit und Tagesabschluss – ehrlich gezählt, ohne Schätzwerte. Tage ohne Eintrag bleiben leer.'
                : `Erledigte Aufgaben${closureSelected ? ', Fokuszeit und Tagesabschluss' : ' und Fokuszeit'} – ehrlich gezählt, ohne Schätzwerte. Tage ohne Eintrag bleiben leer.`}
            </p>
          </div>
          <button
            type="button"
            className="btn btn--soft btn--sm settings-row__btn"
            onClick={() => onNavigate('weekly')}
          >
            Ansehen
          </button>
        </div>
      </section>
      ) : null}
    </>
  );
}
