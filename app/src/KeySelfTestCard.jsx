import { useEffect, useState } from 'react';
import { ExternalLink, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';
import CardHead from '../../src/components/CardHead.jsx';
import {
  KEY_SELF_TEST_COST_NOTE,
  KEY_SELF_TEST_FREE_KEY_URL,
  KEY_SELF_TEST_NO_KEY_HELP,
  KEY_SELF_TEST_SAVE_NOTE,
  runAndSaveKeySelfTest,
  selfTestDefaultModel,
} from './aiKeySelfTest.js';
import { getBrowserAiService } from './publicBrowserAi.js';
import { maskAiKey } from './aiKeyVault.js';

/**
 * Runde 25: Sichtbarer Selbsttest für den eigenen KI-Schlüssel.
 * Genau eine winzige Anfrage; klare Antwort (funktioniert / abgelehnt / Netz
 * nicht erreichbar); Speichern nur verschlüsselt über die bestehende Ablage.
 */
export default function KeySelfTestCard() {
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [stored, setStored] = useState({ loaded: false, last4: '', error: false });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const state = await getBrowserAiService().getState();
        if (!alive) return;
        setStored({
          loaded: true,
          last4: state?.settings?.keyLast4 || '',
          error: Boolean(state?.settings?.keyReadError),
        });
      } catch {
        if (alive) setStored({ loaded: true, last4: '', error: true });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const handleRun = async () => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    try {
      const outcome = await runAndSaveKeySelfTest({
        key: keyInput,
        service: getBrowserAiService(),
        model: selfTestDefaultModel(),
      });
      setResult(outcome);
      if (outcome.outcome === 'works' && outcome.saved) {
        setStored({ loaded: true, last4: outcome.keyEnding || '', error: false });
        setKeyInput('');
      }
    } catch {
      setResult({
        outcome: 'error',
        status: 0,
        message: 'Der Selbsttest konnte nicht ausgeführt werden. Es wurde kein Schlüssel gespeichert.',
      });
    } finally {
      setBusy(false);
    }
  };

  const resultTone = result ? (result.outcome === 'works' ? 'ok' : 'error') : '';
  const resultRole = result && result.outcome === 'works' ? 'status' : 'alert';

  return (
    <section className="card glass settings-section dc-keytest" aria-labelledby="key-self-test-title" data-key-self-test>
      <CardHead
        icon={KeyRound}
        tone="blue"
        titleId="key-self-test-title"
        title="Schlüssel-Selbsttest"
        subtitle="Prüft deinen eigenen Gemini-Schlüssel mit genau einer winzigen Anfrage."
      />

      <p className="settings-note dc-keytest__cost" data-key-self-test-cost>
        {KEY_SELF_TEST_COST_NOTE}
      </p>

      <div className="dc-keytest__help" role="note" data-key-self-test-help>
        <strong>Ohne Schlüssel? So bekommst du einen:</strong>
        <p>{KEY_SELF_TEST_NO_KEY_HELP}</p>
        <a
          className="btn btn--soft btn--sm"
          href={KEY_SELF_TEST_FREE_KEY_URL}
          target="_blank"
          rel="noopener noreferrer"
          data-key-self-test-link
        >
          <ExternalLink size={15} aria-hidden="true" />
          Schlüssel bei Google AI Studio holen
        </a>
      </div>

      <p className="settings-note dc-keytest__stored" data-key-self-test-stored={stored.last4 ? 'yes' : 'no'}>
        <ShieldCheck size={15} aria-hidden="true" />
        {stored.last4
          ? `Gespeichert auf diesem Gerät: Schlüssel endet auf ${maskAiKey(stored.last4)} (verschlüsselt).`
          : stored.error
            ? 'Der gespeicherte Schlüssel konnte nicht gelesen werden. Trage ihn unten neu ein.'
            : 'Noch kein Schlüssel gespeichert.'}
      </p>

      <div className="dc-keytest__form">
        <label className="dc-keytest__field" htmlFor="key-self-test-input">
          <span>Dein Gemini-Schlüssel</span>
          <input
            id="key-self-test-input"
            name="dayclear-key-self-test"
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={400}
            value={keyInput}
            onChange={(event) => {
              setKeyInput(event.target.value);
              if (result) setResult(null);
            }}
            placeholder="AIza…"
            data-key-self-test-input
          />
        </label>
        <div className="dc-keytest__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={handleRun}
            disabled={busy}
            data-key-self-test-run
          >
            {busy ? (
              <RefreshCw size={15} className="spin" aria-hidden="true" />
            ) : (
              <KeyRound size={15} aria-hidden="true" />
            )}
            {busy ? 'Wird geprüft…' : 'Schlüssel testen (1 kleiner Aufruf)'}
          </button>
          <span className="dc-keytest__note">{KEY_SELF_TEST_SAVE_NOTE}</span>
        </div>
      </div>

      {result ? (
        <p
          className={`dc-keytest__result dc-keytest__result--${resultTone}`}
          role={resultRole}
          data-key-self-test-result
          data-key-self-test-outcome={result.outcome}
        >
          {result.message}
        </p>
      ) : null}
    </section>
  );
}
