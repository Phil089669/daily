import './css/lazy.css';
import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Layers,
  ListTodo,
  Search,
} from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { formatShortDate, relativeDayLabel } from '../../src/lib/dates.js';
import { PRIORITY_LABELS } from '../../src/lib/format.js';
import { searchDayclear } from './globalSearch.js';

function taskMeta(task, today) {
  const parts = [];
  if (task.done) {
    parts.push('Erledigt');
  } else if (task.dueDate) {
    parts.push(relativeDayLabel(task.dueDate, today) || formatShortDate(task.dueDate));
  }
  if (task.priority === 'high' || task.priority === 'medium') {
    parts.push(`Priorität ${PRIORITY_LABELS[task.priority] || task.priority}`);
  }
  if (task.subject) parts.push(task.subject);
  return parts.join(' · ');
}

function ResultButton({ item, onOpen }) {
  return (
    <button type="button" className="dc-search-result" onClick={onOpen}>
      <span className="dc-search-result__body">
        <strong className="dc-search-result__title" title={item.title}>
          {item.title}
        </strong>
        {item.meta ? <span className="dc-search-result__meta">{item.meta}</span> : null}
        {item.text ? (
          <span className="dc-search-result__text" title={item.text}>
            {item.text}
          </span>
        ) : null}
      </span>
      <ArrowRight size={15} aria-hidden="true" className="dc-search-result__arrow" />
    </button>
  );
}

function ResultGroup({ id, icon: Icon, title, total, items, emptyText, onOpen }) {
  return (
    <section className="dc-search__group" aria-labelledby={`dc-search-${id}`}>
      <h3 id={`dc-search-${id}`} className="dc-search__group-title">
        <Icon size={15} aria-hidden="true" />
        <span>{title}</span>
        <span className="dc-search__group-count">{total}</span>
      </h3>
      {items.length > 0 ? (
        <div className="dc-search__results">
          {items.map((item) => (
            <ResultButton key={item.id} item={item} onOpen={() => onOpen(item)} />
          ))}
          {total > items.length ? (
            <p className="dc-search__more">und {total - items.length} weitere</p>
          ) : null}
        </div>
      ) : (
        <p className="dc-search__quiet">{emptyText}</p>
      )}
    </section>
  );
}

/**
 * Public overlay search: tasks, flashcards and the offline topic packages.
 * Results are links into the existing module views; no new storage or network.
 */
export default function SearchModal({
  state,
  today,
  selectedModules = [],
  onNavigate,
  onClose,
}) {
  const [query, setQuery] = useState('');
  const results = useMemo(
    () => searchDayclear(state, query, { modules: selectedModules, limit: 4 }),
    [state, query, selectedModules],
  );

  const scopes = [
    selectedModules.includes('tasks') ? 'Aufgaben' : '',
    selectedModules.includes('cards') ? 'Karteikarten' : '',
    selectedModules.includes('topics') ? 'Themenpakete' : '',
  ].filter(Boolean);
  const hasScope = scopes.length > 0;

  const openResult = (view) => {
    onClose?.();
    onNavigate?.(view);
  };

  return (
    <Modal
      title="Suche"
      subtitle="Aufgaben, Karteikarten und Themenpakete durchsuchen."
      onClose={onClose}
      size="md"
    >
      <div className="dc-search" data-global-search>
        <div className="field dc-search__field">
          <label htmlFor="global-search-input">Suchbegriff</label>
          <div className="dc-search__input-wrap">
            <Search size={17} aria-hidden="true" />
            <input
              id="global-search-input"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Was suchst du? z. B. Pythagoras"
              maxLength={120}
              autoComplete="off"
              enterKeyHint="search"
              data-autofocus
            />
          </div>
        </div>

        {!hasScope ? (
          <p className="dc-search__quiet" role="status">
            Aktiviere Aufgaben, Karten oder Themenpakete, dann kannst du sie hier durchsuchen.
          </p>
        ) : (
          <p className="dc-search__hint" role="status" data-search-status>
            {query.trim().length >= 2
              ? `${results.totals.all} ${results.totals.all === 1 ? 'Treffer' : 'Treffer'} für „${results.query}“`
              : `Durchsucht: ${scopes.join(', ')}. Mindestens 2 Zeichen eingeben.`}
          </p>
        )}

        {hasScope && results.active && results.totals.all === 0 ? (
          <p className="dc-search__quiet" role="status">
            Keine Treffer für „{results.query}“. Prüfe die Schreibweise oder suche nach einem Fach.
          </p>
        ) : null}

        {hasScope && results.active && results.totals.all > 0 ? (
          <div className="dc-search__groups">
            {selectedModules.includes('tasks') ? (
              <ResultGroup
                id="tasks"
                icon={ListTodo}
                title="Aufgaben"
                total={results.totals.tasks}
                items={results.tasks.map((task) => ({
                  id: task.id,
                  title: task.title,
                  meta: taskMeta(task, today),
                }))}
                emptyText="Keine passende Aufgabe."
                onOpen={() => openResult('tasks')}
              />
            ) : null}
            {selectedModules.includes('cards') ? (
              <ResultGroup
                id="cards"
                icon={Layers}
                title="Karteikarten"
                total={results.totals.cards}
                items={results.cards.map((card) => ({
                  id: card.id,
                  title: card.front,
                  meta: card.subjectName || 'Ohne Fach',
                  text: card.back,
                }))}
                emptyText="Keine passende Karteikarte."
                onOpen={() => openResult('cards')}
              />
            ) : null}
            {selectedModules.includes('topics') ? (
              <ResultGroup
                id="topics"
                icon={BookOpenCheck}
                title="Themenpakete"
                total={results.totals.packages}
                items={results.packages.map((entry) => ({
                  id: entry.id,
                  title: entry.title,
                  meta:
                    entry.kind === 'package'
                      ? `${entry.subject} · Themenpaket`
                      : `${entry.subject} · Thema im Themenpaket`,
                  text: entry.description,
                }))}
                emptyText="Kein passendes Thema."
                onOpen={() => openResult('topics')}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
