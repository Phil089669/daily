/**
 * Runde 25: Selbsttest für den eigenen KI-Schlüssel.
 *
 * Sends exactly one tiny request to Google Gemini (default model, prompt
 * "Antworte nur mit: ok", at most 16 output tokens) and classifies the answer:
 *   works      -> the provider accepted the key (HTTP 2xx)
 *   rejected   -> HTTP 400, 401 or 403
 *   network    -> request failed, timed out or offline
 *   rate_limit -> HTTP 429
 *   error      -> other HTTP status
 *
 * The key goes only into the request header (`x-goog-api-key`) and is never
 * put into the URL, a message, a log line or a return value. Saving on success
 * uses the existing encrypted vault through publicBrowserAi.updateSettings.
 */
import { AI_PROVIDERS } from '../../src/lib/browserAi.js';
import { aiKeyLast4, validateAiKeyInput } from './aiKeyVault.js';

export const KEY_SELF_TEST_FREE_KEY_URL = 'https://aistudio.google.com/apikey';
export const KEY_SELF_TEST_MAX_OUTPUT_TOKENS = 16;
export const KEY_SELF_TEST_PROMPT = 'Antworte nur mit: ok';
export const KEY_SELF_TEST_TIMEOUT_MS = 20000;
export const KEY_SELF_TEST_COST_NOTE =
  'Kostenhinweis vor dem Test: Der Selbsttest schickt genau einen kleinen KI-Aufruf an Google Gemini (Standardmodell, Antwort höchstens 16 Tokens). Das kostet bei deinem Anbieter nur einen sehr kleinen Betrag – die Schätzung dazu steht in der Preisliste in den KI-Einstellungen. Es wird kein Dayclear-Konto gebraucht und der Test wird nicht als Dayclear-KI-Aktion gezählt.';
export const KEY_SELF_TEST_NO_KEY_HELP =
  'Du brauchst einen eigenen Schlüssel von Google AI Studio. Öffne aistudio.google.com/apikey, melde dich mit einem Google-Konto an, klicke auf „Create API key“ und kopiere den Schlüssel (er beginnt meist mit „AIza“). Trage ihn hier ein; Dayclear speichert ihn nur verschlüsselt auf diesem Gerät.';
export const KEY_SELF_TEST_SAVE_NOTE =
  'Ein funktionierender Schlüssel wird verschlüsselt auf diesem Gerät gespeichert, nie wieder vollständig angezeigt, nie geloggt und steht nicht in Sicherung oder Geräte-Sync.';

export function selfTestDefaultModel() {
  const provider = AI_PROVIDERS && AI_PROVIDERS.gemini;
  return (provider && provider.defaultModel) || 'gemini-3.8-flash';
}

export function selfTestMessage(outcome, { status = 0, last4 = '' } = {}) {
  switch (outcome) {
    case 'works': {
      const ending = last4 ? ` Er endet auf …${last4}.` : '';
      return `Schlüssel funktioniert. Der Anbieter hat den kleinen Testaufruf angenommen (HTTP ${status || 200}).${ending}`;
    }
    case 'rejected':
      return 'Schlüssel wird abgelehnt. Der Anbieter hat den Schlüssel nicht akzeptiert. Prüfe, ob du den Schlüssel vollständig kopiert hast. Er wurde nicht gespeichert.';
    case 'network':
      return 'Netz nicht erreichbar. Der Schlüssel konnte nicht geprüft werden und wurde nicht gespeichert. Prüfe deine Internetverbindung und versuche es noch einmal.';
    case 'rate_limit':
      return 'Der Anbieter meldet zu viele Aufrufe (HTTP 429). Der Schlüssel wurde nicht geprüft und nicht gespeichert. Warte kurz und versuche es noch einmal.';
    case 'invalid':
      return 'Bitte trage zuerst einen gültigen Schlüssel ein (mindestens 8 Zeichen). Wo du einen bekommst, steht oben. Es wurde kein KI-Aufruf geschickt.';
    case 'save_failed':
      return 'Schlüssel funktioniert, konnte aber auf diesem Gerät nicht verschlüsselt gespeichert werden. Es wurde kein Schlüssel im Klartext abgelegt.';
    default:
      return `Der Anbieter hat mit einem Fehler geantwortet (HTTP ${status || 'unbekannt'}). Der Schlüssel wurde nicht geprüft und nicht gespeichert. Versuche es später noch einmal.`;
  }
}

/** Builds the single tiny Gemini request. The key only goes into the header. */
export function buildSelfTestRequest({ key, model = selfTestDefaultModel() } = {}) {
  const safeModel = String(model || selfTestDefaultModel()).replace(/[^a-zA-Z0-9._-]/g, '') || selfTestDefaultModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent`;
  return {
    url,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': String(key ?? ''),
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: KEY_SELF_TEST_PROMPT }] }],
        generationConfig: { maxOutputTokens: KEY_SELF_TEST_MAX_OUTPUT_TOKENS, temperature: 0 },
      }),
    },
  };
}

export function classifySelfTestStatus(status) {
  const code = Number(status) || 0;
  if (code >= 200 && code < 300) return 'works';
  if (code === 400 || code === 401 || code === 403) return 'rejected';
  if (code === 429) return 'rate_limit';
  return 'error';
}

/**
 * Runs the self-test. Returns only { outcome, status, message, model, keyEnding };
 * the key itself never appears in the result.
 */
export async function runKeySelfTest({
  key,
  model = selfTestDefaultModel(),
  fetchImpl = null,
  timeoutMs = KEY_SELF_TEST_TIMEOUT_MS,
} = {}) {
  const safeModel = String(model || selfTestDefaultModel()).replace(/[^a-zA-Z0-9._-]/g, '') || selfTestDefaultModel();
  let cleanKey;
  try {
    cleanKey = validateAiKeyInput(key);
  } catch {
    return { outcome: 'invalid', status: 0, message: selfTestMessage('invalid'), model: safeModel, keyEnding: '' };
  }
  const doFetch = fetchImpl || ((...args) => globalThis.fetch(...args));
  const request = buildSelfTestRequest({ key: cleanKey, model: safeModel });
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await doFetch(request.url, {
      ...request.init,
      cache: 'no-store',
      credentials: 'omit',
      ...(controller ? { signal: controller.signal } : {}),
    });
    const status = Number(response?.status) || 0;
    // Drain the body without using its text in any message (it may echo the key).
    try {
      await response.arrayBuffer?.();
    } catch {
      // The status code alone decides the result.
    }
    const outcome = classifySelfTestStatus(status);
    const keyEnding = aiKeyLast4(cleanKey);
    return {
      outcome,
      status,
      message: selfTestMessage(outcome, { status, last4: keyEnding }),
      model: safeModel,
      keyEnding,
    };
  } catch {
    return { outcome: 'network', status: 0, message: selfTestMessage('network'), model: safeModel, keyEnding: aiKeyLast4(cleanKey) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Runs the self-test and, only on success, stores the key through the existing
 * encrypted vault (service.updateSettings). Rejected/unreachable keys are not
 * saved. The caller receives only the last four characters.
 */
export async function runAndSaveKeySelfTest({ key, service, model = selfTestDefaultModel(), fetchImpl = null, timeoutMs } = {}) {
  const result = await runKeySelfTest({ key, model, fetchImpl, timeoutMs });
  if (result.outcome !== 'works') return { ...result, saved: false };
  if (!service || typeof service.updateSettings !== 'function') {
    return { ...result, saved: false, outcome: 'save_failed', message: selfTestMessage('save_failed') };
  }
  try {
    const state = await service.updateSettings({ provider: 'gemini', model: result.model, baseUrl: '', key: String(key ?? '').replace(/\s+/g, '') });
    const last4 = state?.settings?.keyLast4 || result.keyEnding;
    return {
      outcome: 'works',
      status: result.status,
      model: result.model,
      keyEnding: last4,
      saved: true,
      message: `${selfTestMessage('works', { status: result.status, last4 })} Der Schlüssel ist verschlüsselt auf diesem Gerät gespeichert.`,
    };
  } catch (error) {
    const reason = error && typeof error.message === 'string' && error.message.trim() ? ` (${error.message.trim().slice(0, 200)})` : '';
    return {
      ...result,
      outcome: 'save_failed',
      saved: false,
      message:
        'Schlüssel funktioniert, konnte aber auf diesem Gerät nicht verschlüsselt gespeichert werden. Es wurde kein Schlüssel im Klartext abgelegt.' +
        reason,
    };
  }
}
