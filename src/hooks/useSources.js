import { useCallback, useEffect, useRef, useState } from 'react';
import { mergeCalendarEvents, mergeWebuntisData, removeImportedSource } from '../lib/imported.js';
import { SourceApiError, sourcesApi } from '../lib/sourcesApi.js';

const INITIAL_STATUS = { serverUp: null, calendar: null, webuntis: null };
const INITIAL_BUSY = { calendar: false, webuntis: false };
const INITIAL_FEEDBACK = { calendar: null, webuntis: null };

export function countLabel(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

/** Short German summary of a WebUntis sync, including unavailable categories. */
export function formatWebuntisSummary(data = {}) {
  const counts = data.counts || {
    lessons: (data.lessons || []).length,
    exams: (data.exams || []).length,
    homework: (data.homework || []).length,
    absences: (data.absences || []).length,
    unavailable: data.unavailable || {},
  };
  const parts = [
    countLabel(counts.lessons || 0, 'Stunde', 'Stunden'),
    countLabel(counts.exams || 0, 'Arbeit', 'Arbeiten'),
    countLabel(counts.homework || 0, 'Hausaufgabe', 'Hausaufgaben'),
    countLabel(counts.absences || 0, 'Fehlzeit', 'Fehlzeiten'),
  ];
  const unavailable = counts.unavailable || data.unavailable || {};
  const missing = [];
  if (unavailable.exams) missing.push('Arbeiten');
  if (unavailable.homework) missing.push('Hausaufgaben');
  if (unavailable.absences) missing.push('Fehlzeiten');
  const base = `Abgleich fertig: ${parts.join(', ')}.`;
  return missing.length ? `${base} Nicht verfügbar: ${missing.join(', ')}.` : base;
}

/**
 * Connection status, manual actions and the automatic sync at app start.
 * All network work goes through the local server; imported entries are merged
 * into the local store via `mutate`.
 */
export function useSources(mutate) {
  const [status, setStatus] = useState(INITIAL_STATUS);
  const [busy, setBusy] = useState(INITIAL_BUSY);
  const [feedback, setFeedback] = useState(INITIAL_FEEDBACK);
  const mutateRef = useRef(mutate);
  mutateRef.current = mutate;
  const autoRef = useRef(false);

  const setBusyFor = useCallback((key, value) => {
    setBusy((previous) => ({ ...previous, [key]: value }));
  }, []);
  const setFeedbackFor = useCallback((key, value) => {
    setFeedback((previous) => ({ ...previous, [key]: value }));
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const data = await sourcesApi.getSources();
      setStatus({
        serverUp: true,
        calendar: data.calendar || null,
        webuntis: data.webuntis || null,
      });
    } catch (error) {
      if (error instanceof SourceApiError && error.code === 'offline') {
        setStatus((previous) => ({ ...previous, serverUp: false }));
      }
    }
  }, []);

  const applyError = useCallback(
    (key, error, fallback) => {
      const apiError = error instanceof SourceApiError ? error : null;
      const code = apiError?.code || 'error';
      const message = apiError?.message || fallback;
      const data = apiError?.data;
      if (data && (data.calendar !== undefined || data.webuntis !== undefined)) {
        setStatus((previous) => ({
          ...previous,
          serverUp: code === 'offline' ? false : previous.serverUp,
          ...(data.calendar !== undefined ? { calendar: data.calendar } : {}),
          ...(data.webuntis !== undefined ? { webuntis: data.webuntis } : {}),
        }));
      } else if (code === 'offline') {
        setStatus((previous) => ({ ...previous, serverUp: false }));
      } else {
        void refreshStatus();
      }
      setFeedbackFor(key, { type: 'error', text: message });
    },
    [refreshStatus, setFeedbackFor],
  );

  const syncCalendar = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setBusyFor('calendar', true);
        setFeedbackFor('calendar', null);
      }
      try {
        const data = await sourcesApi.syncCalendar();
        const calendarName = data.calendar?.name || 'Kalender';
        mutateRef.current((previous) =>
          mergeCalendarEvents(previous, { events: data.events || [], calendarName }),
        );
        if (data.calendar) {
          setStatus((previous) => ({ ...previous, serverUp: true, calendar: data.calendar }));
        }
        const count = (data.events || []).length;
        setFeedbackFor('calendar', {
          type: 'ok',
          text: `Abgleich fertig: ${countLabel(count, 'Termin', 'Termine')} übernommen.`,
        });
        return true;
      } catch (error) {
        applyError('calendar', error, 'Der Kalender konnte nicht aktualisiert werden.');
        return false;
      } finally {
        if (!silent) setBusyFor('calendar', false);
      }
    },
    [applyError, setBusyFor, setFeedbackFor],
  );

  const syncWebuntis = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setBusyFor('webuntis', true);
        setFeedbackFor('webuntis', null);
      }
      try {
        const data = await sourcesApi.syncWebuntis();
        mutateRef.current((previous) => mergeWebuntisData(previous, data));
        if (data.webuntis) {
          setStatus((previous) => ({ ...previous, serverUp: true, webuntis: data.webuntis }));
        }
        setFeedbackFor('webuntis', { type: 'ok', text: formatWebuntisSummary(data) });
        return true;
      } catch (error) {
        applyError('webuntis', error, 'Der Abgleich mit WebUntis ist fehlgeschlagen.');
        return false;
      } finally {
        if (!silent) setBusyFor('webuntis', false);
      }
    },
    [applyError, setBusyFor, setFeedbackFor],
  );

  const testCalendar = useCallback(
    async ({ url, name }) => {
      setBusyFor('calendar', true);
      setFeedbackFor('calendar', null);
      try {
        const data = await sourcesApi.testCalendar({ url, name });
        const calendarName = data.calendar?.name || name || 'Kalender';
        mutateRef.current((previous) =>
          mergeCalendarEvents(previous, { events: data.events || [], calendarName }),
        );
        setStatus((previous) => ({
          ...previous,
          serverUp: true,
          calendar: data.calendar || previous.calendar,
        }));
        const count = (data.events || []).length;
        setFeedbackFor('calendar', {
          type: 'ok',
          text: `Verbunden. ${countLabel(count, 'Termin', 'Termine')} eingelesen.`,
        });
        return true;
      } catch (error) {
        applyError('calendar', error, 'Der Kalender konnte nicht geprüft werden.');
        return false;
      } finally {
        setBusyFor('calendar', false);
      }
    },
    [applyError, setBusyFor, setFeedbackFor],
  );

  const disconnectCalendar = useCallback(async () => {
    setBusyFor('calendar', true);
    setFeedbackFor('calendar', null);
    try {
      await sourcesApi.disconnectCalendar();
      mutateRef.current((previous) => removeImportedSource(previous, 'calendar'));
      setStatus((previous) => ({ ...previous, calendar: null }));
      setFeedbackFor('calendar', {
        type: 'ok',
        text: 'Kalender getrennt. Zugangsdaten wurden von diesem PC gelöscht.',
      });
      return true;
    } catch (error) {
      applyError('calendar', error, 'Der Kalender konnte nicht getrennt werden.');
      return false;
    } finally {
      setBusyFor('calendar', false);
    }
  }, [applyError, setBusyFor, setFeedbackFor]);

  const testWebuntis = useCallback(
    async (form) => {
      setBusyFor('webuntis', true);
      setFeedbackFor('webuntis', null);
      try {
        await sourcesApi.testWebuntis(form);
        // Login works: import the next two weeks right away.
        const data = await sourcesApi.syncWebuntis();
        mutateRef.current((previous) => mergeWebuntisData(previous, data));
        if (data.webuntis) {
          setStatus((previous) => ({ ...previous, serverUp: true, webuntis: data.webuntis }));
        }
        setFeedbackFor('webuntis', {
          type: 'ok',
          text: `Verbunden. ${formatWebuntisSummary(data)}`,
        });
        return true;
      } catch (error) {
        applyError('webuntis', error, 'Die Verbindung zu WebUntis ist fehlgeschlagen.');
        return false;
      } finally {
        setBusyFor('webuntis', false);
      }
    },
    [applyError, setBusyFor, setFeedbackFor],
  );

  const disconnectWebuntis = useCallback(async () => {
    setBusyFor('webuntis', true);
    setFeedbackFor('webuntis', null);
    try {
      await sourcesApi.disconnectWebuntis();
      mutateRef.current((previous) => removeImportedSource(previous, 'webuntis'));
      setStatus((previous) => ({ ...previous, webuntis: null }));
      setFeedbackFor('webuntis', {
        type: 'ok',
        text: 'WebUntis getrennt. Zugangsdaten wurden von diesem PC gelöscht.',
      });
      return true;
    } catch (error) {
      applyError('webuntis', error, 'WebUntis konnte nicht getrennt werden.');
      return false;
    } finally {
      setBusyFor('webuntis', false);
    }
  }, [applyError, setBusyFor, setFeedbackFor]);

  // Automatic sync once at app start when a source is already connected.
  const actionsRef = useRef({ syncCalendar, syncWebuntis });
  actionsRef.current = { syncCalendar, syncWebuntis };
  useEffect(() => {
    if (autoRef.current) return;
    autoRef.current = true;
    (async () => {
      let data;
      try {
        data = await sourcesApi.getSources();
      } catch (error) {
        setStatus((previous) => ({
          ...previous,
          serverUp: !(error instanceof SourceApiError && error.code === 'offline'),
        }));
        return;
      }
      setStatus({ serverUp: true, calendar: data.calendar || null, webuntis: data.webuntis || null });
      if (data.calendar) await actionsRef.current.syncCalendar({ silent: true });
      if (data.webuntis) await actionsRef.current.syncWebuntis({ silent: true });
    })();
  }, []);

  return {
    status,
    busy,
    feedback,
    refreshStatus,
    testCalendar,
    syncCalendar,
    disconnectCalendar,
    testWebuntis,
    syncWebuntis,
    disconnectWebuntis,
  };
}
