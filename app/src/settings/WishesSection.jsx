import { useMemo, useState } from 'react';
import { Lightbulb, Mail, Copy, Trash2, Download } from 'lucide-react';
import CardHead from '../../../src/components/CardHead.jsx';
import {
  WISH_CATEGORIES,
  WISH_EXPORT_PREFIX,
  WISH_PRIVACY_NOTE,
  WISH_SEND_NOTE,
  WISH_TEXT_MAX,
  addWish,
  buildWishListMailto,
  buildWishListText,
  buildWishMailto,
  formatWishForCopy,
  loadWishes,
  removeWish,
  saveWishes,
  wishCategoryLabel,
} from '../wishes.js';

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback unten: ältere Browser oder verweigerte Zwischenablage.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.className = 'dc-wishes__clipboard';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function downloadWishFile(filename, text) {
  try {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  } catch {
    return false;
  }
}

function exportFileName(now = new Date()) {
  const pad = (part) => String(part).padStart(2, '0');
  return `${WISH_EXPORT_PREFIX}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.txt`;
}

/**
 * Wunschkasten ohne Server: Wunsch schreiben, Kategorie wählen, eigene
 * Wünsche sehen und per Kopieren, Mail-Entwurf oder Export selbst an Phil
 * weitergeben. Es gibt keine hinterlegte Adresse und keinen automatischen Versand.
 */
export default function WishesSection() {
  const [wishes, setWishes] = useState(() => loadWishes());
  const [text, setText] = useState('');
  const [category, setCategory] = useState(WISH_CATEGORIES[0].id);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const remaining = WISH_TEXT_MAX - text.length;
  const formatted = useMemo(
    () => Object.fromEntries(wishes.map((wish) => [wish.id, buildWishMailto(wish)])),
    [wishes],
  );
  const listMail = useMemo(() => buildWishListMailto(wishes), [wishes]);

  const persist = (next) => {
    const saved = saveWishes(next);
    if (!saved) {
      setError(
        'Der Wunsch konnte in diesem Browser nicht gespeichert werden (Speicher voll oder blockiert). Die Liste bleibt wie zuletzt gespeichert.',
      );
      return false;
    }
    setWishes(next);
    return true;
  };

  const submit = (event) => {
    event.preventDefault();
    setNotice('');
    const result = addWish(wishes, { text, category });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError('');
    if (persist(result.wishes)) {
      setText('');
      setNotice('Wunsch gespeichert – nur in diesem Browser auf diesem Gerät.');
    }
  };

  const handleCopy = async (wish) => {
    setError('');
    const ok = await copyText(formatWishForCopy(wish));
    setNotice(
      ok
        ? 'Wunsch kopiert. Du kannst ihn jetzt in einer Mail oder Nachricht an Phil einfügen.'
        : 'Kopieren ging in diesem Browser nicht. Markiere den Text und kopiere ihn von Hand.',
    );
  };

  const handleCopyAll = async () => {
    setError('');
    const ok = await copyText(buildWishListText(wishes));
    setNotice(
      ok
        ? 'Alle Wünsche kopiert. Du kannst die Liste jetzt in einer Mail oder Nachricht an Phil einfügen.'
        : 'Kopieren ging in diesem Browser nicht. Exportiere die Liste als Datei oder markiere den Text von Hand.',
    );
  };

  const handleExport = () => {
    setError('');
    if (!wishes.length) {
      setError('Es sind noch keine Wünsche zum Exportieren gespeichert.');
      return;
    }
    const filename = exportFileName();
    const ok = downloadWishFile(filename, buildWishListText(wishes));
    setNotice(
      ok
        ? `Liste als Datei heruntergeladen: ${filename}. Die Datei bleibt auf deinem Gerät, bis du sie selbst weitergibst.`
        : 'Der Datei-Export ging in diesem Browser nicht. Kopiere die Liste stattdessen.',
    );
  };

  const handleRemove = (wish) => {
    setNotice('');
    setError('');
    if (persist(removeWish(wishes, wish.id))) {
      setNotice('Wunsch entfernt.');
    }
  };

  return (
    <section className="card glass settings-section dc-wishes" aria-labelledby="wishes-title" data-wishes>
      <CardHead
        icon={Lightbulb}
        tone="amber"
        titleId="wishes-title"
        title="Wunschkasten"
        subtitle="Was fehlt dir in Dayclear? Schreib es auf – ohne Konto und ohne Server."
      />
      <p className="settings-note dc-wishes__privacy" data-wishes-privacy>
        {WISH_PRIVACY_NOTE}
      </p>

      <form className="dc-wishes__form" onSubmit={submit} data-wishes-form>
        <label className="dc-wishes__field" htmlFor="wish-text">
          <span>Dein Wunsch</span>
          <textarea
            id="wish-text"
            rows={4}
            maxLength={WISH_TEXT_MAX}
            placeholder="z. B. Eine Wochenübersicht für offene Aufgaben"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              if (error) setError('');
            }}
          />
        </label>
        <div className="dc-wishes__row">
          <label className="dc-wishes__field dc-wishes__field--category" htmlFor="wish-category">
            <span>Kategorie</span>
            <select
              id="wish-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {WISH_CATEGORIES.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <span className="dc-wishes__count" aria-live="polite">
            {remaining} Zeichen frei
          </span>
        </div>
        {error ? (
          <p className="dc-wishes__error" role="alert" data-wishes-error>
            {error}
          </p>
        ) : null}
        <div className="dc-wishes__actions">
          <button type="submit" className="btn btn--primary btn--sm" data-wishes-save>
            Wunsch speichern
          </button>
          {notice ? (
            <p className="dc-wishes__notice" role="status" data-wishes-notice>
              {notice}
            </p>
          ) : null}
        </div>
      </form>

      <div className="dc-wishes__list-head">
        <h3>Meine Wünsche</h3>
        <span>{wishes.length === 1 ? '1 gespeichert' : `${wishes.length} gespeichert`}</span>
      </div>
      {wishes.length === 0 ? (
        <p className="settings-note dc-wishes__empty" data-wishes-empty>
          Noch keine Wünsche gespeichert.
        </p>
      ) : (
        <ul className="dc-wishes__list" data-wishes-list>
          {wishes.map((wish) => (
            <li key={wish.id} className="dc-wishes__item" data-wish-id={wish.id}>
              <div className="dc-wishes__item-head">
                <span className="dc-wishes__category">{wishCategoryLabel(wish.category)}</span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm dc-wishes__remove"
                  onClick={() => handleRemove(wish)}
                  aria-label={`Wunsch entfernen: ${wish.text.slice(0, 40)}`}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Entfernen
                </button>
              </div>
              <p className="dc-wishes__text">{wish.text}</p>
              <div className="dc-wishes__item-actions">
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => handleCopy(wish)}
                  data-wish-copy
                >
                  <Copy size={14} aria-hidden="true" />
                  Kopieren
                </button>
                <a
                  className="btn btn--soft btn--sm"
                  href={formatted[wish.id]}
                  data-wish-mailto
                >
                  <Mail size={14} aria-hidden="true" />
                  Mail-Entwurf
                </a>
              </div>
              <p className="dc-wishes__hint">
                Mail-Entwurf: Die Empfängeradresse trägst du in deinem Mailprogramm selbst ein.
              </p>
            </li>
          ))}
        </ul>
      )}

      {wishes.length > 0 ? (
        <div className="dc-wishes__send" data-wishes-send>
          <h3>Wünsche an Phil weitergeben</h3>
          <p className="dc-wishes__send-text">
            Alles bleibt zuerst auf diesem Gerät. Du entscheidest, ob du die Liste kopierst, als
            Datei exportierst oder einen Mail-Entwurf öffnest.
          </p>
          <div className="dc-wishes__send-actions">
            <a
              className="btn btn--primary btn--sm"
              href={listMail.href}
              data-wishes-mailto-all
            >
              <Mail size={14} aria-hidden="true" />
              Alle als Mail-Entwurf
            </a>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={handleCopyAll}
              data-wishes-copy-all
            >
              <Copy size={14} aria-hidden="true" />
              Alle kopieren
            </button>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={handleExport}
              data-wishes-export
            >
              <Download size={14} aria-hidden="true" />
              Liste exportieren (.txt)
            </button>
          </div>
          {listMail.truncated ? (
            <p className="dc-wishes__hint" data-wishes-mailto-truncated>
              Der Mail-Entwurf ist für diese lange Liste gekürzt. Die vollständige Liste steht in
              der Exportdatei; hänge sie im Mailprogramm an.
            </p>
          ) : null}
          <p className="dc-wishes__hint dc-wishes__recipient" data-wishes-recipient-note>
            {WISH_SEND_NOTE}
          </p>
        </div>
      ) : (
        <p className="settings-note dc-wishes__send-empty">
          Sobald du einen Wunsch gespeichert hast, kannst du ihn hier kopieren, als Datei
          exportieren oder als Mail-Entwurf öffnen.
        </p>
      )}
    </section>
  );
}
