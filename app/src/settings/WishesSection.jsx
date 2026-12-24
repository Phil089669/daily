import { useMemo, useState } from 'react';
import { Lightbulb, Mail, Copy, Trash2 } from 'lucide-react';
import CardHead from '../../../src/components/CardHead.jsx';
import {
  WISH_CATEGORIES,
  WISH_PRIVACY_NOTE,
  WISH_TEXT_MAX,
  addWish,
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

/**
 * Wunschkasten ohne Server: Wunsch schreiben, Kategorie wählen, eigene
 * Wünsche sehen und per Kopieren oder Mail-Entwurf selbst an Phil schicken.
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
    </section>
  );
}
