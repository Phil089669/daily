import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Coins,
  FolderPlus,
  Info,
  KeyRound,
  ListPlus,
  LockKeyhole,
  PlugZap,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
  WandSparkles,
} from 'lucide-react';
import CardHead from './CardHead.jsx';
import { AiCost } from './AiPlanUi.jsx';
import { aiApi } from '../lib/aiApi.js';
import '../ai.css';
import { pickText, STATIC_HOSTED } from '../lib/runtime.js';
import { IS_PUBLIC_APP } from '../lib/appVariant.js';
import { SourceApiError } from '../lib/sourcesApi.js';
import { PRIORITY_LABELS, PRIORITY_OPTIONS } from '../lib/format.js';

const usdFormatter = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'USD' });
const numberFormatter = new Intl.NumberFormat('de-DE');

function formatUsd(value) {
  const number = Number(value) || 0;
  if (number === 0) return '0,00 $';
  if (number < 0.01) return `${number.toFixed(4).replace('.', ',')} $`;
  return usdFormatter.format(number);
}

// Remaining budget: keep small differences visible instead of rounding 7,9998 to 8,00.
function formatRemaining(value) {
  const number = Math.max(0, Number(value) || 0);
  if (number === 0) return '0,00 $';
  if (number < 0.01) return `${number.toFixed(4).replace('.', ',')} $`;
  return `${new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(number)} $`;
}

function formatPrice(value) {
  return usdFormatter.format(Number(value) || 0);
}

function formatTokens(value) {
  return numberFormatter.format(Math.max(0, Math.round(Number(value) || 0)));
}

function monthLabel(key) {
  if (!key || !/^\d{4}-\d{2}$/.test(key)) return '';
  const [year, month] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
}

function formatStamp(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const time = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(date);
  if (date.toDateString() === now.toDateString()) return `Heute, ${time} Uhr`;
  const day = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' }).format(date);
  return `${day}, ${time} Uhr`;
}

const KIND_LABELS = {
  tasks: 'Aufgaben',
  project: 'Projekt',
  test: 'Verbindungstest',
  extract: 'Text auslesen',
  notes: 'Lernzettel',
  cards: 'Karteikarten',
  quiz: 'Quiz',
  grade: 'Antwort bewerten',
  mock: 'Probeklausur',
  'mock-grade': 'Probeklausur bewerten',
};

function estimateSentence(estimate) {
  if (!estimate) return '';
  const tokens = estimate.tokensEstimated
    ? 'Tokens grob geschätzt'
    : `${formatTokens(estimate.inputTokens + estimate.outputTokens)} Tokens laut Anbieter`;
  return `Geschätzte Kosten: ${formatUsd(estimate.costUsd)} (${tokens}).`;
}

function Feedback({ feedback }) {
  if (!feedback) return null;
  const Icon = feedback.type === 'ok' ? CheckCircle2 : TriangleAlert;
  return (
    <p
      className={`source-feedback source-feedback--${feedback.type}`}
      role={feedback.type === 'error' ? 'alert' : 'status'}
    >
      <Icon size={14} aria-hidden="true" />
      <span>{feedback.text}</span>
    </p>
  );
}

export default function AiPanel({
  state,
  onImportTasks,
  onImportProject,
  onNavigate,
  showLearning = true,
  quota = null,
  onRunAiAction,
}) {
  const [ai, setAi] = useState(null);
  const [loadState, setLoadState] = useState('loading');
  const [form, setForm] = useState({ provider: 'gemini', model: '', baseUrl: '', key: '' });
  const [limitInput, setLimitInput] = useState('8');
  const [models, setModels] = useState([]);
  const [busy, setBusy] = useState({
    config: false,
    test: false,
    models: false,
    limit: false,
    removeKey: false,
    generate: false,
  });
  const [feedback, setFeedback] = useState({ config: null, limit: null, tool: null });
  const [tool, setTool] = useState('tasks');
  const [text, setText] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const [applied, setApplied] = useState(null);
  const rowKeyRef = useRef(1);

  const newRowKey = () => `row-${rowKeyRef.current++}`;

  const setBusyFor = (key, value) => setBusy((previous) => ({ ...previous, [key]: value }));
  const setFeedbackFor = (key, value) => setFeedback((previous) => ({ ...previous, [key]: value }));

  const applyServerState = (next, { resetForm = false, resetLimit = false } = {}) => {
    if (!next || !next.settings) return;
    setAi(next);
    if (resetForm) {
      const meta = next.providers.find((item) => item.id === next.settings.provider);
      setForm({
        provider: next.settings.provider,
        model: next.settings.model || meta?.defaultModel || '',
        baseUrl:
          next.settings.baseUrl ||
          (next.settings.provider === 'openai' ? meta?.defaultBaseUrl || '' : ''),
        key: '',
      });
      setModels([]);
    }
    if (resetLimit) setLimitInput(String(next.settings.limitUsd));
  };

  const loadAi = async () => {
    setLoadState('loading');
    try {
      const data = await aiApi.getState();
      applyServerState(data, { resetForm: true, resetLimit: true });
      setLoadState('ready');
    } catch {
      setLoadState('offline');
    }
  };

  useEffect(() => {
    loadAi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApiError = (key, error, fallback) => {
    const apiError = error instanceof SourceApiError ? error : null;
    if (apiError?.data?.state) applyServerState(apiError.data.state);
    if (apiError?.code === 'offline') setLoadState('offline');
    setFeedbackFor(key, {
      type: 'error',
      text: apiError?.message || fallback,
    });
  };

  // Existing projects, subjects and timetable names help the AI use exact names.
  const suggestions = useMemo(() => {
    const projects = [];
    const subjects = new Set();
    if (state) {
      for (const project of state.projects || []) {
        if (project?.title) projects.push(project.title);
      }
      for (const day of Object.values(state.timetable || {})) {
        for (const lesson of day || []) {
          if (lesson?.subject) subjects.add(lesson.subject);
        }
      }
      for (const task of state.tasks || []) {
        if (task?.subject) subjects.add(task.subject);
      }
    }
    return {
      projects,
      subjects: [...subjects].sort((a, b) => a.localeCompare(b, 'de')),
    };
  }, [state]);

  const allSubjectOptions = useMemo(() => {
    const names = new Set(suggestions.subjects);
    for (const title of suggestions.projects) names.add(title);
    return [...names].sort((a, b) => a.localeCompare(b, 'de'));
  }, [suggestions]);

  const settings = ai?.settings || null;
  const usage = ai?.usage || null;
  const providers = ai?.providers || [];
  const providerMeta = providers.find((item) => item.id === form.provider) || null;
  const savedProviderName =
    providers.find((item) => item.id === settings?.provider)?.name || 'den gewählten Anbieter';
  const formProviderName =
    providers.find((item) => item.id === form.provider)?.name || 'den gewählten Anbieter';
  const savedProviderKnown = Boolean(providers.find((item) => item.id === settings?.provider));
  const keyStored = Boolean(settings?.hasKeys?.[form.provider]);
  const hasKey = Boolean(settings?.hasKey);
  const limitReached = Boolean(ai?.limitReached);
  const limitUsd = Number(settings?.limitUsd ?? ai?.defaultLimitUsd ?? 8);
  const spent = Number(usage?.costUsd || 0);
  const remaining = Math.max(0, limitUsd - spent);
  const percentUsed = limitUsd > 0 ? Math.min(100, Math.round((spent / limitUsd) * 100)) : 100;
  const activeMonth = monthLabel(usage?.month);
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const canAsk = hasKey && !limitReached && !quotaBlocked && !busy.generate;

  const selectProvider = (id) => {
    if (id === form.provider) return;
    const meta = providers.find((item) => item.id === id);
    let model;
    if (settings?.provider === id) model = settings.model;
    else model = ai?.modelsByProvider?.[id] || meta?.defaultModel || '';
    const baseUrl =
      id === 'openai'
        ? settings?.provider === 'openai'
          ? settings.baseUrl
          : meta?.defaultBaseUrl || ''
        : '';
    setForm({ provider: id, model, baseUrl, key: '' });
    setModels([]);
    setFeedbackFor('config', null);
    setBusyFor('config', false);
  };

  const saveConfig = async (event) => {
    event.preventDefault();
    setBusyFor('config', true);
    setFeedbackFor('config', null);
    try {
      const data = await aiApi.saveSettings({
        provider: form.provider,
        model: form.model.trim(),
        baseUrl: form.baseUrl.trim(),
        key: form.key,
      });
      applyServerState(data.state, { resetForm: true });
      setLimitInput(String(data.state.settings.limitUsd));
      setLoadState('ready');
      setFeedbackFor('config', {
        type: 'ok',
        text: data.state.settings.hasKey
          ? pickText(
              'Gespeichert. Der Schlüssel bleibt nur in diesem Browser auf diesem Gerät und wird direkt an den Anbieter geschickt.',
              'Gespeichert. Der Schlüssel liegt nur auf diesem PC und geht nicht an den Browser.',
            )
          : 'Gespeichert. Es ist noch kein Schlüssel gespeichert – trage ihn ein und teste die Verbindung.',
      });
    } catch (error) {
      handleApiError('config', error, 'Die Einstellungen konnten nicht gespeichert werden.');
    } finally {
      setBusyFor('config', false);
    }
  };

  const runTest = async () => {
    setBusyFor('test', true);
    setFeedbackFor('config', null);
    try {
      const data = await aiApi.testConnection({
        provider: form.provider,
        model: form.model.trim(),
        baseUrl: form.baseUrl.trim(),
        key: form.key,
      });
      applyServerState(data.state, { resetForm: true });
      setLimitInput(String(data.state.settings.limitUsd));
      setLoadState('ready');
      const tokenNote = data.estimate.tokensEstimated
        ? 'Tokens grob geschätzt'
        : `${formatTokens(data.estimate.inputTokens + data.estimate.outputTokens)} Tokens laut Anbieter`;
      setFeedbackFor('config', {
        type: 'ok',
        text: `Verbindung steht. Antwort der KI: „${data.reply}“ (Schätzwert: ${formatUsd(
          data.estimate.costUsd,
        )}; ${tokenNote}). Anbieter, Modell und Schlüssel wurden dabei ${
          STATIC_HOSTED ? 'in diesem Browser auf diesem Gerät' : 'auf diesem PC'
        } gespeichert.`,
      });
    } catch (error) {
      handleApiError('config', error, 'Die Verbindung konnte nicht geprüft werden.');
    } finally {
      setBusyFor('test', false);
    }
  };

  const runLoadModels = async () => {
    setBusyFor('models', true);
    setFeedbackFor('config', null);
    try {
      const data = await aiApi.listModels({
        provider: form.provider,
        model: form.model.trim(),
        baseUrl: form.baseUrl.trim(),
        key: form.key,
      });
      const list = Array.isArray(data.models) ? data.models : [];
      setModels(list);
      if (list.length) {
        setFeedbackFor('config', {
          type: 'ok',
          text: `${list.length} ${list.length === 1 ? 'Modell' : 'Modelle'} geladen. Tippe in das Feld „Modellname“, um eines auszuwählen.`,
        });
      } else {
        setFeedbackFor('config', {
          type: 'error',
          text: 'Der Anbieter hat keine Modelle gemeldet. Du kannst den Modellnamen von Hand eintragen.',
        });
      }
    } catch (error) {
      handleApiError('config', error, 'Die Modellliste konnte nicht geladen werden.');
    } finally {
      setBusyFor('models', false);
    }
  };

  const removeKey = async () => {
    setBusyFor('removeKey', true);
    setFeedbackFor('config', null);
    try {
      const data = await aiApi.removeKey({ provider: form.provider });
      applyServerState(data.state, { resetForm: true });
      setLimitInput(String(data.state.settings.limitUsd));
      setPreview(null);
      setApplied(null);
      setFeedbackFor('config', {
        type: 'ok',
        text: pickText(
          'Schlüssel gelöscht. Er wurde aus diesem Browser auf diesem Gerät entfernt. Ohne Schlüssel werden keine KI-Anfragen geschickt.',
          'Schlüssel gelöscht. Er wurde von diesem PC entfernt. Ohne Schlüssel werden keine KI-Anfragen geschickt.',
        ),
      });
    } catch (error) {
      handleApiError('config', error, 'Der Schlüssel konnte nicht gelöscht werden.');
    } finally {
      setBusyFor('removeKey', false);
    }
  };

  const saveLimit = async (event) => {
    event.preventDefault();
    setFeedbackFor('limit', null);
    const value = Number(String(limitInput).replace(',', '.'));
    if (!Number.isFinite(value) || value < 0 || value > 100000 || (value > 0 && value < 0.01)) {
      setFeedbackFor('limit', {
        type: 'error',
        text: 'Bitte gib ein gültiges Monatslimit ein, z. B. 8 oder 5,50 (0 zum Sperren oder 0,01 bis 100000 US-Dollar).',
      });
      return;
    }
    setBusyFor('limit', true);
    try {
      const data = await aiApi.saveSettings({ limitUsd: value });
      applyServerState(data.state, { resetLimit: true });
      setFeedbackFor('limit', {
        type: 'ok',
        text: `Monatslimit gespeichert: ${formatUsd(data.state.settings.limitUsd)}.`,
      });
    } catch (error) {
      handleApiError('limit', error, 'Das Monatslimit konnte nicht gespeichert werden.');
    } finally {
      setBusyFor('limit', false);
    }
  };

  const toRow = (task) => ({
    key: newRowKey(),
    title: task.title || '',
    dueDate: task.dueDate || '',
    priority: ['high', 'medium', 'normal'].includes(task.priority) ? task.priority : 'normal',
    subject: task.subject || '',
  });

  const switchTool = (next) => {
    if (next === tool) return;
    setTool(next);
    setPreview(null);
    setPreviewError('');
    setApplied(null);
    setFeedbackFor('tool', null);
  };

  const submitText = async (event) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setFeedbackFor('tool', { type: 'error', text: 'Bitte füge zuerst eine Liste oder einen Text ein.' });
      return;
    }
    setBusyFor('generate', true);
    setFeedbackFor('tool', null);
    setPreview(null);
    setPreviewError('');
    setApplied(null);
    try {
      const generate = () =>
        aiApi.generate({
          kind: tool,
          text: trimmed,
          ...(IS_PUBLIC_APP ? {} : { projects: suggestions.projects, subjects: suggestions.subjects }),
        });
      const data = await (onRunAiAction ? onRunAiAction('assistant', generate) : generate());
      setAi(data.state);
      if (data.kind === 'project') {
        setPreview({
          kind: 'project',
          project: { title: data.result.project.title || '', note: data.result.project.note || '' },
          steps: (data.result.project.steps || []).map(toRow),
          estimate: data.estimate,
        });
      } else {
        setPreview({
          kind: 'tasks',
          tasks: (data.result.tasks || []).map(toRow),
          estimate: data.estimate,
        });
      }
    } catch (error) {
      const apiError = error instanceof SourceApiError ? error : null;
      if (apiError?.data?.state) applyServerState(apiError.data.state);
      if (apiError?.code === 'offline') setLoadState('offline');
      setFeedbackFor('tool', {
        type: 'error',
        text: apiError?.message || 'Die KI-Anfrage ist fehlgeschlagen. Bitte versuche es noch einmal.',
      });
    } finally {
      setBusyFor('generate', false);
    }
  };

  const listName = preview?.kind === 'project' ? 'steps' : 'tasks';
  const rows = preview ? preview[listName] || [] : [];

  const updateRow = (key, field, value) => {
    setPreview((previous) => {
      if (!previous) return previous;
      const name = previous.kind === 'project' ? 'steps' : 'tasks';
      return {
        ...previous,
        [name]: (previous[name] || []).map((row) =>
          row.key === key ? { ...row, [field]: value } : row,
        ),
      };
    });
    setPreviewError('');
  };

  const removeRow = (key) => {
    setPreview((previous) => {
      if (!previous) return previous;
      const name = previous.kind === 'project' ? 'steps' : 'tasks';
      return { ...previous, [name]: (previous[name] || []).filter((row) => row.key !== key) };
    });
    setPreviewError('');
  };

  const addRow = () => {
    setPreview((previous) => {
      if (!previous) return previous;
      const name = previous.kind === 'project' ? 'steps' : 'tasks';
      return {
        ...previous,
        [name]: [
          ...(previous[name] || []),
          { key: newRowKey(), title: '', dueDate: '', priority: 'normal', subject: '' },
        ],
      };
    });
    setPreviewError('');
  };

  const updateProject = (field, value) => {
    setPreview((previous) =>
      previous && previous.kind === 'project'
        ? { ...previous, project: { ...previous.project, [field]: value } }
        : previous,
    );
    setPreviewError('');
  };

  const applyPreview = () => {
    if (!preview) return;
    if (preview.kind === 'project') {
      const title = preview.project.title.trim();
      if (!title) {
        setPreviewError('Bitte gib einen Projekttitel ein.');
        return;
      }
      const steps = preview.steps || [];
      if (steps.some((step) => !step.title.trim())) {
        setPreviewError('Bitte gib jedem Schritt einen Titel oder entferne leere Zeilen.');
        return;
      }
      const count = onImportProject({
        title,
        note: preview.project.note.trim(),
        steps: steps.map((step) => ({
          title: step.title.trim(),
          dueDate: step.dueDate || '',
          priority: step.priority,
        })),
      });
      setApplied({ kind: 'project', count, projectTitle: title });
      setPreview(null);
      setText('');
      setPreviewError('');
      return;
    }
    const tasks = preview.tasks || [];
    if (!tasks.length) {
      setPreviewError('Der Vorschlag enthält keine Aufgaben.');
      return;
    }
    if (tasks.some((task) => !task.title.trim())) {
      setPreviewError('Bitte gib jeder Aufgabe einen Titel oder entferne leere Zeilen.');
      return;
    }
    const count = onImportTasks(
      tasks.map((task) => ({
        title: task.title.trim(),
        dueDate: task.dueDate || '',
        priority: task.priority,
        subject: task.subject.trim(),
      })),
    );
    setApplied({ kind: 'tasks', count });
    setPreview(null);
    setText('');
    setPreviewError('');
  };

  let statusPill = <span className="pill pill--muted">Wird geladen</span>;
  if (loadState === 'offline') {
    statusPill = (
      <span className="pill pill--muted">
        {pickText('Einstellungen nicht geladen', 'PC nicht erreichbar')}
      </span>
    );
  } else if (ai && loadState === 'ready') {
    if (limitReached) statusPill = <span className="pill">Limit erreicht</span>;
    else if (hasKey) statusPill = <span className="pill pill--accent">Schlüssel gespeichert</span>;
    else statusPill = <span className="pill pill--muted">Kein Schlüssel</span>;
  }

  const prices = (ai?.pricing || []).filter((row) => row.provider === form.provider);
  const otherPrices = (ai?.pricing || []).filter((row) => row.provider !== form.provider);

  return (
    <section className="card glass settings-section ai-section" aria-labelledby="ai-title">
      <CardHead
        icon={Bot}
        tone="violet"
        titleId="ai-title"
        title="KI"
        subtitle={
          showLearning
            ? 'Aufgaben, Projekte und Lernen – mit deinem eigenen KI-Schlüssel.'
            : 'Aufgaben und Projekte – mit deinem eigenen KI-Schlüssel.'
        }
        action={statusPill}
      />

      {loadState === 'loading' ? (
        <p className="settings-note">KI-Einstellungen werden geladen…</p>
      ) : null}

      {loadState === 'offline' ? (
        <div className="source-alert" role="alert">
          <span className="icon-tile icon-tile--sm tone-amber" aria-hidden="true">
            <TriangleAlert size={17} />
          </span>
          <div>
            <strong>
              {pickText(
                'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden.',
                'Tagesklar am PC ist gerade nicht erreichbar.',
              )}
            </strong>
            <p>
              {pickText(
                'Prüfe, ob dein Browser Speicher erlaubt, und lade die Seite neu. Alles andere in Tagesklar funktioniert weiter.',
                'Starte Tagesklar am PC neu. Dann stehen die KI-Einstellungen und die KI-Funktionen zur Verfügung. Alles andere in Tagesklar funktioniert weiter.',
              )}
            </p>
            <button type="button" className="btn btn--soft btn--sm" onClick={loadAi}>
              <RefreshCw size={15} aria-hidden="true" />
              Erneut versuchen
            </button>
          </div>
        </div>
      ) : null}

      {ai && loadState === 'ready' ? (
        <>
          <p className="ai-lead">
            {showLearning
              ? pickText(
                  'Mit einem eigenen Schlüssel macht die KI aus einer Liste oder einem Text Aufgaben und Projektvorschläge. Im Bereich Lernen liest sie Materialien und Fotos aus und erstellt daraus Lernzettel, Karteikarten, Quizze und Probeklausuren. Du prüfst und bearbeitest jeden Vorschlag, bevor du ihn übernimmst. Der Schlüssel bleibt in diesem Browser auf diesem Gerät.',
                  'Mit einem eigenen Schlüssel macht die KI aus einer Liste oder einem Text Aufgaben und Projektvorschläge. Im Bereich Lernen liest sie Materialien aus und erstellt daraus Lernzettel und Karteikarten. Du prüfst und bearbeitest jeden Vorschlag, bevor du ihn übernimmst. Der Schlüssel bleibt auf diesem PC.',
                )
              : pickText(
                  'Mit einem eigenen Schlüssel macht die KI aus einer Liste oder einem Text Aufgaben und Projektvorschläge. Du prüfst und bearbeitest jeden Vorschlag, bevor du ihn übernimmst. Der Schlüssel bleibt in diesem Browser auf diesem Gerät.',
                  'Mit einem eigenen Schlüssel macht die KI aus einer Liste oder einem Text Aufgaben und Projektvorschläge. Du prüfst und bearbeitest jeden Vorschlag, bevor du ihn übernimmst. Der Schlüssel bleibt auf diesem PC.',
                )}
          </p>

          {STATIC_HOSTED && !IS_PUBLIC_APP ? (
            <div className="ai-key-safety" role="note">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                <strong>Dein Schlüssel bleibt nur in diesem Browser auf diesem Gerät</strong> –
                nicht im Internet. Die App schickt ihn direkt an den Anbieter. Wer Zugriff auf
                dieses Gerät und diesen Browser hat, kann ihn nutzen. Das Monatslimit wird hier auf
                diesem Gerät gezählt.
              </span>
            </div>
          ) : null}
          {IS_PUBLIC_APP ? (
            <div className="ai-key-safety" role="note">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                <strong>Dein Schlüssel bleibt nur in diesem Browser auf diesem Gerät.</strong> Die
                App schickt ihn nur bei einer KI-Anfrage direkt an deinen KI-Anbieter. Wer Zugriff
                auf dieses Gerät und diesen Browser hat, kann ihn sehen und nutzen. Dayclear zeigt
                den Schlüssel nie wieder an und schreibt ihn nicht in Sicherungen. Das Monatslimit
                zählt Dayclear hier auf diesem Gerät.
              </span>
            </div>
          ) : null}
          {IS_PUBLIC_APP ? (
            <div className="ai-key-safety ai-key-safety--restrict" role="note">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                <strong>Schlüssel auf Dayclear einschränken:</strong> Öffne in der Google Cloud
                Console unter „APIs &amp; Dienste“ → „Anmeldedaten“ deinen Schlüssel. Wähle bei
                „Anwendungseinschränkungen“ die Option „Websites“ (HTTP-Referrer) und trage nur{' '}
                <code>https://phil089669.github.io/daily/app/*</code> ein. Stelle bei
                „API-Einschränkungen“ auf „Generative Language API“. Dann kann deinen Schlüssel
                niemand auf einer fremden Internetseite nutzen.
              </span>
            </div>
          ) : null}

          <div className="ai-block">
            <h3 className="ai-subtitle">
              <KeyRound size={16} aria-hidden="true" />
              Anbieter &amp; Schlüssel
            </h3>

            <form className="source-form" onSubmit={saveConfig} noValidate autoComplete="off">
              <div className="field">
                <span className="field__label" id="ai-provider-label">
                  Anbieter
                </span>
                <div
                  className="ai-provider-grid"
                  role="group"
                  aria-labelledby="ai-provider-label"
                >
                  {providers.map((item) => {
                    const active = form.provider === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`ai-provider${active ? ' is-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => selectProvider(item.id)}
                      >
                        <strong>{item.name}</strong>
                        <span>
                          {item.id === 'gemini'
                            ? 'Gratis-Schlüssel mit Tageslimit'
                            : item.id === 'deepseek'
                              ? 'DeepSeek V4.1 Flash (deepseek-flash)'
                              : 'Eigene Adresse, Modell und Schlüssel'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {STATIC_HOSTED && form.provider === 'openai' ? (
                <p className="ai-hint">
                  <Info size={14} aria-hidden="true" />
                  <span>
                    Im Online-Betrieb ruft dein Browser die Adresse direkt auf. Der Anbieter muss
                    Aufrufe aus dem Browser erlauben und die Adresse muss mit <code>https://</code>{' '}
                    beginnen. Google Gemini funktioniert ohne diese Hürde. Wenn dein Anbieter
                    Browser-Aufrufe blockiert, wähle Gemini{IS_PUBLIC_APP ? '.' : ' oder nutze die PC-App.'}
                  </span>
                </p>
              ) : null}

              {form.provider === 'gemini' ? (
                <p className="ai-hint">
                  <Info size={14} aria-hidden="true" />
                  <span>
                    Gratis-Schlüssel: Öffne die Internetseite von Google AI Studio (
                    <a href={ai.freeKeyUrl} target="_blank" rel="noopener noreferrer">
                      aistudio.google.com/apikey
                    </a>
                    ), melde dich mit deinem Google-Konto an und erstelle dort einen KI-Schlüssel.
                    Der Schlüssel ist gratis und hat ein Tageslimit.{' '}
                    {STATIC_HOSTED
                      ? 'Er funktioniert direkt im Browser.'
                      : ''}
                    {IS_PUBLIC_APP
                      ? ' Beschränke ihn unbedingt auf die Adresse dieser App (Anleitung oben).'
                      : ''}
                  </span>
                </p>
              ) : null}

              {form.provider === 'openai' ? (
                <div className="field">
                  <label htmlFor="ai-base-url">API-Adresse (Base-URL)</label>
                  <input
                    id="ai-base-url"
                    type="url"
                    inputMode="url"
                    value={form.baseUrl}
                    onChange={(event) =>
                      setForm((previous) => ({ ...previous, baseUrl: event.target.value }))
                    }
                    placeholder="https://api.openai.com/v1"
                    maxLength={300}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <p className="field__hint">
                    {STATIC_HOSTED ? (
                      <>
                        Meist mit <code>/v1</code> am Ende, z. B.{' '}
                        <code>https://api.openai.com/v1</code>. Die Adresse muss mit{' '}
                        <code>https://</code> beginnen und Aufrufe aus dem Browser erlauben (CORS).
                      </>
                    ) : (
                      <>
                        Meist mit <code>/v1</code> am Ende, z. B.{' '}
                        <code>https://api.openai.com/v1</code>. Für lokale Anbieter auch z. B.{' '}
                        <code>http://127.0.0.1:1234/v1</code>.
                      </>
                    )}
                  </p>
                </div>
              ) : null}

              <div className="form-row">
                <div className="field">
                  <label htmlFor="ai-model">Modellname</label>
                  <input
                    id="ai-model"
                    type="text"
                    list="ai-model-list"
                    value={form.model}
                    onChange={(event) =>
                      setForm((previous) => ({ ...previous, model: event.target.value }))
                    }
                    placeholder={providerMeta?.defaultModel || ''}
                    maxLength={100}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <datalist id="ai-model-list">
                    {models.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                  <p className="field__hint">
                    Standard: <code>{providerMeta?.defaultModel}</code>.
                    {models.length
                      ? ` ${models.length} Modelle geladen – tippe in das Feld, um eines zu wählen.`
                      : ' Mit „Modelle laden“ holst du die Liste vom Anbieter, soweit er sie anbietet.'}
                  </p>
                </div>

                <div className="field">
                  <label htmlFor="ai-key">KI-Schlüssel</label>
                  <input
                    id="ai-key"
                    name="dayclear-ai-key"
                    type="password"
                    value={form.key}
                    onChange={(event) =>
                      setForm((previous) => ({ ...previous, key: event.target.value }))
                    }
                    placeholder={
                      keyStored ? 'Gespeichert – leer lassen zum Beibehalten' : 'Schlüssel hier einfügen'
                    }
                    autoComplete="new-password"
                    autoCapitalize="off"
                    spellCheck={false}
                    maxLength={400}
                  />
                  <p className="field__hint">
                    {keyStored
                      ? pickText(
                          'Ein Schlüssel für diesen Anbieter ist in diesem Browser auf diesem Gerät gespeichert.',
                          'Ein Schlüssel für diesen Anbieter ist auf diesem PC gespeichert.',
                        )
                      : pickText(
                          'Bleibt nur in diesem Browser auf diesem Gerät und wird direkt an den Anbieter geschickt – nicht an Tagesklar.',
                          'Wird nur auf diesem PC gespeichert und nie an den Browser zurückgegeben.',
                        )}
                  </p>
                </div>
              </div>

              <div className="source-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={runTest}
                  disabled={busy.test || busy.models || limitReached}
                >
                  {busy.test ? (
                    <RefreshCw size={16} className="spin" aria-hidden="true" />
                  ) : (
                    <PlugZap size={16} aria-hidden="true" />
                  )}
                  {busy.test ? 'Wird geprüft…' : 'Verbindung testen'}
                </button>
                <button type="button" className="btn btn--soft" onClick={runLoadModels} disabled={busy.models || busy.test}>
                  {busy.models ? (
                    <RefreshCw size={16} className="spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw size={16} aria-hidden="true" />
                  )}
                  {busy.models ? 'Lade Modelle…' : 'Modelle laden'}
                </button>
                <button type="submit" className="btn btn--soft" disabled={busy.config || busy.test}>
                  {busy.config ? 'Speichere…' : 'Speichern'}
                </button>
                {keyStored ? (
                  <button
                    type="button"
                    className="btn btn--danger-ghost"
                    onClick={removeKey}
                    disabled={busy.removeKey}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    {busy.removeKey ? 'Lösche…' : 'Schlüssel löschen'}
                  </button>
                ) : null}
                {quota ? (
                  <span className="ai-cost ai-cost--free">
                    Verbindungstest und Modellliste kosten keine Aktion.
                  </span>
                ) : null}
              </div>
              {limitReached ? (
                <p className="source-note">
                  Das Monatslimit ist erreicht. „Verbindung testen“ ist deshalb gesperrt, weil auch
                  der Test Tokens kostet. Erhöhe unten das Limit, wenn du weiter testen möchtest.
                </p>
              ) : null}
            </form>
            <Feedback feedback={feedback.config} />
          </div>

          <div className="ai-block">
            <h3 className="ai-subtitle">
              <Coins size={16} aria-hidden="true" />
              Kostenbremse
              <span className="ai-estimate-tag">Schätzwerte</span>
            </h3>
            <p className="source-note">
              Alle Kosten hier sind <strong>Schätzungen</strong>: Die App nimmt die Tokens aus der
              Antwort des Anbieters (oder schätzt sie grob) und rechnet mit den Listenpreisen in
              der Tabelle unten. Die echte Abrechnung deines Anbieters kann abweichen.
              {STATIC_HOSTED
                ? ' Monatslimit und Verbrauch werden in diesem Browser auf diesem Gerät gezählt; auf einem anderen Gerät gilt ein eigenes Limit.'
                : ''}
            </p>

            {limitReached ? (
              <div className="source-feedback source-feedback--error" role="alert">
                <TriangleAlert size={14} aria-hidden="true" />
                <span>
                  Monatslimit erreicht: Der geschätzte Verbrauch liegt bei {formatUsd(spent)} und
                  damit beim Limit von {formatUsd(limitUsd)}. Es werden keine KI-Anfragen mehr
                  geschickt. Erhöhe das Limit oder warte bis zum nächsten Monat.
                </span>
              </div>
            ) : null}

            <div className="ai-stats">
              <div className="ai-stat">
                <span>Monatsverbrauch (geschätzt)</span>
                <strong>{formatUsd(spent)}</strong>
                <small>
                  {activeMonth || 'Dieser Monat'} · {usage?.requests || 0}{' '}
                  {usage?.requests === 1 ? 'Anfrage' : 'Anfragen'}
                </small>
              </div>
              <div className="ai-stat">
                <span>Noch verfügbar (geschätzt)</span>
                <strong>{formatRemaining(remaining)}</strong>
                <small>von {formatUsd(limitUsd)} Monatslimit</small>
              </div>
              <div className="ai-stat">
                <span>Letzter Schätzwert</span>
                <strong>{usage?.last ? formatUsd(usage.last.costUsd) : 'Noch keine Anfrage'}</strong>
                <small>
                  {usage?.last
                    ? `${KIND_LABELS[usage.last.kind] || 'Anfrage'} · ${formatTokens(
                        usage.last.inputTokens + usage.last.outputTokens,
                      )} Tokens${usage.last.tokensEstimated ? ' (grob geschätzt)' : ''}${
                        usage.last.at ? ` · ${formatStamp(usage.last.at)}` : ''
                      }`
                    : 'Sobald du testest oder etwas erzeugst, erscheint hier der Schätzwert.'}
                </small>
              </div>
            </div>

            <div className="bar ai-usage-bar" aria-hidden="true">
              <span style={{ width: `${percentUsed}%` }} />
            </div>
            <p className="ai-scale">
              <span>0 $</span>
              <span>{percentUsed} % des Limits verbraucht (geschätzt)</span>
              <span>{formatUsd(limitUsd)}</span>
            </p>

            <form className="ai-limit-form" onSubmit={saveLimit} noValidate>
              <div className="field">
                <label htmlFor="ai-limit">Monatslimit (US-Dollar)</label>
                <input
                  id="ai-limit"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="100000"
                  step="0.01"
                  value={limitInput}
                  onChange={(event) => setLimitInput(event.target.value)}
                />
                <p className="field__hint">
                  Standard: 8,00 $. Ist das Limit erreicht, werden keine KI-Anfragen mehr
                  geschickt.
                </p>
              </div>
              <button type="submit" className="btn btn--soft" disabled={busy.limit}>
                {busy.limit ? 'Speichere…' : 'Limit speichern'}
              </button>
            </form>
            <Feedback feedback={feedback.limit} />

            <div className="ai-prices">
              <p className="ai-prices__title">
                Preistabelle (Listenpreise in US-Dollar pro 1 Million Tokens, Stand Dezember 2026 –
                Grundlage der Schätzung)
              </p>
              <div className="ai-prices__scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Anbieter</th>
                      <th scope="col">Modell und Hinweis</th>
                      <th scope="col">Eingabe</th>
                      <th scope="col">Ausgabe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...prices, ...otherPrices].map((row) => (
                      <tr key={`${row.provider}-${row.model}`} className={row.fallback ? 'is-fallback' : ''}>
                        <td>{row.providerName}</td>
                        <td>
                          {row.label}
                          {row.model !== '*' ? <small>{row.model}</small> : null}
                          {row.note ? <small>{row.note}</small> : null}
                        </td>
                        <td className="ai-prices__num">{formatPrice(row.inputPerM)}</td>
                        <td className="ai-prices__num">{formatPrice(row.outputPerM)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="source-note">
                Bei einem gratis Gemini-Schlüssel ist die Nutzung im Gratis-Tarif kostenlos; die
                Schätzung rechnet vorsichtshalber mit den Listenpreisen. Preise können sich ändern.
              </p>
            </div>
          </div>

          <div className="ai-block">
            <h3 className="ai-subtitle">
              <WandSparkles size={16} aria-hidden="true" />
              Aufgaben &amp; Projekte aus Text
            </h3>
            <p className="ai-privacy">
              <LockKeyhole size={13} aria-hidden="true" />
              <span>
                {STATIC_HOSTED ? (
                  <>
                    Was du hier eingibst, geht direkt aus deinem Browser an den gewählten Anbieter:{' '}
                    <strong>{savedProviderName}</strong>. Der Schlüssel bleibt in diesem Browser auf
                    diesem Gerät.
                  </>
                ) : (
                  <>
                    Was du hier eingibst, geht an den gewählten Anbieter:{' '}
                    <strong>{savedProviderName}</strong>. Der Schlüssel bleibt auf diesem PC und geht
                    nicht an den Browser.
                  </>
                )}
              </span>
            </p>

            <div className="segmented ai-tool-tabs" role="group" aria-label="Was soll aus dem Text entstehen?">
              <button
                type="button"
                className={`segmented__btn${tool === 'tasks' ? ' is-active' : ''}`}
                aria-pressed={tool === 'tasks'}
                onClick={() => switchTool('tasks')}
              >
                <ListPlus size={15} aria-hidden="true" />
                Aufgaben aus Text
              </button>
              <button
                type="button"
                className={`segmented__btn${tool === 'project' ? ' is-active' : ''}`}
                aria-pressed={tool === 'project'}
                onClick={() => switchTool('project')}
              >
                <FolderPlus size={15} aria-hidden="true" />
                Projekt aus Text
              </button>
            </div>

            {!hasKey ? (
              <p className="ai-info" role="status">
                <Info size={15} aria-hidden="true" />
                <span>
                  {form.provider !== settings.provider
                    ? `Für ${savedProviderName} ist noch kein Schlüssel gespeichert. Trage oben den Schlüssel für ${formProviderName} ein und klicke auf „Verbindung testen“ oder „Speichern“. Ohne Schlüssel werden keine KI-Anfragen geschickt – alles andere in Tagesklar bleibt normal bedienbar.`
                    : 'Noch kein Schlüssel gespeichert. Trage oben deinen KI-Schlüssel ein und klicke auf „Verbindung testen“ oder „Speichern“. Ohne Schlüssel werden keine KI-Anfragen geschickt – alles andere in Tagesklar bleibt normal bedienbar.'}
                </span>
              </p>
            ) : null}
            {hasKey && limitReached ? (
              <p className="ai-info" role="status">
                <Info size={15} aria-hidden="true" />
                <span>
                  Das Monatslimit ist erreicht. Es werden keine KI-Anfragen mehr geschickt. Erhöhe
                  oben das Limit, um wieder Vorschläge zu erstellen.
                </span>
              </p>
            ) : null}
            {hasKey && !limitReached && quotaBlocked ? (
              <p className="ai-info" role="status">
                <Info size={15} aria-hidden="true" />
                <span>
                  Alle KI-Aktionen für diesen Monat sind aufgebraucht. Eigene Aufgaben und
                  Projekte gehen weiter von Hand.{' '}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => onNavigate && onNavigate('plans')}
                  >
                    Dayclear Pro ansehen
                  </button>
                </span>
              </p>
            ) : null}

            <form className="source-form" onSubmit={submitText} noValidate>
              <div className="field">
                <label htmlFor="ai-text">
                  {tool === 'tasks' ? 'Liste oder Text einfügen' : 'Projekt beschreiben'}
                </label>
                <textarea
                  id="ai-text"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  rows={tool === 'tasks' ? 6 : 4}
                  maxLength={8000}
                  placeholder={
                    tool === 'tasks'
                      ? showLearning
                        ? 'z. B.: Mathe Blatt 7 bis Freitag. Physik-Protokoll morgen, wichtig. Vokabeln Unit 4 lernen.\nOder ein ganzer Text mit Aufgaben und Terminen.'
                        : 'z. B.: Angebot bis Freitag fertigstellen. Team-Meeting morgen, wichtig. Bericht nächste Woche abgeben.\nOder ein ganzer Text mit Aufgaben und Terminen.'
                      : 'z. B.: Ich möchte eine Portfolio-Website bauen. Das Design steht, die Inhalte fehlen noch. Bis Ende des Monats soll die Über-mich-Seite fertig sein.'
                  }
                />
                <p className="field__hint">
                  {formatTokens(text.length)} von 8.000 Zeichen.{' '}
                  {tool === 'tasks'
                    ? showLearning
                      ? 'Datum, Priorität und Fach/Projekt werden nur gesetzt, wenn sie im Text klar erkennbar sind; sonst bleiben sie leer bzw. auf „Normal“.'
                      : 'Datum und Priorität werden nur gesetzt, wenn sie im Text klar erkennbar sind; sonst bleiben sie leer bzw. auf „Normal“.'
                    : 'Titel, Beschreibung und erste Schritte werden nur aus dem Text abgeleitet; Unklares bleibt leer.'}
                </p>
              </div>
              <div className="source-actions">
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={!canAsk || !text.trim()}
                >
                  {busy.generate ? (
                    <RefreshCw size={16} className="spin" aria-hidden="true" />
                  ) : (
                    <Sparkles size={16} aria-hidden="true" />
                  )}
                  {busy.generate ? 'Die KI denkt nach…' : 'Vorschau erstellen'}
                </button>
                <AiCost quota={quota} />
              </div>
            </form>
            <Feedback feedback={feedback.tool} />

            {preview ? (
              <div className="ai-preview" aria-live="polite">
                <div className="ai-preview__head">
                  <h4>
                    {preview.kind === 'project'
                      ? 'Projektvorschlag – bearbeitbar'
                      : 'Aufgabenvorschlag – bearbeitbar'}
                  </h4>
                  <p className="source-note">
                    Prüfe und ändere alles, bevor du übernimmst. {estimateSentence(preview.estimate)}
                  </p>
                </div>

                {preview.kind === 'project' ? (
                  <div className="ai-project-fields">
                    <div className="field">
                      <label htmlFor="ai-project-title">Projekttitel</label>
                      <input
                        id="ai-project-title"
                        type="text"
                        value={preview.project.title}
                        onChange={(event) => updateProject('title', event.target.value)}
                        placeholder="Titel des Projekts"
                        maxLength={70}
                        autoComplete="off"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="ai-project-note">Kurze Beschreibung</label>
                      <textarea
                        id="ai-project-note"
                        value={preview.project.note}
                        onChange={(event) => updateProject('note', event.target.value)}
                        placeholder="Worum geht es? (kann leer bleiben)"
                        maxLength={280}
                        rows={2}
                      />
                    </div>
                  </div>
                ) : null}

                <div className="ai-preview__list">
                  <p className="ai-list-caption">
                    {preview.kind === 'project'
                      ? 'Erste Schritte (werden Aufgaben im neuen Projekt)'
                      : 'Aufgaben'}
                  </p>
                  {rows.length === 0 ? (
                    <p className="source-note">
                      Keine Zeilen vorhanden. Du kannst unten eine Zeile hinzufügen.
                    </p>
                  ) : null}
                  <ul className="ai-rows" aria-label={preview.kind === 'project' ? 'Schritte' : 'Aufgaben'}>
                    {rows.map((row) => (
                      <li key={row.key} className={`ai-row${preview.kind === 'project' ? ' ai-row--project' : ''}`}>
                        <input
                          className="ai-row__title"
                          type="text"
                          value={row.title}
                          onChange={(event) => updateRow(row.key, 'title', event.target.value)}
                          placeholder="Titel"
                          aria-label="Titel"
                          maxLength={120}
                        />
                        <input
                          className="ai-row__date"
                          type="date"
                          value={row.dueDate}
                          onChange={(event) => updateRow(row.key, 'dueDate', event.target.value)}
                          aria-label="Fällig am (leer lassen, wenn unklar)"
                        />
                        <select
                          className="ai-row__priority"
                          value={row.priority}
                          onChange={(event) => updateRow(row.key, 'priority', event.target.value)}
                          aria-label="Priorität"
                        >
                          {PRIORITY_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {PRIORITY_LABELS[option]}
                            </option>
                          ))}
                        </select>
                        {preview.kind === 'tasks' ? (
                          <input
                            className="ai-row__subject"
                            type="text"
                            list="ai-subject-options"
                            value={row.subject}
                            onChange={(event) => updateRow(row.key, 'subject', event.target.value)}
                            placeholder={showLearning ? 'Fach / Projekt (optional)' : 'Projekt (optional)'}
                            aria-label={showLearning ? 'Fach oder Projekt' : 'Projekt'}
                            maxLength={60}
                          />
                        ) : null}
                        <button
                          type="button"
                          className="icon-btn icon-btn--quiet ai-row__remove"
                          onClick={() => removeRow(row.key)}
                          aria-label={`Zeile „${row.title || 'ohne Titel'}“ entfernen`}
                          title="Zeile entfernen"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <datalist id="ai-subject-options">
                    {allSubjectOptions.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                  <button type="button" className="text-link ai-add-row" onClick={addRow}>
                    <Plus size={14} aria-hidden="true" />
                    Zeile hinzufügen
                  </button>
                  <p className="source-note">
                    {preview.kind === 'project'
                      ? 'Schritte ohne Datum landen am gewählten Tag (heute) als Aufgaben im neuen Projekt.'
                      : 'Aufgaben ohne Datum landen am gewählten Tag (heute).'}
                  </p>
                </div>

                {previewError ? (
                  <p className="form-error" role="alert">
                    {previewError}
                  </p>
                ) : null}

                <div className="ai-preview__actions">
                  <button type="button" className="btn btn--primary" onClick={applyPreview}>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    {preview.kind === 'project' ? 'Projekt übernehmen' : 'Aufgaben übernehmen'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      setPreview(null);
                      setPreviewError('');
                    }}
                  >
                    Verwerfen
                  </button>
                </div>
              </div>
            ) : null}

            {applied ? (
              <div className="ai-applied">
                <p className="source-feedback source-feedback--ok" role="status">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>
                    {applied.kind === 'project'
                      ? `Projekt „${applied.projectTitle}“ mit ${applied.count} ${
                          applied.count === 1 ? 'Aufgabe' : 'Aufgaben'
                        } erstellt.`
                      : `${applied.count} ${applied.count === 1 ? 'Aufgabe' : 'Aufgaben'} übernommen.`}
                  </span>
                </p>
                {onNavigate ? (
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={() => onNavigate(applied.kind === 'project' ? 'projects' : 'tasks')}
                  >
                    {applied.kind === 'project' ? 'Zu den Projekten' : 'Zu den Aufgaben'}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <p className="settings-note ai-privacy-note">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>
              {IS_PUBLIC_APP ? (
                <>
                  Datenschutz in einfachen Worten: Nur der Text oder das Foto, das du in ein
                  KI-Feld eingibst oder auswählst, wird direkt von deinem Browser an deinen
                  KI-Anbieter geschickt. Zusätzliche Einträge wie{' '}
                  {showLearning ? 'Klasse oder Projekte' : 'Projekte oder Aufgaben'} werden nicht
                  mitgeschickt. Der KI-Schlüssel bleibt in diesem Browser auf diesem Gerät
                  gespeichert. Dein KI-Anbieter verarbeitet die Anfrage nach seinen eigenen Regeln.
                </>
              ) : STATIC_HOSTED ? (
                <>
                  Datenschutz in einfachen Worten: Was du in die KI-Felder eingibst oder als Foto
                  auswählst, schickt dein Browser direkt an den gewählten Anbieter
                  {savedProviderKnown ? ` (${savedProviderName})` : ''}. Der KI-Schlüssel bleibt in
                  diesem Browser auf diesem Gerät gespeichert. Der Anbieter verarbeitet Text und
                  Fotos nach seinen eigenen Regeln.
                </>
              ) : (
                <>
                  Datenschutz in einfachen Worten: Was du in die KI-Felder eingibst, schickt
                  Tagesklar am PC an den gewählten Anbieter
                  {savedProviderKnown ? ` (${savedProviderName})` : ''}. Der KI-Schlüssel bleibt auf
                  diesem PC gespeichert und geht nicht an den Browser. Der Anbieter
                  verarbeitet den Text nach seinen eigenen Regeln.
                </>
              )}
            </span>
          </p>
        </>
      ) : null}
    </section>
  );
}
