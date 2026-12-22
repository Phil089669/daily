import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLearning } from '../../src/lib/learning.js';
import { trainerTopicSourceLabel } from '../../src/lib/trainer.js';
import {
  TOPIC_PACKAGES,
  findTopicPackage,
  mergePackageTopics,
  subjectPackageKey,
} from '../../src/lib/topicPackages.js';

test('Themenpakete: alle üblichen Fächer der 10. Klasse sind offline vorhanden', () => {
  const expected = [
    'Mathematik',
    'Deutsch',
    'Englisch',
    'Physik',
    'Chemie',
    'Biologie',
    'Geschichte',
    'Politik',
    'Erdkunde',
    'Informatik',
  ];
  for (const name of expected) {
    const pkg = findTopicPackage(name);
    assert.ok(pkg, `package for ${name}`);
    assert.ok(pkg.topics.length >= 6, `${name} has enough topics`);
  }
  // Common aliases from profiles and school names.
  assert.equal(findTopicPackage('Mathe').id, 'mathematik');
  assert.equal(findTopicPackage('Politik/Wirtschaft').id, 'politik');
  assert.equal(findTopicPackage('politik und wirtschaft').id, 'politik');
  assert.equal(findTopicPackage('Geografie').id, 'erdkunde');
  assert.equal(findTopicPackage('Französisch').id, 'franzoesisch');
  assert.equal(findTopicPackage('Franzoesisch').id, 'franzoesisch');
  assert.equal(findTopicPackage('Wirtschaft und Recht').id, 'wirtschaft');
  assert.equal(findTopicPackage('Evangelische Religion').id, 'religion');
  assert.equal(findTopicPackage('Bildende Kunst').id, 'kunst');
  assert.equal(findTopicPackage('Chemie!!').id, 'chemie');
  assert.equal(findTopicPackage(''), null);
  assert.equal(findTopicPackage('Unbekanntes Fach'), null);
  assert.equal(findTopicPackage(null), null);
  assert.equal(subjectPackageKey('Politik & Wirtschaft'), 'politikwirtschaft');
});

test('Themenpakete: Inhalte sind sauber, eindeutig und kindgerecht beschrieben', () => {
  const ids = new Set();
  for (const pkg of TOPIC_PACKAGES) {
    assert.ok(!ids.has(pkg.id), `doppelte Paket-ID ${pkg.id}`);
    ids.add(pkg.id);
    assert.ok(pkg.subject.length > 2);
    assert.ok(pkg.topics.length >= 5, `${pkg.subject} has topics`);
    const titles = new Set();
    for (const topic of pkg.topics) {
      assert.ok(topic.id && topic.id.length > 2);
      assert.ok(topic.title.length >= 4 && topic.title.length <= 90, topic.title);
      const key = topic.title.toLowerCase();
      assert.ok(!titles.has(key), `doppeltes Thema ${topic.title} in ${pkg.subject}`);
      titles.add(key);
      assert.ok(
        topic.description.length >= 50 && topic.description.length <= 220,
        `Beschreibung ${topic.title}: ${topic.description.length}`,
      );
      assert.match(topic.description, /[.!?]$/);
    }
    // Each topic id is unique inside its package.
    assert.equal(new Set(pkg.topics.map((topic) => topic.id)).size, pkg.topics.length);
  }

  const math = findTopicPackage('Mathematik');
  const mathTitles = math.topics.map((topic) => topic.title);
  for (const wanted of [
    'Terme und Gleichungen',
    'Lineare Funktionen',
    'Satz des Pythagoras',
    'Prozent- und Zinsrechnung',
    'Flächen und Körper',
    'Wahrscheinlichkeit',
  ]) {
    assert.ok(mathTitles.includes(wanted), `Mathe enthält ${wanted}`);
  }
  assert.ok(findTopicPackage('Deutsch').topics.some((topic) => /Erörtern/.test(topic.title)));
  assert.ok(findTopicPackage('Englisch').topics.some((topic) => /Tenses/.test(topic.title)));
});

test('Themenpakete: Übernahme ergänzt nur neue Themen und lässt eigene unberührt', () => {
  const pkg = findTopicPackage('Mathematik');
  const existing = [
    { id: 'own-1', subjectId: 's-math', title: 'Mein eigenes Thema', source: 'manual' },
    { id: 'own-2', subjectId: 's-math', title: '  terme und   gleichungen ', source: 'note' },
    { id: 'own-3', subjectId: 's-de', title: 'Lineare Funktionen', source: 'manual' },
  ];
  let counter = 0;
  const makeId = () => `new-${(counter += 1)}`;
  const first = mergePackageTopics(existing, 's-math', pkg, {
    now: '2026-12-22T10:00:00.000Z',
    makeId,
  });
  assert.equal(first.addedCount, pkg.topics.length - 1);
  assert.equal(first.skippedCount, 1);
  assert.equal(first.added.includes('Terme und Gleichungen'), false, 'case-insensitive vorhanden');
  assert.equal(first.added.includes('Lineare Funktionen'), true);
  assert.equal(first.topics.length, existing.length + first.addedCount);
  // Own topics are kept first and unchanged.
  assert.deepEqual(first.topics.slice(0, 3), existing);
  // Other subjects are untouched.
  assert.equal(first.topics.find((topic) => topic.id === 'own-3').title, 'Lineare Funktionen');
  // New topics carry the package source.
  const imported = first.topics.filter((topic) => topic.source === 'package');
  assert.equal(imported.length, first.addedCount);
  assert.equal(imported.every((topic) => topic.subjectId === 's-math'), true);
  assert.equal(imported.every((topic) => topic.createdAt === '2026-12-22T10:00:00.000Z'), true);
  assert.equal(new Set(first.topics.map((topic) => topic.id)).size, first.topics.length);

  // A second click adds nothing and creates no duplicates.
  const second = mergePackageTopics(first.topics, 's-math', pkg, { makeId });
  assert.equal(second.addedCount, 0);
  assert.equal(second.skippedCount, pkg.topics.length);
  assert.deepEqual(second.topics, first.topics);

  // normalizeLearning keeps the package source and dedupes titles.
  const learning = normalizeLearning({
    subjects: [{ id: 's-math', name: 'Mathematik' }],
    trainerTopics: [
      ...first.topics.filter((topic) => topic.subjectId === 's-math'),
      { id: 'dup', subjectId: 's-math', title: 'lineare funktionen', source: 'package' },
    ],
  });
  assert.equal(learning.trainerTopics.some((topic) => topic.source === 'package'), true);
  assert.equal(
    learning.trainerTopics.filter((topic) => topic.title.toLowerCase() === 'lineare funktionen').length,
    1,
  );
  assert.equal(trainerTopicSourceLabel('package'), 'Themenpaket');

  // Unknown subject or empty input stays safe.
  const none = mergePackageTopics(undefined, '', null);
  assert.deepEqual(none, { topics: [], added: [], skipped: 0, addedCount: 0, skippedCount: 0 });
});

test('Themenpakete: auch viele Fächer gleichzeitig bleiben vollständig erhalten', () => {
  const subjects = TOPIC_PACKAGES.map((pkg, index) => ({ id: `s-${index}`, name: pkg.subject }));
  const trainerTopics = [];
  TOPIC_PACKAGES.forEach((pkg, index) => {
    pkg.topics.forEach((topic, topicIndex) => {
      trainerTopics.push({
        id: `t-${index}-${topicIndex}`,
        subjectId: `s-${index}`,
        title: topic.title,
        source: 'package',
      });
    });
  });
  const learning = normalizeLearning({ subjects, trainerTopics });
  const expected = TOPIC_PACKAGES.reduce((sum, pkg) => sum + pkg.topics.length, 0);
  assert.ok(expected > 80, 'Profil mit vielen Fächern liegt über der alten Grenze');
  assert.equal(learning.trainerTopics.length, expected);
  TOPIC_PACKAGES.forEach((pkg, index) => {
    const kept = learning.trainerTopics
      .filter((topic) => topic.subjectId === `s-${index}`)
      .map((topic) => topic.title);
    assert.deepEqual(kept, pkg.topics.map((topic) => topic.title));
  });
});
