import { Info, RotateCcw } from 'lucide-react';
import { libraryKindLabel } from '../../lib/library.js';

function dayMonthLabel(value) {
  const date = new Date(value || '');
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' }).format(date);
}

/** Offer shown before every AI generation when a matching saved result exists. */
export default function ReuseOffer({ artifact, onUse, busy = false }) {
  if (!artifact) return null;
  const label = libraryKindLabel(artifact.kind);
  const article = artifact.kind === 'mock' ? 'eine' : 'ein';
  const date = dayMonthLabel(artifact.createdAt || artifact.updatedAt);
  return (
    <div className="learn-reuse-offer" role="note">
      <Info size={17} aria-hidden="true" />
      <div className="learn-reuse-offer__body">
        <p>
          Du hast dazu schon {article} {label}
          {date ? ` vom ${date}` : '.'} Nochmal nutzen oder neu erstellen?
        </p>
        <button
          type="button"
          className="btn btn--soft btn--sm"
          onClick={() => onUse(artifact)}
          disabled={busy}
        >
          <RotateCcw size={15} aria-hidden="true" />
          Nochmal nutzen
        </button>
      </div>
    </div>
  );
}
