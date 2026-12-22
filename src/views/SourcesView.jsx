import { useEffect, useState } from 'react';
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  CloudCog,
  LockKeyhole,
  PlugZap,
  RefreshCw,
  Server,
  ShieldCheck,
  TriangleAlert,
  Unplug,
} from 'lucide-react';
import InstallCard from '../components/InstallCard.jsx';
import { countLabel } from '../hooks/useSources.js';
import { pickText } from '../lib/runtime.js';

const SOURCE_LABEL = { calendar: 'Kalender', webuntis: 'WebUntis' };
const plural = (count, one, many) => (count === 1 ? one : many);

function formatSyncTime(iso) {
  if (!iso) return 'Noch nie';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unbekannt';
  const now = new Date();
  const time = new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  if (date.toDateString() === now.toDateString()) return `Heute, ${time}`;
  const day = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' }).format(date);
  return `${day}, ${time}`;
}

function formatDayShort(key) {
  if (!key) return '';
  const date = new Date(`${key}T12:00:00`);
  if (Number.isNaN(date.getTime())) return key;
  return new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' }).format(date);
}

function StatusBadge({ source }) {
  let state = 'idle';
  let label = 'Nicht verbunden';
  if (source) {
    if (source.lastStatus === 'error') {
      state = 'error';
      label = 'Fehler';
    } else {
      state = 'connected';
      label = 'Verbunden';
    }
  }
  return (
    <span className={`source-status source-status--${state}`}>
      <span className="source-status__dot" aria-hidden="true" />
      {label}
    </span>
  );
}

function SourceFeedback({ source, feedback }) {
  const showLastError =
    source?.lastStatus === 'error' &&
    source.lastError &&
    feedback?.text !== source.lastError;
  return (
    <>
      {showLastError ? (
        <p className="source-feedback source-feedback--error" role="alert">
          <TriangleAlert size={14} aria-hidden="true" />
          <span>{source.lastError}</span>
        </p>
      ) : null}
      {feedback ? (
        <p
          className={`source-feedback source-feedback--${feedback.type}`}
          role={feedback.type === 'error' ? 'alert' : 'status'}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 size={14} aria-hidden="true" />
          ) : (
            <TriangleAlert size={14} aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </p>
      ) : null}
    </>
  );
}

function CalendarCard({ source, status, busy, feedback, onTest, onSync, onDisconnect }) {
  const [url, setUrl] = useState('');
  const [name, setName] = useState(source?.name || '');
  const offline = status.serverUp === false;
  const disabled = busy || offline;

  useEffect(() => {
    setName(source?.name || '');
    setUrl('');
  }, [source?.connectedAt, source?.name]);

  const handleSubmit = (event) => {
    event.preventDefault();
    onTest({ url: url.trim(), name: name.trim() });
  };

  return (
    <article className={`source-card source-card--live glass tone-violet${source ? ' is-connected' : ''}`}>
      <div className="source-card__top">
        <div className="source-card__id">
          <span className="icon-tile" aria-hidden="true">
            <CalendarDays size={20} />
          </span>
          <div>
            <h3>Kalender</h3>
            <p className="source-card__sub">ICS-Link · Termine für die nächsten Wochen</p>
          </div>
        </div>
        <StatusBadge source={source} />
      </div>

      <p className="source-card__lead">
        Übernimm Termine aus deinem Kalender. Tagesklar liest den Link aus und zeigt die Termine
        im Tagesplan. Doppelte Einträge entstehen nicht.
      </p>

      {source ? (
        <dl className="source-meta">
          <div>
            <dt>Kalender</dt>
            <dd>{source.name}</dd>
          </div>
          <div>
            <dt>Adresse</dt>
            <dd className="source-meta__mono">{source.urlMasked}</dd>
          </div>
          <div>
            <dt>Letzter Abgleich</dt>
            <dd>{formatSyncTime(source.lastSyncAt)}</dd>
          </div>
          <div>
            <dt>Termine</dt>
            <dd>
              {source.lastCount != null
                ? countLabel(source.lastCount, 'Termin', 'Termine')
                : 'Noch keine'}
            </dd>
          </div>
        </dl>
      ) : null}

      <SourceFeedback source={source} feedback={feedback} />

      <form className="source-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="calendar-url">ICS-Adresse</label>
          <input
            id="calendar-url"
            type="url"
            inputMode="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder={
              source
                ? 'Gespeichert – leer lassen oder neue Adresse eingeben'
                : 'https://…/kalender.ics'
            }
            autoComplete="off"
            spellCheck={false}
          />
          <p className="field__hint">
            Den Link findest du in deinem Kalender als „Privatadresse“, „ICS-Link“ oder
            „Export“.
          </p>
        </div>

        <div className="field">
          <label htmlFor="calendar-name">Name des Kalenders (optional)</label>
          <input
            id="calendar-name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="z. B. Schule oder Familie"
            maxLength={40}
            autoComplete="off"
          />
        </div>

        <div className="source-actions">
          <button type="submit" className="btn btn--primary" disabled={disabled}>
            {busy ? (
              <RefreshCw size={16} className="spin" aria-hidden="true" />
            ) : (
              <PlugZap size={16} aria-hidden="true" />
            )}
            {busy ? 'Wird geprüft…' : 'Verbindung testen'}
          </button>
          {source ? (
            <>
              <button
                type="button"
                className="btn btn--soft"
                onClick={onSync}
                disabled={disabled}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Jetzt aktualisieren
              </button>
              <button
                type="button"
                className="btn btn--danger-ghost"
                onClick={onDisconnect}
                disabled={busy}
              >
                <Unplug size={16} aria-hidden="true" />
                Trennen
              </button>
            </>
          ) : null}
        </div>
      </form>

      <p className="source-privacy">
        <LockKeyhole size={13} aria-hidden="true" />
        Die Adresse wird nur auf diesem PC gespeichert und vom lokalen Server abgerufen.
      </p>
    </article>
  );
}

function WebuntisCard({ source, status, busy, feedback, absences, onTest, onSync, onDisconnect }) {
  const [school, setSchool] = useState(source?.school || '');
  const [server, setServer] = useState(source?.server || '');
  const [username, setUsername] = useState(source?.username || '');
  const [password, setPassword] = useState('');
  const offline = status.serverUp === false;
  const disabled = busy || offline;

  useEffect(() => {
    setSchool(source?.school || '');
    setServer(source?.server || '');
    setUsername(source?.username || '');
    setPassword('');
  }, [source?.connectedAt, source?.school, source?.server, source?.username]);

  const handleSubmit = (event) => {
    event.preventDefault();
    onTest({
      school: school.trim(),
      server: server.trim(),
      username: username.trim(),
      password,
    });
  };

  const unavailable = source?.unavailable || {};
  const unavailableList = [];
  if (unavailable.exams) unavailableList.push('Arbeiten');
  if (unavailable.homework) unavailableList.push('Hausaufgaben');
  if (unavailable.absences) unavailableList.push('Fehlzeiten');

  return (
    <article className={`source-card source-card--live glass tone-teal${source ? ' is-connected' : ''}`}>
      <div className="source-card__top">
        <div className="source-card__id">
          <span className="icon-tile" aria-hidden="true">
            <CalendarClock size={20} />
          </span>
          <div>
            <h3>WebUntis</h3>
            <p className="source-card__sub">Stundenplan · Arbeiten · Hausaufgaben · Fehlzeiten</p>
          </div>
        </div>
        <StatusBadge source={source} />
      </div>

      <p className="source-card__lead">
        Holt den Stundenplan der nächsten zwei Wochen und, wenn deine Schule es liefert,
        Arbeiten, Hausaufgaben und Fehlzeiten. Alles landet mit Quelle in deinen Ansichten.
      </p>

      {source ? (
        <>
          <dl className="source-meta">
            <div>
              <dt>Schule</dt>
              <dd>{source.school}</dd>
            </div>
            <div>
              <dt>Server</dt>
              <dd className="source-meta__mono">{source.server}</dd>
            </div>
            <div>
              <dt>Benutzername</dt>
              <dd>{source.username}</dd>
            </div>
            <div>
              <dt>Letzter Abgleich</dt>
              <dd>{formatSyncTime(source.lastSyncAt)}</dd>
            </div>
          </dl>

          {source.counts ? (
            <ul className="source-stats" aria-label="Übernommene WebUntis-Daten">
              <li>
                <strong>{source.counts.lessons ?? 0}</strong>
                <span>{plural(source.counts.lessons ?? 0, 'Stunde', 'Stunden')}</span>
              </li>
              <li>
                <strong>{source.counts.exams ?? 0}</strong>
                <span>{plural(source.counts.exams ?? 0, 'Arbeit', 'Arbeiten')}</span>
              </li>
              <li>
                <strong>{source.counts.homework ?? 0}</strong>
                <span>{plural(source.counts.homework ?? 0, 'Hausaufgabe', 'Hausaufgaben')}</span>
              </li>
              <li>
                <strong>{source.counts.absences ?? 0}</strong>
                <span>{plural(source.counts.absences ?? 0, 'Fehlzeit', 'Fehlzeiten')}</span>
              </li>
            </ul>
          ) : null}

          {unavailableList.length ? (
            <p className="source-note">
              Über die Schnittstelle nicht verfügbar: {unavailableList.join(', ')}. Deine Schule
              gibt diese Daten nicht frei.
            </p>
          ) : null}

          {Array.isArray(absences) && absences.length > 0 ? (
            <div className="absence-list">
              <p className="absence-list__title">
                <strong>Fehlzeiten</strong>
                <span>{countLabel(absences.length, 'Eintrag', 'Einträge')}</span>
              </p>
              <ul>
                {absences.slice(0, 5).map((absence) => (
                  <li key={absence.id}>
                    <span className="absence-list__date">
                      {formatDayShort(absence.date)}
                      {absence.endDate && absence.endDate !== absence.date
                        ? ` – ${formatDayShort(absence.endDate)}`
                        : ''}
                    </span>
                    <span className="absence-list__time">
                      {absence.start && absence.end ? `${absence.start}–${absence.end}` : 'Tag'}
                    </span>
                    <span
                      className={`absence-list__status${
                        absence.excused === true
                          ? ' is-excused'
                          : absence.excused === false
                            ? ' is-open'
                            : ''
                      }`}
                    >
                      {absence.excused === true
                        ? 'Entschuldigt'
                        : absence.excused === false
                          ? 'Offen'
                          : 'Unklar'}
                    </span>
                    {absence.reason ? (
                      <span className="absence-list__reason">{absence.reason}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              {absences.length > 5 ? (
                <p className="absence-list__more">+ {absences.length - 5} weitere</p>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}

      <SourceFeedback source={source} feedback={feedback} />

      <form className="source-form" onSubmit={handleSubmit} noValidate>
        <div className="form-row">
          <div className="field">
            <label htmlFor="webuntis-school">Schule</label>
            <input
              id="webuntis-school"
              type="text"
              value={school}
              onChange={(event) => setSchool(event.target.value)}
              placeholder="Schulname laut WebUntis"
              autoComplete="organization"
              maxLength={80}
            />
          </div>
          <div className="field">
            <label htmlFor="webuntis-server">Server</label>
            <input
              id="webuntis-server"
              type="text"
              value={server}
              onChange={(event) => setServer(event.target.value)}
              placeholder="z. B. wolke.webuntis.com"
              autoComplete="off"
              spellCheck={false}
              maxLength={120}
            />
          </div>
        </div>
        <p className="field__hint">
          Beides steht auf der WebUntis-Anmeldeseite deiner Schule: der Server in der Adresse
          (z. B. wolke.webuntis.com) und der Schulname im Anmeldefeld.
        </p>

        <div className="form-row">
          <div className="field">
            <label htmlFor="webuntis-user">Benutzername</label>
            <input
              id="webuntis-user"
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Dein WebUntis-Benutzername"
              autoComplete="username"
              spellCheck={false}
              maxLength={80}
            />
          </div>
          <div className="field">
            <label htmlFor="webuntis-password">Passwort</label>
            <input
              id="webuntis-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={source ? 'Gespeichert – leer lassen zum Beibehalten' : 'Passwort'}
              autoComplete="current-password"
              maxLength={200}
            />
          </div>
        </div>

        <div className="source-actions">
          <button type="submit" className="btn btn--primary" disabled={disabled}>
            {busy ? (
              <RefreshCw size={16} className="spin" aria-hidden="true" />
            ) : (
              <PlugZap size={16} aria-hidden="true" />
            )}
            {busy ? 'Wird geprüft…' : 'Verbindung testen'}
          </button>
          {source ? (
            <>
              <button
                type="button"
                className="btn btn--soft"
                onClick={onSync}
                disabled={disabled}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Jetzt aktualisieren
              </button>
              <button
                type="button"
                className="btn btn--danger-ghost"
                onClick={onDisconnect}
                disabled={busy}
              >
                <Unplug size={16} aria-hidden="true" />
                Trennen
              </button>
            </>
          ) : null}
        </div>
      </form>

      <p className="source-privacy">
        <LockKeyhole size={13} aria-hidden="true" />
        Zugangsdaten werden nur auf diesem PC gespeichert und nur an WebUntis gesendet. Das
        Passwort geht nie zurück an den Browser.
      </p>
    </article>
  );
}

export default function SourcesView({
  sources,
  state,
  requestConfirm,
  canInstall,
  installed,
  onInstall,
}) {
  const { status, busy, feedback } = sources;
  const calendar = status.calendar;
  const webuntis = status.webuntis;
  const connectedCount = (calendar ? 1 : 0) + (webuntis ? 1 : 0);
  const serverDown = status.serverUp === false;
  const sampleActive = Boolean(state?.meta?.sampleData);

  const confirmDisconnect = (kind) => {
    if (!requestConfirm) return;
    const name = SOURCE_LABEL[kind];
    const message =
      kind === 'calendar'
        ? 'Die gespeicherte Adresse wird von diesem PC gelöscht. Importierte Kalendertermine werden aus Tagesklar entfernt. Eigene Termine, Aufgaben und Projekte bleiben erhalten.'
        : 'Schule, Benutzername und Passwort werden von diesem PC gelöscht. Importierte Stunden, Arbeiten und Hausaufgaben aus WebUntis werden aus Tagesklar entfernt. Eigene Einträge bleiben erhalten.';
    requestConfirm({
      title: `${name} trennen?`,
      message,
      confirmLabel: 'Trennen',
      onConfirm: () => {
        if (kind === 'calendar') sources.disconnectCalendar();
        else sources.disconnectWebuntis();
      },
    });
  };

  let serverLabel = pickText('Server wird geprüft…', 'Lokaler Server wird geprüft…');
  if (status.serverUp === true) serverLabel = 'Lokaler Server bereit';
  if (status.serverUp === false) {
    serverLabel = pickText('Online ohne lokalen Server', 'Lokaler Server nicht erreichbar');
  }

  return (
    <div className="view sources-view">
      <section className="sources-hero glass" aria-labelledby="sources-hero-title">
        <div className="sources-hero__copy">
          <span className="pill pill--accent">
            <PlugZap size={13} aria-hidden="true" />
            Quellen
          </span>
          <h2 id="sources-hero-title">Deine Quellen.</h2>
          <p>
            {pickText(
              'Kalender- und WebUntis-Abgleich brauchen den lokalen Tagesklar-Server am PC. Online sind diese Quellen nicht verfügbar; deine übrigen Daten bleiben in diesem Browser gespeichert.',
              'Verbinde deinen Kalender und WebUntis. Die Abfragen laufen über den kleinen Server auf diesem PC. Deine Zugangsdaten bleiben hier – ohne Cloud und ohne Weitergabe an Dritte.',
            )}
          </p>
        </div>
        <div className="sources-hero__badge">
          <span className="icon-tile tone-teal" aria-hidden="true">
            <Server size={20} />
          </span>
          <div>
            <strong>{serverLabel}</strong>
            <span>
              {connectedCount === 0
                ? 'Noch keine Quelle verbunden'
                : `${connectedCount} von 2 Quellen verbunden`}
            </span>
          </div>
        </div>
      </section>

      {serverDown ? (
        <div className="source-alert glass" role="alert">
          <span className="icon-tile icon-tile--sm tone-amber" aria-hidden="true">
            <TriangleAlert size={17} />
          </span>
          <div>
            <strong>
              {pickText(
                'Online ohne lokalen Server nicht verfügbar.',
                'Der lokale Server ist nicht erreichbar.',
              )}
            </strong>
            <p>
              {pickText(
                'Kalender- und WebUntis-Abgleich brauchen den lokalen Tagesklar-Server am PC. Öffne Tagesklar dafür über start.cmd. Deine bisherigen Einträge bleiben sichtbar.',
                'Bitte starte Tagesklar über start.cmd. Dann sind Kalender- und WebUntis-Abgleich verfügbar. Deine bisherigen Einträge bleiben sichtbar, und die Beispielinhalte helfen beim Ausprobieren.',
              )}
            </p>
          </div>
        </div>
      ) : null}

      {!serverDown && connectedCount === 0 && status.serverUp !== null ? (
        <div className="source-hint glass">
          <span className="icon-tile icon-tile--sm tone-violet" aria-hidden="true">
            <ShieldCheck size={17} />
          </span>
          <div>
            <strong>Noch keine Quelle verbunden.</strong>
            <p>
              {sampleActive
                ? 'Die Beispieltermine und Beispielaufgaben sind aktiv – so kannst du alles in Ruhe ausprobieren.'
                : 'Eigene Termine und Aufgaben kannst du auch ohne Quelle eintragen.'}{' '}
              Für echte Termine fehlt nur eins: eine ICS-Adresse deines Kalenders oder deine
              WebUntis-Zugänge. Beides trägst du unten ein.
            </p>
          </div>
        </div>
      ) : null}

      <section aria-labelledby="sources-title">
        <div className="section-head">
          <div>
            <p className="section-kicker">Verbindungen</p>
            <h2 id="sources-title">Kalender &amp; WebUntis</h2>
          </div>
          <span className="pill pill--muted">Zugangsdaten nur auf diesem PC</span>
        </div>

        <div className="sources-grid">
          <CalendarCard
            source={calendar}
            status={status}
            busy={busy.calendar}
            feedback={feedback.calendar}
            onTest={sources.testCalendar}
            onSync={() => sources.syncCalendar()}
            onDisconnect={() => confirmDisconnect('calendar')}
          />
          <WebuntisCard
            source={webuntis}
            status={status}
            busy={busy.webuntis}
            feedback={feedback.webuntis}
            absences={state?.absences || []}
            onTest={sources.testWebuntis}
            onSync={() => sources.syncWebuntis()}
            onDisconnect={() => confirmDisconnect('webuntis')}
          />
        </div>
      </section>

      <section className="source-extra glass" aria-labelledby="extra-sources-title">
        <span className="icon-tile icon-tile--sm tone-indigo" aria-hidden="true">
          <CloudCog size={17} />
        </span>
        <div>
          <h3 id="extra-sources-title">Weitere Konten</h3>
          <p>
            IServ und weitere Schulplattformen folgen später. Der lokale Server ist schon dafür
            vorbereitet.
          </p>
        </div>
      </section>

      <InstallCard canInstall={canInstall} onInstall={onInstall} installed={installed} />
    </div>
  );
}
