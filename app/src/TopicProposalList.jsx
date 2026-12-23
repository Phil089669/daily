import { useId } from 'react';
import { Check } from 'lucide-react';
import { TOPIC_TITLE_MAX } from './topicList.js';

/**
 * Shared editable topic suggestion list: every item has a check button and an
 * editable title. Used for the subject topic list and for material topics that
 * become flashcards and a quiz. Nothing is saved by this component itself.
 */
export default function TopicProposalList({
  items = [],
  onToggle,
  onRename,
  label = 'Themenvorschlag',
  idPrefix = 'topic-proposal',
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <ul className="topic-proposal__list" aria-label={label} data-topic-proposal-list>
      {items.map((item, index) => (
        <li
          key={item.id}
          className={`topic-proposal__item${item.checked ? '' : ' is-unchecked'}`}
          data-topic-proposal-item
          data-topic-proposal-checked={item.checked ? 'true' : 'false'}
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={item.checked}
            className="topic-proposal__check"
            aria-label={`„${item.title || `Vorschlag ${index + 1}`}“ ${
              item.checked ? 'abwählen' : 'auswählen'
            }`}
            onClick={() => onToggle?.(item.id)}
            data-topic-proposal-toggle
          >
            <span className="topic-proposal__box" aria-hidden="true">
              {item.checked ? <Check size={15} /> : null}
            </span>
          </button>
          <input
            id={`${uid}-${idPrefix}-${item.id}`}
            type="text"
            className="topic-proposal__title"
            value={item.title}
            maxLength={TOPIC_TITLE_MAX}
            onChange={(event) => onRename?.(item.id, event.target.value)}
            aria-label={`Vorschlag ${index + 1}: Thema`}
            autoComplete="off"
          />
        </li>
      ))}
    </ul>
  );
}
