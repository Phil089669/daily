import { RefreshCw, ScanText, Sparkles } from 'lucide-react';
import { AiCost } from '../../../src/components/AiPlanUi.jsx';
import { batchCostLabel } from '../../../src/lib/fileIntake.js';
import { PhotoAiError } from '../photoUi.jsx';
import MaterialPageEditor from './MaterialPageEditor.jsx';
import { LOCAL_OCR_APPROX_DOWNLOAD } from '../localOcr.js';

/**
 * Recognition area of the material dialog: AI button (preferred with a key),
 * free local button with an honest size notice before the first download,
 * progress, editable page texts with keep/discard per page, and errors.
 */
export default function MaterialRecognitionSection({
  ai,
  quota,
  aiReady,
  hasKey,
  shortfall,
  pendingCount,
  doneFiles,
  texts,
  recognizing,
  recognizingMode,
  readProgress,
  progressText,
  localError,
  aiError,
  localNetwork,
  localOcrStarted,
  canRecognize,
  canRecognizeLocal,
  recognizeLabel,
  localRecognizeLabel,
  onRecognizeAll,
  onRecognizeLocalAll,
  onUpdateText,
  onSetPageIncluded,
  onOpenSettings,
  onOpenPlans,
}) {
  const localBlocked = !localNetwork.ok;

  return (
    <div className="material-recognize">
      {shortfall ? (
        <PhotoAiError
          message={shortfall}
          code="quota_exhausted"
          onOpenSettings={onOpenSettings}
          onOpenPlans={onOpenPlans}
        />
      ) : null}
      {pendingCount > 0 ? (
        <div className="material-recognize__actions">
          {aiReady ? (
            <span className="ai-action-stack ai-action-stack--toolbar">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={onRecognizeAll}
                disabled={!canRecognize}
                data-material-ai-recognize
              >
                {recognizing && recognizingMode === 'ai' ? (
                  <RefreshCw size={15} className="learn-spin" aria-hidden="true" />
                ) : (
                  <Sparkles size={15} aria-hidden="true" />
                )}
                {recognizeLabel}
              </button>
              <span className="photo-batch-cost" role="status">
                {batchCostLabel(pendingCount)}
              </span>
              <AiCost quota={quota} cost={pendingCount} />
            </span>
          ) : null}
          <span className="ai-action-stack ai-action-stack--toolbar">
            <button
              type="button"
              className={`btn btn--sm ${aiReady ? 'btn--ghost' : 'btn--soft'}`}
              onClick={onRecognizeLocalAll}
              disabled={!canRecognizeLocal || localBlocked}
              data-material-local-recognize
            >
              {recognizing && recognizingMode === 'local' ? (
                <RefreshCw size={15} className="learn-spin" aria-hidden="true" />
              ) : (
                <ScanText size={15} aria-hidden="true" />
              )}
              {localRecognizeLabel}
            </button>
            <span className="learn-quiet">
              Lokal auf diesem Gerät · ohne Schlüssel · 0 Aktionen
            </span>
          </span>
        </div>
      ) : null}
      {pendingCount > 0 && !localOcrStarted && !recognizing ? (
        localBlocked ? (
          <p className="learn-quiet photo-local-network" data-local-ocr-network-hint>
            {localNetwork.reason === 'offline'
              ? 'Du bist offline.'
              : localNetwork.reason === 'saveData'
                ? 'Datensparen ist an.'
                : 'Dein Netz ist langsam.'}{' '}
            Für die lokale Erkennung werden einmal {LOCAL_OCR_APPROX_DOWNLOAD} geladen.{' '}
            {localNetwork.reason === 'offline'
              ? 'Verbinde dich mit dem Internet oder nutze die KI-Erkennung.'
              : 'Probiere es in gutem WLAN oder nutze die KI-Erkennung.'}
          </p>
        ) : (
          <p className="learn-quiet photo-local-size" data-local-ocr-size-note>
            Beim ersten lokalen Erkennen werden einmal {LOCAL_OCR_APPROX_DOWNLOAD} geladen (Engine
            und deutsche Sprachdaten). Es bleibt im Browser-Cache; Bilder und Text verlassen das
            Gerät nicht.
          </p>
        )
      ) : null}
      {!hasKey && !ai?.loading ? (
        <p className="learn-quiet" data-local-ocr-hint>
          Die lokale Erkennung liest gedruckten Text direkt auf diesem Gerät – ohne
          Schlüssel und ohne Aktion. Mit KI-Schlüssel ist sie bei Handschrift, Formeln
          und schlechten Fotos genauer.
        </p>
      ) : null}
      {recognizing ? (
        <p className="learn-quiet photo-read-progress" role="status">
          <RefreshCw size={14} className="learn-spin" aria-hidden="true" />
          <span>{progressText || 'Text wird gelesen …'}</span>
        </p>
      ) : null}
      {doneFiles.length > 0 ? (
        <div className="photo-texts" aria-label="Erkannter Text">
          {doneFiles.map((file) => {
            const result = texts[file.id];
            const includedChars = result.pageTexts
              .filter((entry) => entry.included !== false)
              .reduce((sum, entry) => sum + (entry.text?.length || 0), 0);
            return (
              <div
                key={file.id}
                className="material-recognize__preview photo-text-preview"
                data-material-text-editor={file.id}
              >
                <strong>
                  {file.name} · Erkannter Text ({includedChars.toLocaleString('de-DE')} Zeichen)
                </strong>
                <p className="photo-text-origin">
                  {result.source === 'local'
                    ? 'Lokal auf diesem Gerät erkannt. Prüfe den Text und korrigiere Fehler, bevor du speicherst.'
                    : 'Mit KI erkannt. Prüfe den Text und korrigiere Fehler, bevor du speicherst.'}
                </p>
                {result.source === 'local' ? (
                  <p className="learn-quiet photo-math-note" data-local-ocr-math-note>
                    Typische Mathe-Zeichen (², ≥, ·, Brüche, %) werden automatisch geglättet. Prüfe
                    sie trotzdem.
                  </p>
                ) : null}
                {result.pageTexts.map((entry, index) => (
                  <MaterialPageEditor
                    key={index}
                    file={file}
                    pageIndex={index}
                    entry={entry}
                    onUpdateText={onUpdateText}
                    onSetIncluded={onSetPageIncluded}
                  />
                ))}
                <small>
                  Bearbeite den Text und übernimm oder verwirf jede Seite einzeln. Übernommene
                  Seiten werden so mit dem Material gespeichert; Speichern kostet keine Aktion.
                </small>
              </div>
            );
          })}
        </div>
      ) : null}
      {pendingCount === 0 && doneFiles.length > 0 ? (
        <p className="learn-quiet" role="status">
          Alle Texte erkannt. Prüfe und ergänze den Text oben und speichere dann. Speichern
          kostet keine Aktion.
        </p>
      ) : null}
      {pendingCount > 0 && aiReady && !recognizing ? (
        <p className="learn-quiet">
          KI-Text-Erkennung: 1 Aktion pro Datei. Lokal erkennen und Speichern kosten keine
          Aktion.
        </p>
      ) : null}
      <PhotoAiError
        message={localError?.message}
        code={localError?.code}
        onOpenSettings={onOpenSettings}
        onOpenPlans={onOpenPlans}
      />
      <PhotoAiError
        message={aiError?.message}
        code={aiError?.code}
        onOpenSettings={onOpenSettings}
        onOpenPlans={onOpenPlans}
      />
    </div>
  );
}
