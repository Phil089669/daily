import './css/lazy.css';
import { useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  Layers,
} from 'lucide-react';
import CardHead from '../../src/components/CardHead.jsx';
import Modal from '../../src/components/Modal.jsx';
import { normalizeLearning } from '../../src/lib/learning.js';
import {
  TOPIC_PACKAGES,
  mergePackageTopics,
  packageTopicStatus,
} from '../../src/lib/topicPackages.js';

const VISIBLE_PACKAGES = 4;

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
  const [openPackageId, setOpenPackageId] = useState('');
  const trainerTopics = learning.trainerTopics || [];
  const visiblePackages = TOPIC_PACKAGES.slice(0, VISIBLE_PACKAGES);
  const morePackages = TOPIC_PACKAGES.slice(VISIBLE_PACKAGES);
  const openPackage = TOPIC_PACKAGES.find((pkg) => pkg.id === openPackageId) || null;
  const openSubject = openPackage ? findSubjectForPackage(learning, openPackage) : null;
  const openStatus =
    openPackage && openSubject
      ? packageTopicStatus(trainerTopics, openSubject.id, openPackage)
      : null;
  const openComplete = Boolean(openStatus && openStatus.total > 0 && openStatus.missing === 0);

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
        result.skippedCount > 0
          ? `, ${result.skippedCount} ${result.skippedCount === 1 ? 'war' : 'waren'} schon vorhanden`
          : ''
      }.`,
    );
  };

  const renderPackage = (pkg) => {
    const subject = findSubjectForPackage(learning, pkg);
    const status = subject
      ? packageTopicStatus(trainerTopics, subject.id, pkg)
      : { total: pkg.topics.length, present: 0, missing: pkg.topics.length };
    const already = status.present;
    return (
      <article
        key={pkg.id}
        className="card glass topic-package"
        data-topic-package={pkg.id}
      >
        <button
          type="button"
          className="topic-package__summary topic-package__button"
          data-topic-package-open={pkg.id}
          onClick={() => setOpenPackageId(pkg.id)}
          aria-haspopup="dialog"
        >
          <span className="icon-tile icon-tile--sm tone-blue" aria-hidden="true">
            <BookOpenCheck size={16} />
          </span>
          <span className="topic-package__copy">
            <strong title={pkg.subject}>{pkg.subject}</strong>
            <small>
              {pkg.topics.length} {pkg.topics.length === 1 ? 'Thema' : 'Themen'}
              {subject
                ? ` · Fach angelegt · ${already} von ${status.total} im Trainer`
                : ' · Fach noch nicht angelegt'}
            </small>
          </span>
          <span className="topic-package__toggle" aria-hidden="true">
            +
          </span>
        </button>
      </article>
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
        {visiblePackages.map(renderPackage)}
      </div>

      {morePackages.length > 0 ? (
        <details className="topics-more glass" data-topics-more>
          <summary>
            <span className="topics-more__copy">
              <strong>Weitere {morePackages.length} Themenpakete</strong>
              <small>Alle Fächer von Französisch bis Wirtschaft ausklappen</small>
            </span>
            <span className="topic-package__toggle" aria-hidden="true">
              +
            </span>
          </summary>
          <div className="topics-grid topics-grid--more">
            {morePackages.map(renderPackage)}
          </div>
        </details>
      ) : null}

      {openPackage ? (
        <Modal
          title={`Themenpaket ${openPackage.subject}`}
          subtitle={`${openPackage.topics.length} ${openPackage.topics.length === 1 ? 'Thema' : 'Themen'} · ${
            openSubject
              ? `Fach angelegt · ${openStatus.present} von ${openStatus.total} im Trainer`
              : 'Fach noch nicht angelegt'
          }`}
          onClose={() => setOpenPackageId('')}
          size="md"
        >
          <div className="topic-package__body dc-topic-modal" data-topic-package-modal={openPackage.id}>
            <ul className="topic-list">
              {openPackage.topics.map((topic) => (
                <li key={topic.id}>
                  <strong title={topic.title}>{topic.title}</strong>
                  {topic.description ? <p>{topic.description}</p> : null}
                </li>
              ))}
            </ul>
            {openComplete ? (
              <p className="topics-note">
                Alle Themen aus diesem Paket stehen schon in deinem Prüfungstrainer.
              </p>
            ) : null}
            {!openSubject ? (
              <div className="topic-package__actions">
                <p className="topics-note">
                  {canTrain ? (
                    <>
                      Fach „{openPackage.subject}“ fehlt noch. Lege es zuerst im Lernbereich an,
                      dann kannst du die Themen übernehmen.{' '}
                      {onNavigate ? (
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => {
                            setOpenPackageId('');
                            onNavigate('learn', 'subjects');
                          }}
                        >
                          Fach anlegen
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <>Fach „{openPackage.subject}“ fehlt noch – aktiviere ein Lernmodul unter „Meine Bereiche“.</>
                  )}
                </p>
              </div>
            ) : canTrain ? (
              <div className="topic-package__actions">
                <button
                  type="button"
                  className={`btn btn--sm ${openComplete ? 'btn--soft' : 'btn--primary'}`}
                  disabled={openComplete}
                  onClick={() => {
                    adoptPackage(openPackage);
                    setOpenPackageId('');
                  }}
                >
                  {openComplete ? (
                    <Check size={15} aria-hidden="true" />
                  ) : (
                    <ArrowRight size={15} aria-hidden="true" />
                  )}
                  {openComplete
                    ? 'Alle Themen im Trainer'
                    : 'Themen in Prüfungstrainer übernehmen'}
                </button>
              </div>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
