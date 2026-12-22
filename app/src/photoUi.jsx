import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Info,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import '../../src/learn.css';
import { aiApi } from '../../src/lib/aiApi.js';
import { aiSummaryFromState, formatFileSize } from '../../src/lib/learning.js';
import { PHOTO_ACCEPT, PHOTO_PRIVACY_NOTE, preparePhotoForPublic } from '../../src/lib/photoImport.js';

/** AI access state for photo dialogs in the public app (key, limit, offline). */
export function usePhotoAi() {
  const [ai, setAi] = useState({
    loading: true,
    offline: false,
    hasKey: false,
    limitReached: false,
    providerName: '',
  });
  useEffect(() => {
    let active = true;
    aiApi
      .getState()
      .then((data) => {
        if (active) setAi(aiSummaryFromState(data));
      })
      .catch(() => {
        if (active) setAi((previous) => ({ ...previous, loading: false, offline: true }));
      });
    return () => {
      active = false;
    };
  }, []);
  const applyAiState = (next) => {
    if (next && typeof next === 'object') setAi(aiSummaryFromState(next));
  };
  return { ai, applyAiState };
}

/** One picked photo: shrunk and checked on the device before anything is sent. */
export function usePhotoPicker() {
  const [photo, setPhoto] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');
  const pick = async (event) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    setError('');
    setPreparing(true);
    try {
      const prepared = await preparePhotoForPublic(picked);
      setPhoto({
        ...prepared,
        previewUrl: `data:${prepared.mime};base64,${prepared.dataBase64}`,
      });
    } catch (err) {
      setPhoto(null);
      setError(err?.message || 'Das Bild konnte nicht vorbereitet werden.');
    } finally {
      setPreparing(false);
    }
  };
  return { photo, setPhoto, preparing, error, setError, pick };
}

export function PhotoPickField({ picker, disabled = false, hint, privacy = PHOTO_PRIVACY_NOTE }) {
  const imageRef = useRef(null);
  const cameraRef = useRef(null);
  return (
    <div className="photo-pick">
      <p className="photo-pick__hint">
        {hint ||
          'Foto aus der Galerie wählen oder mit der Handykamera aufnehmen. Das Bild wird auf dem Gerät auf höchstens 1600 px verkleinert (JPEG).'}
      </p>
      <div className="photo-pick__buttons">
        <button
          type="button"
          className="btn btn--soft btn--sm"
          onClick={() => imageRef.current?.click()}
          disabled={disabled || picker.preparing}
        >
          <ImagePlus size={16} aria-hidden="true" />
          Bild auswählen
        </button>
        <button
          type="button"
          className="btn btn--soft btn--sm"
          onClick={() => cameraRef.current?.click()}
          disabled={disabled || picker.preparing}
        >
          <Camera size={16} aria-hidden="true" />
          Foto aufnehmen
        </button>
      </div>
      <input
        ref={imageRef}
        className="learn-hidden-input"
        type="file"
        accept={PHOTO_ACCEPT}
        onChange={picker.pick}
        tabIndex={-1}
        aria-hidden="true"
      />
      <input
        ref={cameraRef}
        className="learn-hidden-input"
        type="file"
        accept={PHOTO_ACCEPT}
        capture="environment"
        onChange={picker.pick}
        tabIndex={-1}
        aria-hidden="true"
      />
      {picker.preparing ? (
        <p className="learn-quiet" role="status">
          <RefreshCw size={14} className="learn-spin" aria-hidden="true" /> Bild wird verkleinert …
        </p>
      ) : null}
      {picker.photo ? (
        <div className="learn-upload-preview photo-preview">
          <img src={picker.photo.previewUrl} alt="Vorschau des gewählten Fotos" />
          <div>
            <strong>{picker.photo.name}</strong>
            <small>
              {picker.photo.width} × {picker.photo.height} px · {formatFileSize(picker.photo.size)}{' '}
              (verkleinert)
            </small>
          </div>
        </div>
      ) : null}
      {picker.error ? (
        <p className="form-error" role="alert">
          {picker.error}
        </p>
      ) : null}
      <p className="photo-privacy">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>{privacy}</span>
      </p>
    </div>
  );
}

/** Plain German explanation when the AI shortcut is not available right now. */
export function PhotoAiNotice({
  ai,
  quota,
  onOpenSettings,
  onOpenPlans,
  manualText = 'Du kannst alles auch von Hand eintragen.',
}) {
  if (ai.loading) {
    return (
      <p className="learn-quiet" role="status">
        KI-Zugang wird geprüft …
      </p>
    );
  }
  const exhausted = Boolean(quota && quota.remaining <= 0);
  if (ai.offline) {
    return (
      <div className="photo-notice photo-notice--warn" role="note">
        <Info size={16} aria-hidden="true" />
        <p>
          Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. {manualText} Lade
          die Seite neu, um es noch einmal zu versuchen.
        </p>
      </div>
    );
  }
  if (!ai.hasKey) {
    return (
      <div className="photo-notice photo-notice--warn" role="note">
        <Info size={16} aria-hidden="true" />
        <div>
          <p>
            Für die Foto-Erkennung fehlt ein KI-Schlüssel. {manualText} Den Schlüssel trägst du
            in den Einstellungen ein.
          </p>
          {onOpenSettings ? (
            <button type="button" className="btn btn--soft btn--sm" onClick={onOpenSettings}>
              KI in den Einstellungen einrichten
            </button>
          ) : null}
        </div>
      </div>
    );
  }
  if (exhausted) {
    return (
      <div className="photo-notice photo-notice--warn" role="note">
        <Info size={16} aria-hidden="true" />
        <div>
          <p>
            Alle KI-Aktionen für diesen Monat sind aufgebraucht. {manualText} Neue Aktionen gibt
            es im nächsten Monat oder mit Dayclear Pro.
          </p>
          {onOpenPlans ? (
            <button type="button" className="btn btn--soft btn--sm" onClick={onOpenPlans}>
              Dayclear Pro ansehen
            </button>
          ) : null}
        </div>
      </div>
    );
  }
  if (ai.limitReached) {
    return (
      <div className="photo-notice photo-notice--warn" role="note">
        <TriangleAlert size={16} aria-hidden="true" />
        <p>
          Das Monatslimit für KI ist erreicht. {manualText}{' '}
          {onOpenSettings ? (
            <button type="button" className="text-link" onClick={onOpenSettings}>
              Limit in den Einstellungen erhöhen
            </button>
          ) : (
            'Erhöhe es in den Einstellungen.'
          )}
        </p>
      </div>
    );
  }
  return null;
}

/** Error sentence from the AI call plus a clear way back. */
export function PhotoAiError({ message, code, onOpenSettings, onOpenPlans }) {
  if (!message) return null;
  const showSettings = ['missing_key', 'invalid_key'].includes(code) && onOpenSettings;
  const showPlans = code === 'quota_exhausted' && onOpenPlans;
  return (
    <div className="photo-ai-error" role="alert">
      <TriangleAlert size={16} aria-hidden="true" />
      <div>
        <p>{message}</p>
        {showSettings ? (
          <button type="button" className="btn btn--soft btn--sm" onClick={onOpenSettings}>
            Zu den KI-Einstellungen
          </button>
        ) : null}
        {showPlans ? (
          <button type="button" className="btn btn--soft btn--sm" onClick={onOpenPlans}>
            Dayclear Pro ansehen
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Small label with an extra "Unklar" chip for flagged cells. */
export function PhotoFieldLabel({ htmlFor, unclear = false, children }) {
  return (
    <label htmlFor={htmlFor} className={`photo-cell__label${unclear ? ' is-unclear' : ''}`}>
      <span>{children}</span>
      {unclear ? <span className="photo-cell__flag">Unklar</span> : null}
    </label>
  );
}
