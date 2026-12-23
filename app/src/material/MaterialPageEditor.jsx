import { MAX_TEXT } from './texts.js';

/**
 * One recognized page: editable text before saving, plus two clear actions
 * to keep or discard just this page. Discarded pages are neither uploaded
 * nor saved.
 */
export default function MaterialPageEditor({
  file,
  pageIndex,
  entry,
  onUpdateText,
  onSetIncluded,
}) {
  const pageCount = file.pages.length;
  const pageNumber = pageIndex + 1;
  const pageLabel = pageCount > 1 ? ` Seite ${pageNumber}` : '';
  const discarded = entry.included === false;

  return (
    <div
      className={`photo-text-page${discarded ? ' is-discarded' : ''}`}
      data-material-page={pageNumber}
      data-material-page-state={discarded ? 'discarded' : 'included'}
    >
      <div className="photo-text-page__head">
        <b>
          {pageCount > 1 ? `Seite ${pageNumber} von ${pageCount}` : 'Seite 1'}
        </b>
        <div
          className="photo-text-page__actions"
          role="group"
          aria-label={`Seite ${pageNumber}${pageCount > 1 ? ` von ${pageCount}` : ''}`}
        >
          <button
            type="button"
            className={`btn btn--sm ${discarded ? 'btn--ghost' : 'btn--soft'}`}
            aria-pressed={!discarded}
            onClick={() => onSetIncluded(file.id, pageIndex, true)}
            data-material-page-accept
          >
            Seite übernehmen
          </button>
          <button
            type="button"
            className={`btn btn--sm ${discarded ? 'btn--soft' : 'btn--ghost'}`}
            aria-pressed={discarded}
            onClick={() => onSetIncluded(file.id, pageIndex, false)}
            data-material-page-discard
          >
            Seite verwerfen
          </button>
        </div>
      </div>
      {discarded ? (
        <p className="photo-text-discarded" role="status">
          Seite verworfen – wird nicht gespeichert. Du kannst sie jederzeit wieder übernehmen.
        </p>
      ) : (
        <textarea
          className="photo-text-editor"
          value={entry.text}
          rows={pageCount > 1 ? 4 : 6}
          maxLength={MAX_TEXT}
          aria-label={`Erkannter Text ${file.name}${pageLabel}`}
          placeholder="Kein Text erkannt. Du kannst hier etwas eintragen oder das Bild ohne Text speichern."
          onChange={(event) => onUpdateText(file.id, pageIndex, event.target.value)}
        />
      )}
    </div>
  );
}
