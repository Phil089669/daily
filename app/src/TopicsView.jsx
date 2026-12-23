import { useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  Layers,
} from 'lucide-react';
import CardHead from '../../src/components/CardHead.jsx';
import { normalizeLearning } from '../../src/lib/learning.js';
import {
  TOPIC_PACKAGES,
  mergePackageTopics,
  packageTopicStatus,
} from '../../src/lib/topicPackages.js';

function packageId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function findSubjectForPackage(learning, pkg) {
  const names = [pkg.subject, ...(Array.isArray(pkg.aliases) ? pkg.aliases : [])]
    .map((name) => String(name || '').trim().toLowerCase())
    .filter(Boolean);
  return (
    learning.subjects.find((subject) =>
      names.includes(String(subject.name || '').trim().toLowerCase()),
    ) || null
  );
}

export default function TopicsView({ state, today, mutate, onNavigate, canTrain = true }) {
  const learning = normalizeLearning(state?.learning);
  const [feedback, setFeedback] = useState('');
  const trainerTopics = learning.trainerTopics || [];

  const adoptPackage = (pkg) => {
    const subject = findSubjectForPackage(learning, pkg);
    if (!subject) {
      setFeedback(
        `Lege zuerst das Fach „${pkg.subject}“ im Lernbereich an, dann kannst du die Themen übernehmen.`,
      );
      return;
    }
    const result = mergePackageTopics(trainerTopics, subject.id, pkg, {
      now: new Date().toISOString(),
      makeId: packageId,
    });
    if (result.addedCount === 0) {
      setFeedback(
        `Alle ${result.skippedCount} Themen aus „${pkg.subject}“ sind bereits im Prüfungstrainer.`,
      );
      return;
    }
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: { ...current, trainerTopics: result.topics },
      };
    });
    setFeedback(
      `${result.addedCount} ${result.addedCount === 1 ? 'Thema' : 'Themen'} aus „${pkg.subject}“ in den Prüfungstrainer übernommen${
        result.skippedCount > 0 ? `, ${result.skippedCount} waren schon vorhanden` : ''
      }.`,
    );
  };

  return (
    <div className="view topics-view">
      <section className="settings-hero glass" aria-labelledby="topics-title">
        <div className="settings-hero__copy">
          <span className="pill pill--accent">
            <BookOpenCheck size={13} aria-hidden="true" />
            Themenpakete
          </span>
          <h2 id="topics-title">Fertige Themenlisten für deine Fächer.</h2>
          <p>
            Stöbere in typischen Themen für die Klassen 9 und 10 und übernimm sie mit einem
            Klick in deinen Prüfungstrainer – offline und ohne Konto.
          </p>
        </div>
        <span className="icon-tile tone-violet settings-hero__icon" aria-hidden="true">
          <BookOpenCheck size={22} />
        </span>
      </section>

      {feedback ? (
        <p className="settings-permission-note" role="status">
          {feedback}
        </p>
      ) : null}

      <section className="topics-intro card glass" aria-labelledby="topics-intro-title">
        <CardHead
          icon={Layers}
          tone="blue"
          titleId="topics-intro-title"
          title={`${TOPIC_PACKAGES.length} Themenpakete`}
          subtitle={`${learning.subjects.length} ${learning.subjects.length === 1 ? 'Fach' : 'Fächer'} angelegt.`}
        />
        {!canTrain ? (
          <p className="topics-note">
            Aktiviere den Prüfungstrainer unter „Meine Bereiche“, um Themen direkt zu übernehmen.
            Die Listen kannst du dir trotzdem ansehen.
          </p>
        ) : null}
        {canTrain && learning.subjects.length === 0 ? (
          <p className="topics-note">
            Noch keine Fächer angelegt. Lege zuerst ein Fach an, dann kannst du Themenpakete in
            den Prüfungstrainer übernehmen.{' '}
            <button
              type="button"
              className="text-link"
              onClick={() => onNavigate?.('learn', 'subjects')}
            >
              Erstes Fach anlegen
            </button>
          </p>
        ) : null}
      </section>

      <div className="topics-grid">
        {TOPIC_PACKAGES.map((pkg) => {
          const subject = findSubjectForPackage(learning, pkg);
          const status = subject
            ? packageTopicStatus(trainerTopics, subject.id, pkg)
            : { total: pkg.topics.length, present: 0, missing: pkg.topics.length };
          const already = status.present;
          const complete = status.total > 0 && status.missing === 0;
          return (
            <details key={pkg.id} name="dc-topic-packages" className="card glass topic-package" data-topic-package={pkg.id}>
              <summary className="topic-package__summary">
                <span className="icon-tile icon-tile--sm tone-blue" aria-hidden="true">
                  <BookOpenCheck size={16} />
                </span>
                <span className="topic-package__copy">
                  <strong>{pkg.subject}</strong>
                  <small>
                    {pkg.topics.length} {pkg.topics.length === 1 ? 'Thema' : 'Themen'}
                    {subject
                      ? ` · Fach angelegt${already ? ` · ${already} von ${status.total} im Trainer` : ''}`
                      : ' · Fach noch nicht angelegt'}
                  </small>
                </span>
                <span className="topic-package__toggle" aria-hidden="true">
                  +
                </span>
              </summary>
              <div className="topic-package__body">
                <ul className="topic-list">
                  {pkg.topics.map((topic) => (
                    <li key={topic.id}>
                      <strong>{topic.title}</strong>
                      {topic.description ? <p>{topic.description}</p> : null}
                    </li>
                  ))}
                </ul>
                {!subject ? (
                  <div className="topic-package__actions">
                    <p className="topics-note">
                      {canTrain ? (
                        <>
                          Fach „{pkg.subject}“ fehlt noch. Lege es zuerst im Lernbereich an, dann
                          kannst du die Themen übernehmen.{' '}
                          {onNavigate ? (
                            <button
                              type="button"
                              className="text-link"
                              onClick={() => onNavigate('learn', 'subjects')}
                            >
                              Fach anlegen
                            </button>
                          ) : null}
                        </>
                      ) : (
                        <>Fach „{pkg.subject}“ fehlt noch – aktiviere ein Lernmodul unter „Meine Bereiche“.</>
                      )}
                    </p>
                  </div>
                ) : canTrain ? (
                  <div className="topic-package__actions">
                    <button
                      type="button"
                      className={`btn btn--sm ${complete ? 'btn--soft' : 'btn--primary'}`}
                      disabled={complete}
                      onClick={() => adoptPackage(pkg)}
                    >
                      {complete ? (
                        <Check size={15} aria-hidden="true" />
                      ) : (
                        <ArrowRight size={15} aria-hidden="true" />
                      )}
                      {complete
                        ? 'Alle Themen im Trainer'
                        : 'Themen in Prüfungstrainer übernehmen'}
                    </button>
                  </div>
                ) : null}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}
