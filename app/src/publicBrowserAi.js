/**
 * Runde 21: Öffentliche KI-Anbindung (Dayclear) mit verschlüsseltem Schlüssel
 * und harten Aufrufgrenzen.
 *
 * Wraps the existing browser AI service from src/lib/browserAi.js, which keeps
 * all provider, prompt, parsing and cost logic. This public layer adds:
 *  - keys stored only as AES-GCM envelopes (legacy plaintext keys are migrated
 *    on the first load, before anything is sent to a provider);
 *  - state for the UI that never contains a full key, only the last 4 chars;
 *  - a hard call budget (8/day, at most 248/month from the daily sum) on top
 *    of the monthly cost cap (default 8 US-Dollar);
 *  - clear errors for missing/invalid keys and an attached state after calls.
 *
 * Calls still go directly from this device to the provider. Nothing is sent
 * to Tagesklar or stored in backups/sync.
 */
import {
  BROWSER_AI_STORAGE_KEY,
  BrowserAiError,
  createBrowserAiService,
} from '../../src/lib/browserAi.js';
import {
  aiCallLimitMessage,
  budgetSummary,
  normalizeAiBudget,
  readAiBudget,
  refundAiCall,
  reserveAiCall,
  writeAiBudget,
  AI_BUDGET_KEY,
} from './aiBudget.js';
import {
  AI_KEY_MIN_LENGTH,
  AI_LEGACY_VAULT_SECRET_KEYS,
  aiKeyLast4,
  createAiKeyVault,
  isEncryptedAiKey,
  maskAiKey,
  validateAiKeyInput,
} from './aiKeyVault.js';

const KEY_READ_ERROR =
  'Der gespeicherte KI-Schlüssel konnte auf diesem Gerät nicht entschlüsselt werden. Bitte trage ihn in den Einstellungen neu ein.';

function emptyPersisted() {
  return {
    version: 1,
    provider: 'gemini',
    models: {},
    baseUrls: {},
    keys: {},
    limitUsd: 8,
    usage: {},
  };
}

function parsePersisted(raw) {
  if (!raw) return emptyPersisted();
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return emptyPersisted();
    return {
      ...emptyPersisted(),
      ...parsed,
      models: parsed.models && typeof parsed.models === 'object' ? parsed.models : {},
      baseUrls: parsed.baseUrls && typeof parsed.baseUrls === 'object' ? parsed.baseUrls : {},
      keys: parsed.keys && typeof parsed.keys === 'object' && !Array.isArray(parsed.keys) ? parsed.keys : {},
      usage: parsed.usage && typeof parsed.usage === 'object' && !Array.isArray(parsed.usage) ? parsed.usage : {},
    };
  } catch {
    return emptyPersisted();
  }
}

function safeDate(nowFn) {
  try {
    const value = typeof nowFn === 'function' ? nowFn() : new Date();
    return value instanceof Date && !Number.isNaN(value.getTime()) ? value : new Date();
  } catch {
    return new Date();
  }
}

export function createPublicBrowserAiService({
  storage = null,
  fetchImpl,
  now = () => new Date(),
  vault = null,
  timeoutMs,
} = {}) {
  const backingStorage =
    storage !== null
      ? storage
      : (() => {
          try {
            return globalThis.localStorage || null;
          } catch {
            return null;
          }
        })();

  function getStored(key) {
    if (!backingStorage) return null;
    try {
      return backingStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function setStored(key, value) {
    if (!backingStorage) return false;
    try {
      backingStorage.setItem(key, String(value));
      return true;
    } catch {
      return false;
    }
  }

  function removeStored(key) {
    if (!backingStorage) return false;
    try {
      backingStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  // Earlier builds kept a separate vault secret. It is never used any more and
  // must not survive a key removal (or even a later page load).
  function removeLegacyVaultSecrets() {
    for (const key of AI_LEGACY_VAULT_SECRET_KEYS) removeStored(key);
  }

  // The budget helpers expect setItem to throw on a failed write (and return
  // false from writeAiBudget); nothing is cached in memory to fake durability.
  const safeStorage = {
    getItem: getStored,
    setItem(key, value) {
      if (!setStored(key, value)) throw new Error('storage_error');
    },
    removeItem(key) {
      if (!removeStored(key)) throw new Error('storage_error');
    },
  };
  const keyVault = vault || createAiKeyVault();

  let facadeRaw = null;
  let facadeDirty = false;
  let currentKeys = {};
  let currentKeyError = false;
  let providerQueue = Promise.resolve();

  const facadeStorage = {
    getItem(key) {
      if (key === BROWSER_AI_STORAGE_KEY) return facadeRaw;
      return getStored(key);
    },
    setItem(key, value) {
      if (key === BROWSER_AI_STORAGE_KEY) {
        facadeRaw = String(value);
        facadeDirty = true;
        return;
      }
      setStored(key, value);
    },
    removeItem(key) {
      if (key === BROWSER_AI_STORAGE_KEY) {
        facadeRaw = null;
        facadeDirty = true;
        return;
      }
      removeStored(key);
    },
  };

  const inner = createBrowserAiService({
    storage: facadeStorage,
    fetchImpl,
    now,
    ...(timeoutMs !== undefined ? { timeoutMs } : {}),
  });

  async function loadRecord() {
    const persisted = parsePersisted(getStored(BROWSER_AI_STORAGE_KEY));
    let changed = false;
    let keyError = false;
    const decrypted = {};
    for (const [provider, value] of Object.entries(persisted.keys)) {
      if (isEncryptedAiKey(value)) {
        try {
          decrypted[provider] = await keyVault.decryptKey(value);
        } catch {
          keyError = true;
        }
      } else if (typeof value === 'string' && value.trim()) {
        // Legacy plaintext key: encrypt immediately, then remove plaintext.
        try {
          const cleanLegacy = value.replace(/\s+/g, '').slice(0, 400);
          persisted.keys[provider] = await keyVault.encryptKey(cleanLegacy);
          decrypted[provider] = cleanLegacy;
          changed = true;
        } catch {
          delete persisted.keys[provider];
          changed = true;
          keyError = true;
        }
      } else {
        delete persisted.keys[provider];
        changed = true;
      }
    }
    if (changed) {
      const saved = setStored(BROWSER_AI_STORAGE_KEY, JSON.stringify(persisted));
      if (!saved && Object.keys(decrypted).length > 0) {
        // Storage is blocked/full: never keep using a key that was not stored encrypted.
        for (const provider of Object.keys(decrypted)) delete decrypted[provider];
        persisted.keys = {};
        keyError = true;
        removeStored(BROWSER_AI_STORAGE_KEY);
      }
    }
    return { persisted, decrypted, keyError };
  }

  async function loadFacade() {
    removeLegacyVaultSecrets();
    const loaded = await loadRecord();
    currentKeys = loaded.decrypted;
    currentKeyError = loaded.keyError;
    facadeRaw = JSON.stringify({ ...loaded.persisted, keys: loaded.decrypted });
    facadeDirty = false;
    return loaded;
  }

  async function persistFacade({ strict = false } = {}) {
    if (!facadeDirty) return;
    let data;
    try {
      data = JSON.parse(facadeRaw || 'null');
    } catch {
      data = null;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      if (strict) {
        throw new BrowserAiError(
          500,
          'Die KI-Einstellungen konnten nicht gespeichert werden. Bitte versuche es noch einmal.',
          'storage_error',
        );
      }
      facadeDirty = false;
      return;
    }
    const plainKeys = data.keys && typeof data.keys === 'object' && !Array.isArray(data.keys) ? data.keys : {};
    const encryptedKeys = {};
    let failed = false;
    for (const [provider, value] of Object.entries(plainKeys)) {
      if (typeof value !== 'string' || !value.trim()) continue;
      if (isEncryptedAiKey(value)) {
        encryptedKeys[provider] = value;
        continue;
      }
      try {
        encryptedKeys[provider] = await keyVault.encryptKey(value.replace(/\s+/g, '').slice(0, 400));
      } catch {
        failed = true;
      }
    }
    if (failed && strict) {
      throw new BrowserAiError(
        500,
        'Der KI-Schlüssel konnte auf diesem Gerät nicht sicher gespeichert werden. Es wurde kein Schlüssel im Klartext abgelegt. Bitte prüfe die Browser-Einstellungen und versuche es noch einmal.',
        'vault_unavailable',
      );
    }
    const persisted = { ...data, keys: encryptedKeys };
    if (!setStored(BROWSER_AI_STORAGE_KEY, JSON.stringify(persisted))) {
      if (strict) {
        throw new BrowserAiError(
          500,
          'Die KI-Einstellungen wurden auf diesem Gerät nicht gespeichert. Bitte prüfe die Browser-Einstellungen (z. B. Speicher voll oder privater Modus) und versuche es noch einmal.',
          'storage_error',
        );
      }
      return;
    }
    facadeDirty = false;
  }

  function nowDate() {
    return safeDate(now);
  }

  function currentBudgetInfo(date = nowDate()) {
    return budgetSummary(readAiBudget(safeStorage, date), date);
  }

  function decorateState(state, decryptedKeys, keyError, date = nowDate()) {
    if (!state || typeof state !== 'object') return state;
    const settings = state.settings && typeof state.settings === 'object' ? state.settings : {};
    const activeProvider = settings.provider || 'gemini';
    const keys = decryptedKeys || {};
    const keysLast4 = {};
    for (const [provider, value] of Object.entries(keys)) {
      const last4 = aiKeyLast4(value);
      if (last4) keysLast4[provider] = last4;
    }
    const activeLast4 = keysLast4[activeProvider] || '';
    const budget = currentBudgetInfo(date);
    return {
      ...state,
      settings: {
        ...settings,
        keyLast4: activeLast4,
        keyHint: maskAiKey(activeLast4),
        keysLast4,
        keyMinLength: AI_KEY_MIN_LENGTH,
        keyReadError: Boolean(keyError),
        keyReadErrorMessage: keyError ? KEY_READ_ERROR : '',
      },
      budget,
      callLimitReached: budget.dailyExhausted || budget.monthlyExhausted,
      limitMessage: aiCallLimitMessage(budget) || state.limitMessage || '',
    };
  }

  async function getState() {
    await loadFacade();
    const raw = await inner.getState();
    return decorateState(raw, currentKeys, currentKeyError);
  }

  function currentProviderData() {
    try {
      return JSON.parse(facadeRaw || 'null') || emptyPersisted();
    } catch {
      return emptyPersisted();
    }
  }

  function runSerial(task) {
    const run = providerQueue.then(task, task);
    providerQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function missingKeyError(state) {
    return new BrowserAiError(
      400,
      'Bitte trage zuerst einen KI-Schlüssel ein. Ohne Schlüssel werden keine KI-Anfragen geschickt.',
      'missing_key',
      state ? { state } : {},
    );
  }

  /**
   * Runs a provider call through the inner service. One call is reserved and
   * persisted before the provider contact. Local pre-flight errors (missing
   * key, validation) give the reserved call back; provider/network errors stay
   * counted because a request may have left the device.
   */
  async function runProviderCall(methodName, body, { inputKey = false } = {}) {
    return runSerial(async () => {
      await loadFacade();
      const date = nowDate();
      const data = currentProviderData();
      const input = body && typeof body === 'object' ? body : {};

      let candidateKey = null;
      if (inputKey && input.key !== undefined && input.key !== null && String(input.key).trim() !== '') {
        try {
          candidateKey = validateAiKeyInput(input.key);
        } catch (error) {
          const state = decorateState(await inner.getState(), currentKeys, currentKeyError, date);
          throw new BrowserAiError(400, error?.message || 'Der KI-Schlüssel ist ungültig.', 'validation', {
            state,
          });
        }
      }

      const provider = inputKey
        ? input.provider && typeof input.provider === 'string'
          ? input.provider
          : data.provider || 'gemini'
        : data.provider || 'gemini';
      const storedKey = currentKeys[provider] || '';
      const hasKey = Boolean(candidateKey || storedKey);

      if (!hasKey) {
        await persistFacade().catch(() => {});
        const state = decorateState(await inner.getState(), currentKeys, currentKeyError, date);
        throw missingKeyError(state);
      }

      const preState = await inner.getState();
      if (preState?.limitReached) {
        const state = decorateState(preState, currentKeys, currentKeyError, date);
        const limitText = Number(preState.settings?.limitUsd || 0).toFixed(2).replace('.', ',');
        const spentText = Number(preState.usage?.costUsd || 0).toFixed(2).replace('.', ',');
        throw new BrowserAiError(
          402,
          'Das Monatslimit von ' +
            limitText +
            ' US-Dollar ist erreicht (bisher geschätzt: ' +
            spentText +
            ' US-Dollar). Es werden keine KI-Anfragen mehr geschickt. Erhöhe das Limit in den Einstellungen oder warte bis zum nächsten Monat.',
          'limit_reached',
          { state },
        );
      }

      let budgetRaw = null;
      try {
        if (!backingStorage) throw new Error('storage_unavailable');
        budgetRaw = safeStorage.getItem(AI_BUDGET_KEY);
      } catch {
        const state = decorateState(await inner.getState(), currentKeys, currentKeyError, date);
        throw new BrowserAiError(
          500,
          'Der Verbrauch kann auf diesem Gerät nicht gelesen werden. Aus Sicherheitsgründen wird keine KI-Anfrage geschickt. Bitte prüfe die Browser-Einstellungen (z. B. Speicher voll oder privater Modus) und versuche es noch einmal.',
          'storage_error',
          { state },
        );
      }
      let budgetData = null;
      if (budgetRaw) {
        try {
          budgetData = JSON.parse(budgetRaw);
        } catch {
          budgetData = null;
        }
      }
      const reserved = reserveAiCall(budgetData, date);
      if (!reserved.allowed) {
        const budget = normalizeAiBudget(reserved.budget, date);
        const summary = budgetSummary(budget, date);
        const state = decorateState(await inner.getState(), currentKeys, currentKeyError, date);
        throw new BrowserAiError(429, aiCallLimitMessage(summary), reserved.reason, { state });
      }
      if (!writeAiBudget(reserved.budget, safeStorage, date)) {
        const state = decorateState(await inner.getState(), currentKeys, currentKeyError, date);
        throw new BrowserAiError(
          500,
          'Der Verbrauch kann auf diesem Gerät nicht gespeichert werden. Aus Sicherheitsgründen wird keine KI-Anfrage geschickt. Bitte prüfe die Browser-Einstellungen (z. B. Speicher voll oder privater Modus) und versuche es noch einmal.',
          'storage_error',
          { state },
        );
      }

      let result;
      try {
        const callBody = candidateKey ? { ...input, key: candidateKey } : body;
        const fn = inner[methodName];
        if (typeof fn !== 'function') {
          throw new BrowserAiError(501, 'Diese KI-Funktion ist in dieser Version nicht verfügbar.', 'unsupported');
        }
        result = await fn.call(inner, callBody);
      } catch (error) {
        if (error?.code === 'missing_key' || error?.code === 'validation') {
          const refunded = refundAiCall(readAiBudget(safeStorage, date), date);
          writeAiBudget(refunded.budget, safeStorage, date);
        }
        await persistFacade().catch(() => {});
        await loadFacade().catch(() => {});
        const state = decorateState(await inner.getState(), currentKeys, currentKeyError, date);
        if (error && typeof error === 'object') {
          error.extra = { ...(error.extra && typeof error.extra === 'object' ? error.extra : {}), state };
          throw error;
        }
        throw new BrowserAiError(500, 'Die KI-Anfrage ist fehlgeschlagen. Bitte versuche es noch einmal.', 'error', {
          state,
        });
      }

      await persistFacade().catch(() => {});
      await loadFacade().catch(() => {});
      const state = decorateState(await inner.getState(), currentKeys, currentKeyError, date);
      return { ...(result || {}), state };
    });
  }

  async function updateSettings(body) {
    const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
    await loadFacade();
    const payload = { ...input };
    let newKey = null;
    if (payload.key !== undefined) {
      const rawKey = payload.key === null ? '' : String(payload.key).trim();
      if (!rawKey) {
        // An empty field keeps the existing key, exactly like the base UI.
        delete payload.key;
      } else {
        try {
          newKey = validateAiKeyInput(rawKey);
        } catch (error) {
          const state = decorateState(await inner.getState(), currentKeys, currentKeyError);
          throw new BrowserAiError(400, error?.message || 'Der KI-Schlüssel ist ungültig.', 'validation', {
            state,
          });
        }
        payload.key = newKey;
      }
    }
    let rawState;
    try {
      rawState = await inner.updateSettings(payload);
    } catch (error) {
      await persistFacade().catch(() => {});
      if (error && typeof error === 'object' && error.extra) {
        error.extra = {
          ...error.extra,
          state: decorateState(error.extra.state || (await inner.getState()), currentKeys, currentKeyError),
        };
      }
      throw error;
    }
    try {
      await persistFacade({ strict: true });
    } catch (error) {
      await loadFacade().catch(() => {});
      throw error instanceof BrowserAiError
        ? error
        : new BrowserAiError(
            500,
            'Der KI-Schlüssel konnte auf diesem Gerät nicht sicher gespeichert werden.',
            'vault_unavailable',
          );
    }
    await loadFacade();
    return decorateState(rawState, currentKeys, currentKeyError);
  }

  async function removeKey(body) {
    await loadFacade();
    const storedKeys = parsePersisted(getStored(BROWSER_AI_STORAGE_KEY)).keys;
    let targetProvider = body?.provider === undefined || body?.provider === null ? '' : String(body.provider);
    if (!targetProvider) {
      const before = await inner.getState();
      targetProvider = before?.settings?.provider || 'gemini';
    }
    const remainingCount = Object.entries(storedKeys).filter(
      ([provider, value]) =>
        provider !== targetProvider && typeof value === 'string' && value.trim(),
    ).length;
    let vaultCleared = false;
    if (remainingCount === 0) {
      // The last key goes away: remove the device key first. If that fails,
      // the stored key and the delete button stay in place for another try.
      let clearFailure = '';
      try {
        const cleared = await keyVault.clearVault();
        if (cleared && typeof cleared === 'object' ? cleared.ok : Boolean(cleared)) {
          vaultCleared = true;
        } else {
          clearFailure = cleared?.reason || 'vault_clear_failed';
        }
      } catch {
        clearFailure = 'vault_clear_failed';
      }
      if (clearFailure) {
        const state = decorateState(await inner.getState(), currentKeys, currentKeyError);
        throw new BrowserAiError(
          500,
          'Der Geräteschlüssel im sicheren Speicher konnte nicht gelöscht werden. Der Schlüssel bleibt gespeichert – bitte versuche es noch einmal. Hilft das nicht, lösche die Websitedaten für Dayclear.',
          'vault_clear_failed',
          { state },
        );
      }
    }
    const result = await inner.removeKey(body);
    try {
      await persistFacade({ strict: true });
    } catch (error) {
      await loadFacade().catch(() => {});
      throw error;
    }
    removeLegacyVaultSecrets();
    await loadFacade();
    const state = await getState();
    return {
      ...state,
      removedFrom: result?.removedFrom || state?.settings?.provider || targetProvider,
      vaultCleared,
      remainingKeyCount: remainingCount,
    };
  }

  async function testConnection(body) {
    return runProviderCall('testConnection', body, { inputKey: true });
  }

  async function listModels(body) {
    return runProviderCall('listModels', body, { inputKey: true });
  }

  const service = {
    getState,
    updateSettings,
    removeKey,
    testConnection,
    listModels,
    generate: (body) => runProviderCall('generate', body),
    extractText: (body) => runProviderCall('extractText', body),
    readTimetablePhoto: (body) => runProviderCall('readTimetablePhoto', body),
    readExamPhoto: (body) => runProviderCall('readExamPhoto', body),
    createStudyNotes: (body) => runProviderCall('createStudyNotes', body),
    createFlashcards: (body) => runProviderCall('createFlashcards', body),
    createQuiz: (body) => runProviderCall('createQuiz', body),
    gradeQuizAnswer: (body) => runProviderCall('gradeQuizAnswer', body),
    createMockExam: (body) => runProviderCall('createMockExam', body),
    gradeMockExam: (body) => runProviderCall('gradeMockExam', body),
    proposeTopics: (body) => runProviderCall('proposeTopics', body),
  };

  return service;
}

let sharedService = null;

/** One shared public service for the hosted app (settings, budget and queue). */
export function getBrowserAiService() {
  if (!sharedService) sharedService = createPublicBrowserAiService();
  return sharedService;
}
