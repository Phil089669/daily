import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

globalThis.__TAGESKLAR_VARIANT__ = 'public';

import {
  SCHREIBTRAINING_CLASS,
  SCHREIBTRAINING_NOTE,
  SCHREIBTRAINING_PRINT_NOTE,
  SCHREIBTRAINING_SORTS,
  schreibtrainingBySubject,
  schreibtrainingSort,
} from '../../app/src/schreibtrainingData.js';
import {
  SCHREIBTRAINING_STORE_KEY,
  WRITING_SECONDS_MAX,
  WRITING_TEXT_MAX,
  buildWritingPrintModel,
  cleanWritingChecklist,
  commitWritingDraft,
  countWords,
  createWritingDraft,
  emptyWritingStore,
  formatWritingTime,
  loadWritingStore,
  normalizeWritingStore,
  saveWritingStore,
  updateWritingDraft,
  writingDraftSummary,
} from '../../app/src/schreibtraining.js';
import { PROBELAUF_EXAMS } from '../../app/src/probelaufData.js';
import { probelaufTasks } from '../../app/src/probelauf.js';
import {
  BANK_CLASSES,
  buildExerciseBank,
  filterExercises,
  validateExerciseBank,
} from '../../app/src/uebungen.js';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const readJson = (relative) => JSON.parse(read(relative));
const T0 = Date.parse('2026-12-25T10:00:00.000Z');

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    raw: map,
  };
}

test('R41: acht Schreibsorten – vier Deutsch und vier Englisch – mit klaren Namen', () => {
  assert.equal(SCHREIBTRAINING_CLASS, 10);
  assert.equal(SCHREIBTRAINING_SORTS.length, 8);
  const expected = {
    'de-erorterung': ['Deutsch', 'Erörterung'],
    'de-textanalyse': ['Deutsch', 'Textanalyse'],
    'de-bericht': ['Deutsch', 'Bericht'],
    'de-beschreibung': ['Deutsch', 'Beschreibung'],
    'en-email': ['Englisch', 'E-Mail'],
    'en-report': ['Englisch', 'Bericht'],
    'en-opinion': ['Englisch', 'Meinungstext'],
    'en-mediation': ['Englisch', 'Mediation'],
  };
  assert.deepEqual(
    SCHREIBTRAINING_SORTS.map((sort) => sort.id),
    Object.keys(expected),
  );
  for (const sort of SCHREIBTRAINING_SORTS) {
    const [fach, sorte] = expected[sort.id];
    assert.equal(sort.fach, fach, `${sort.id}: Fach`);
    assert.equal(sort.sorte, sorte, `${sort.id}: Sorte`);
    assert.equal(sort.sprache, fach === 'Deutsch' ? 'de' : 'en', `${sort.id}: Sprache`);
    assert.ok(sort.titel.length >= 15, `${sort.id}: Titel`);
    assert.ok(sort.kurz.length >= 40, `${sort.id}: Kurzbeschreibung`);
  }
  const grouped = schreibtrainingBySubject();
  assert.equal(grouped.length, 2);
  assert.deepEqual(
    grouped.map((group) => [group.fach, group.sorts.length]),
    [
      ['Deutsch', 4],
      ['Englisch', 4],
    ],
  );
  assert.equal(schreibtrainingSort('de-erorterung').sorte, 'Erörterung');
  assert.equal(schreibtrainingSort('gibt-es-nicht'), null);
  assert.equal(new Set(SCHREIBTRAINING_SORTS.map((sort) => sort.id)).size, 8);
});

test('R41: jede Schreibsorte hat Aufgabe, Material, Aufbau in Schritten, Satzanfänge, Beispieltext und Prüfliste', () => {
  for (const sort of SCHREIBTRAINING_SORTS) {
    assert.ok(sort.aufgabe.length >= 120, `${sort.id}: Aufgabe ist ausführlich`);
    assert.match(sort.aufgabe, /Schreib|Write|Beschreibe|Analysiere|Fasse|Verfasse/, `${sort.id}: Aufgabe ist ein Schreibauftrag`);
    assert.ok(sort.materialTitel && sort.material, `${sort.id}: Material vorhanden`);
    assert.ok(sort.material.length >= 60, `${sort.id}: Material hilft bei der Aufgabe`);
    assert.ok(Number.isInteger(sort.zeitMinuten) && sort.zeitMinuten >= 20 && sort.zeitMinuten <= 180, `${sort.id}: Zeit`);
    assert.ok(sort.wortrahmen.min >= 100 && sort.wortrahmen.max > sort.wortrahmen.min, `${sort.id}: Wortrahmen`);

    // Aufbau: klare Teile und Absätze, nicht nur Stichworte.
    assert.ok(Array.isArray(sort.aufbau) && sort.aufbau.length >= 4, `${sort.id}: Aufbau`);
    const teile = sort.aufbau.map((step) => step.teil);
    assert.ok(teile.includes('Einleitung'), `${sort.id}: Einleitung`);
    assert.ok(teile.includes('Hauptteil'), `${sort.id}: Hauptteil`);
    assert.ok(teile.includes('Schluss'), `${sort.id}: Schluss`);
    assert.ok(sort.aufbau.some((step) => /Absatz 1/.test(step.absatz)), `${sort.id}: Absatz 1`);
    assert.ok(sort.aufbau.some((step) => /Absatz 2/.test(step.absatz)), `${sort.id}: Absatz 2`);
    for (const step of sort.aufbau) {
      assert.ok(step.titel && step.titel.length >= 6, `${sort.id}: Schrittitel`);
      assert.ok(step.inhalt && step.inhalt.length >= 40, `${sort.id}: Inhalt des Schritts`);
      assert.ok(step.tipp && step.tipp.length >= 25, `${sort.id}: Tipp`);
      assert.ok(step.absatz && step.absatz.length >= 3, `${sort.id}: Absatzangabe`);
      assert.ok(step.teil && step.teil.length >= 3, `${sort.id}: Teil`);
      if (step.teil === 'Hauptteil') {
        assert.match(step.absatz, /Absatz \d/, `${sort.id}: Hauptteil nennt den Absatz`);
      }
    }

    // Satzanfänge: nach Teilen gruppiert und in der Sprache der Sorte.
    assert.ok(Array.isArray(sort.satzanfaenge) && sort.satzanfaenge.length >= 2, `${sort.id}: Satzanfänge`);
    const starterCount = sort.satzanfaenge.reduce((sum, group) => sum + group.saetze.length, 0);
    assert.ok(starterCount >= 8, `${sort.id}: hilfreiche Satzanfänge (${starterCount})`);
    for (const group of sort.satzanfaenge) {
      assert.ok(group.teil && group.saetze.length >= 2, `${sort.id}: Gruppe ${group.teil}`);
      for (const sentence of group.saetze) {
        assert.ok(sentence.length >= 8, `${sort.id}: Satzanfang zu kurz: ${sentence}`);
      }
    }

    // Beispieltext: gute Länge, mehrere Absätze, in der Zielsprache, im Wortrahmen.
    assert.ok(sort.beispieltext.length >= 500, `${sort.id}: Beispieltext hat gute Länge`);
    assert.ok(sort.beispieltext.split(/\n{2,}/).length >= 3, `${sort.id}: Beispieltext hat Absätze`);
    const sampleWords = countWords(sort.beispieltext);
    assert.ok(
      sampleWords >= sort.wortrahmen.min && sampleWords <= sort.wortrahmen.max,
      `${sort.id}: Beispieltext ${sampleWords} Wörter im Rahmen ${sort.wortrahmen.min}–${sort.wortrahmen.max}`,
    );
    if (sort.sprache === 'de') {
      assert.match(sort.beispieltext, /\b(der|die|das|und|ich|ist|nicht|mit|ein|eine|den|dem)\b/i, `${sort.id}: Beispieltext Deutsch`);
      assert.ok(!sort.beispieltext.includes('Subject:'), `${sort.id}: kein englischer Betreff`);
    } else {
      assert.match(sort.beispieltext, /\b(the|and|to|my|we|you|is|are|in|of|for|with)\b/i, `${sort.id}: Beispieltext Englisch`);
      assert.match(sort.beispieltext, /Dear|Subject:|Last Friday|Smartphones|Students raise/, `${sort.id}: typischer englischer Text`);
    }

    // Prüfliste: pro Punkt ein Gut- und ein Nicht-gut-Beispiel.
    assert.ok(Array.isArray(sort.pruefliste) && sort.pruefliste.length >= 6, `${sort.id}: Prüfliste`);
    assert.equal(new Set(sort.pruefliste.map((item) => item.id)).size, sort.pruefliste.length, `${sort.id}: eindeutige Prüfpunkte`);
    for (const item of sort.pruefliste) {
      assert.ok(item.punkt.length >= 12, `${sort.id}: Prüfpunkt ${item.id}`);
      assert.ok(item.gut.length >= 18, `${sort.id}: Gut-Beispiel ${item.id}`);
      assert.ok(item.schlecht.length >= 15, `${sort.id}: Nicht-gut-Beispiel ${item.id}`);
      assert.notEqual(item.gut, item.schlecht, `${sort.id}: Beispiele unterscheiden sich (${item.id})`);
      assert.ok(countWords(item.gut) >= 4 && countWords(item.schlecht) >= 4, `${sort.id}: Beispiele sind aussagekräftige Ausschnitte (${item.id})`);
    }
  }
});

test('R41: Ehrlichkeit – die App benotet Stil und Inhalt nicht und nennt keine amtlichen Originalaufgaben', () => {
  assert.match(SCHREIBTRAINING_NOTE, /benotet weder Stil noch Inhalt/);
  assert.match(SCHREIBTRAINING_NOTE, /zählt nur Wörter und Schreibzeit/);
  assert.match(SCHREIBTRAINING_NOTE, /keine amtlichen Vorgaben/);
  assert.match(SCHREIBTRAINING_NOTE, /keine Originalprüfungsaufgaben/);
  assert.match(SCHREIBTRAINING_NOTE, /Keine KI, keine Kosten/);
  assert.match(SCHREIBTRAINING_PRINT_NOTE, /benotet Stil und Inhalt nicht/);
  for (const sort of SCHREIBTRAINING_SORTS) {
    assert.ok(!('note' in sort) && !('punkte' in sort) && !('bewertung' in sort), `${sort.id}: keine Scheinbewertung in den Daten`);
    assert.ok(!/benotet|Note \d|Punkte\s*\/\s*\d/.test(sort.aufgabe), `${sort.id}: Aufgabe verspricht keine Benotung`);
  }
});

test('R41: Wortzahl zählt richtig', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t  '), 0);
  assert.equal(countWords('– — … ! ? .'), 0);
  assert.equal(countWords('Hallo'), 1);
  assert.equal(countWords('Hallo Welt'), 2);
  assert.equal(countWords('  Hallo   Welt  '), 2);
  assert.equal(countWords('Hallo\nWelt\tund\r\nFreunde'), 4);
  assert.equal(countWords('E-Mail z.B. 2026'), 3);
  assert.equal(countWords("Don't stop believing"), 3);
  assert.equal(countWords('„Zitat“ (Quelle)'), 2);
  assert.equal(countWords('Übermut, Öl und Äpfel'), 4);
  assert.equal(countWords('One, two, three... four!'), 4);
  assert.equal(countWords('Wort—Wort'), 1, 'Gedankenstrich ohne Leerraum trennt kein Wort');
  assert.equal(countWords('eins – zwei'), 2, 'Gedankenstrich mit Leerraum trennt Wörter');
  assert.equal(countWords('2026 5,5 1/2'), 3, 'Zahlen zählen als Wörter');
  for (const sort of SCHREIBTRAINING_SORTS) {
    const sample = countWords(sort.beispieltext);
    assert.ok(sample >= 100, `${sort.id}: Beispieltext mindestens 100 Wörter`);
    assert.equal(countWords(sort.beispieltext.replace(/\s+/g, '   ')), sample, `${sort.id}: Leerraum ändert die Wortzahl nicht`);
  }
});

test('R41: Schreibzeit wird als mm:ss oder h:mm:ss angezeigt', () => {
  assert.equal(formatWritingTime(0), '00:00');
  assert.equal(formatWritingTime(5), '00:05');
  assert.equal(formatWritingTime(65), '01:05');
  assert.equal(formatWritingTime(3599), '59:59');
  assert.equal(formatWritingTime(3600), '1:00:00');
  assert.equal(formatWritingTime(3661), '1:01:01');
  assert.equal(formatWritingTime(-20), '00:00');
  assert.equal(formatWritingTime('42'), '00:42');
  assert.equal(formatWritingTime(999999), '24:00:00', 'auf 24 Stunden begrenzt');
});

test('R41: Speichern, Weiterarbeiten und Prüfliste funktionieren über einen Neustart hinweg', () => {
  const storage = memoryStorage();
  assert.deepEqual(loadWritingStore(storage), emptyWritingStore());
  const sort = schreibtrainingSort('de-erorterung');
  const draft = createWritingDraft(sort.id, T0);
  assert.equal(draft.sortId, sort.id);
  assert.equal(draft.text, '');
  assert.equal(draft.writingSeconds, 0);

  let store = emptyWritingStore();
  const text = 'Erster Absatz mit einem Gedanken.\n\nZweiter Absatz mit einem Beispiel.';
  store = updateWritingDraft(
    store,
    sort.id,
    { text, checklist: { haltung: true, argument: true, unbekannt: true }, writingSeconds: 95 },
    T0 + 1000,
  );
  assert.equal(store.drafts[sort.id].text, text);
  assert.deepEqual(store.drafts[sort.id].checklist, { haltung: true, argument: true });
  assert.equal(store.drafts[sort.id].writingSeconds, 95);
  assert.equal(saveWritingStore(store, storage), true);
  assert.ok(storage.getItem(SCHREIBTRAINING_STORE_KEY).includes('Erster Absatz'));

  // Neustart: neuer Ladevorgang liest Text, Prüfliste und Zeit wieder ein.
  const loaded = loadWritingStore(storage);
  assert.equal(loaded.drafts[sort.id].text, text);
  assert.deepEqual(loaded.drafts[sort.id].checklist, { haltung: true, argument: true });
  assert.equal(loaded.drafts[sort.id].writingSeconds, 95);
  const summary = writingDraftSummary(sort, loaded.drafts[sort.id]);
  assert.equal(summary.hasDraft, true);
  assert.equal(summary.words, 10);
  assert.equal(summary.checked, 2);
  assert.equal(summary.timeLabel, '01:35');

  // Weiterarbeiten: Text ergänzen, Schreibzeit sammeln und einen Haken entfernen.
  const continuedText = `${text}\n\nDritter Absatz als Schluss.`;
  const firstCreatedAt = store.drafts[sort.id].createdAt;
  let continued = commitWritingDraft(loaded, sort.id, { text: continuedText, addSeconds: 30 }, T0 + 5000);
  assert.equal(continued.drafts[sort.id].writingSeconds, 125);
  continued = commitWritingDraft(continued, sort.id, { checklist: { haltung: false, argument: true } }, T0 + 6000);
  assert.deepEqual(continued.drafts[sort.id].checklist, { argument: true });
  assert.equal(continued.drafts[sort.id].text, continuedText);
  assert.equal(continued.drafts[sort.id].createdAt, firstCreatedAt);
  assert.equal(saveWritingStore(continued, storage), true);
  const reloaded = loadWritingStore(storage);
  assert.equal(reloaded.drafts[sort.id].text, continuedText);
  assert.deepEqual(reloaded.drafts[sort.id].checklist, { argument: true });

  // Schreibzeit hinzufügen und begrenzen.
  const timed = commitWritingDraft(reloaded, sort.id, { addSeconds: 30 }, T0 + 7000);
  assert.equal(timed.drafts[sort.id].writingSeconds, 155);
  assert.equal(commitWritingDraft(timed, sort.id, { addSeconds: 999999 }, T0 + 8000).drafts[sort.id].writingSeconds, WRITING_SECONDS_MAX);

  // Leerer Entwurf mit nur Zeit gilt nicht als „Weiter schreiben“.
  let timeOnly = commitWritingDraft(emptyWritingStore(), sort.id, { text: '', checklist: {}, addSeconds: 5 }, T0);
  assert.equal(writingDraftSummary(sort, timeOnly.drafts[sort.id]).hasDraft, false);
  timeOnly = commitWritingDraft(timeOnly, sort.id, { checklist: { haltung: true, erfunden: true } }, T0);
  assert.deepEqual(timeOnly.drafts[sort.id].checklist, { haltung: true });
  assert.equal(writingDraftSummary(sort, timeOnly.drafts[sort.id]).hasDraft, true);
  assert.deepEqual(cleanWritingChecklist(sort, { haltung: true, argument: 'ja', fremd: true }), { haltung: true });
  assert.deepEqual(cleanWritingChecklist(null, { haltung: true }), {});
});

test('R41: Aufbau, Absatzangaben und Beispieltexte passen zusammen und bleiben bei den Fakten', () => {
  const byId = Object.fromEntries(SCHREIBTRAINING_SORTS.map((sort) => [sort.id, sort]));
  const expectedParagraphs = {
    'de-erorterung': 5,
    'de-textanalyse': 6,
    'de-bericht': 4,
    'de-beschreibung': 4,
    'en-email': 4,
    'en-report': 4,
    'en-opinion': 5,
    'en-mediation': 4,
  };
  const bodyParagraphs = (sort) => {
    const paras = sort.beispieltext
      .split(/\n{2,}/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (sort.id === 'de-bericht' || sort.id === 'en-report') return paras.slice(1);
    if (sort.id === 'en-email' || sort.id === 'en-mediation') {
      const start = paras.findIndex((part) => part.startsWith('Dear '));
      let end = paras.length;
      while (end > start + 1 && /^(Best wishes|Kind regards|Yours)/i.test(paras[end - 1])) end -= 1;
      return paras.slice(start + 1, end);
    }
    return paras;
  };
  for (const sort of SCHREIBTRAINING_SORTS) {
    const numbers = sort.aufbau
      .map((step) => /Absatz (\d+)/.exec(step.absatz))
      .filter(Boolean)
      .map((match) => Number(match[1]));
    const highest = Math.max(...numbers);
    assert.equal(highest, expectedParagraphs[sort.id], `${sort.id}: höchste Absatznummer`);
    assert.deepEqual(
      [...new Set(numbers)].sort((a, b) => a - b),
      Array.from({ length: highest }, (_, index) => index + 1),
      `${sort.id}: Absätze lückenlos von 1 bis ${highest}`,
    );
    assert.equal(bodyParagraphs(sort).length, expectedParagraphs[sort.id], `${sort.id}: Beispieltext hat ${expectedParagraphs[sort.id]} Absätze wie der Aufbau`);
  }

  // Textanalyse: Textsorte und Stilmittel durchgehend eindeutig.
  const analyse = byId['de-textanalyse'];
  assert.match(analyse.aufgabe, /Kurzgeschichte/);
  assert.match(analyse.materialTitel, /Kurzgeschichte/);
  assert.match(analyse.beispieltext, /Die Kurzgeschichte „Der letzte Zug“/);
  assert.match(analyse.beispieltext, /ist ein Vergleich/);
  assert.ok(!/Personifikation/.test(analyse.beispieltext), 'Beispieltext nennt den Vergleich nicht Personifikation');
  assert.match(analyse.pruefliste.find((item) => item.id === 'einleitung').gut, /Kurzgeschichte/);
  const spracheCheck = analyse.pruefliste.find((item) => item.id === 'sprache').gut;
  assert.match(spracheCheck, /Vergleich/);
  assert.ok(!/Personifikation/.test(spracheCheck));

  // Bericht (Englisch): keine erfundenen Fakten, Zitate exakt aus den Notizen.
  const report = byId['en-report'];
  assert.ok(!/warm-?up|water station|handed out water|loud|cheerful/i.test(report.beispieltext), 'Report erfindet kein Warm-up, keine Wasserausgabe und keine Stimmung');
  assert.ok(!/warm-?up|water station|loud|cheerful/i.test(report.material), 'Notizen enthalten keine solchen Fakten');
  assert.match(report.beispieltext, /240 students and 18 teachers/);
  assert.match(report.beispieltext, /three kilometres or eight kilometres/);
  assert.match(report.beispieltext, /£1,450/);
  assert.ok(report.beispieltext.includes('“Students showed great team spirit.”'), 'Zitat Mrs Patel exakt');
  assert.ok(report.beispieltext.includes('“Every kilometre helped.”'), 'Zitat Mr Lewis exakt');
  assert.ok(report.beispieltext.includes('The school plans to hold the charity run again next year.'), 'Ausblick bleibt bei den Notizen');
  assert.match(report.pruefliste.find((item) => item.id === 'zitate').gut, /Students showed great team spirit/);
  assert.match(report.pruefliste.find((item) => item.id === 'ausblick').gut, /again next year/);

  // Mediation: Die Schülerin bringt das Geld selbst mit und bittet die Gastfamilie nicht darum.
  const mediation = byId['en-mediation'];
  assert.ok(!/please give me/i.test(mediation.beispieltext), 'keine Bitte an die Gastfamilie um Geld');
  assert.match(mediation.beispieltext, /I (?:therefore )?have to bring about 8 euros/);
  assert.ok(mediation.beispieltext.indexOf('8 euros') > mediation.beispieltext.indexOf('lunch is not included'), 'Geld gehört zum nicht inklusiven Mittagessen');
  assert.match(mediation.material, /Mittagessen ist nicht inklusive, bringt bitte etwa 8 Euro mit/);
  const faktenGut = mediation.pruefliste.find((item) => item.id === 'fakten').gut;
  assert.ok(!/give me/i.test(faktenGut));
  assert.match(faktenGut, /have to bring about 8 euros/);
  assert.match(mediation.pruefliste.find((item) => item.id === 'erfunden').gut, /I have to bring about 8 euros/);

  // Beschreibung: nur die Orientierungspunkte aus dem Material.
  const beschreibung = byId['de-beschreibung'];
  for (const term of ['Hauptausgang', 'Bahnhofsvorplatz', 'Kreuzung', 'Ampel', 'Hauptstraße', 'Lindenstraße', '200 Meter', 'Bäckerei', 'Park', 'Schulstraße', '150 Meter', 'rote Schulgebäude', 'Haupteingang', 'Sekretariat', 'Foyer']) {
    assert.ok(beschreibung.beispieltext.includes(term), `Wegbeschreibung nennt ${term}`);
  }
  assert.ok(!/Kiosk|blaues Schild|Aufschrift/i.test(beschreibung.beispieltext), 'keine erfundenen Wegpunkte');

  // Bericht (Deutsch): Notizen vollständig und chronologisch.
  const bericht = byId['de-bericht'];
  for (const term of ['12. Juni', '14 bis 19 Uhr', '600 Gäste', '1.200 Euro', 'Schulleiterin', 'Yilmaz', '14 Uhr', '16:30 Uhr', '18:30 Uhr', 'Theater-AG', 'Zirkus-AG', 'Tombola', 'zusammenarbeiten', 'noch mehr Klassen einbinden']) {
    assert.ok(bericht.beispieltext.includes(term), `Schulfest-Bericht nennt ${term}`);
  }
});

test('R41: beschädigte oder fremde Speicherstände werden verworfen und begrenzt', () => {
  const storage = memoryStorage();
  storage.setItem(SCHREIBTRAINING_STORE_KEY, '{kaputt');
  assert.deepEqual(loadWritingStore(storage), emptyWritingStore());
  storage.removeItem(SCHREIBTRAINING_STORE_KEY);
  assert.deepEqual(loadWritingStore(storage), emptyWritingStore());

  const raw = {
    version: 1,
    drafts: {
      'de-erorterung': {
        text: 'x'.repeat(WRITING_TEXT_MAX + 200),
        checklist: { haltung: true, erfunden: true },
        writingSeconds: 999999,
        createdAt: '2026-12-25T10:00:00.000Z',
        updatedAt: '2026-12-25T10:05:00.000Z',
      },
      'fremde-sorte': { text: 'weg', checklist: {}, writingSeconds: 3 },
      'en-email': { text: 123, checklist: null, writingSeconds: -5 },
    },
  };
  const normalized = normalizeWritingStore(raw);
  assert.equal(Object.keys(normalized.drafts).length, 2);
  assert.ok(!('fremde-sorte' in normalized.drafts));
  assert.equal(normalized.drafts['de-erorterung'].text.length, WRITING_TEXT_MAX);
  assert.deepEqual(normalized.drafts['de-erorterung'].checklist, { haltung: true });
  assert.equal(normalized.drafts['de-erorterung'].writingSeconds, WRITING_SECONDS_MAX);
  assert.equal(normalized.drafts['en-email'].text, '123');
  assert.equal(normalized.drafts['en-email'].writingSeconds, 0);
  assert.deepEqual(normalizeWritingStore(null), emptyWritingStore());
  assert.deepEqual(normalizeWritingStore('kaputt'), emptyWritingStore());
  const unchanged = updateWritingDraft(normalized, 'gibt-es-nicht', { text: 'x' }, T0);
  assert.deepEqual(unchanged, normalized);
  assert.deepEqual(commitWritingDraft(normalized, 'gibt-es-nicht', { text: 'x', addSeconds: 10 }, T0), normalized);
  assert.deepEqual(
    commitWritingDraft(normalized, 'de-erorterung', { checklist: { haltung: true, 'gibt-es-nicht': true } }, T0).drafts['de-erorterung'].checklist,
    { haltung: true },
  );
});

test('R41: Druckmodell enthält Text und Prüfliste mit Häkchen, ohne Bewertung', () => {
  const sort = schreibtrainingSort('en-email');
  const text =
    'Dear Mrs Turner,\n\nMy name is Lena and I am fifteen years old.\n\nBest wishes,\nLena';
  const draft = {
    sortId: sort.id,
    text,
    checklist: { subject: true, anrede: true, fragen: false },
    writingSeconds: 125,
    createdAt: new Date(T0).toISOString(),
    updatedAt: new Date(T0 + 60000).toISOString(),
  };
  const model = buildWritingPrintModel(sort, draft, { printedAt: T0 + 120000 });
  assert.equal(model.sortId, sort.id);
  assert.equal(model.fach, 'Englisch');
  assert.equal(model.sorte, 'E-Mail');
  assert.equal(model.text, text);
  assert.equal(model.hasText, true);
  assert.equal(model.words, 16);
  assert.equal(model.timeLabel, '02:05');
  assert.equal(model.checkedCount, 2);
  assert.equal(model.totalChecks, sort.pruefliste.length);
  assert.match(model.note, /benotet Stil und Inhalt nicht/);
  assert.equal(model.checklist.length, sort.pruefliste.length);
  const subject = model.checklist.find((item) => item.id === 'subject');
  assert.equal(subject.checked, true);
  assert.equal(subject.punkt, sort.pruefliste.find((item) => item.id === 'subject').punkt);
  assert.ok(subject.gut.length > 10 && subject.schlecht.length > 5);
  const open = model.checklist.find((item) => item.id === 'fragen');
  assert.equal(open.checked, false);
  assert.equal(model.checklist.filter((item) => item.checked).length, 2);
  assert.ok(!('grade' in model) && !('punkte' in model) && !('bewertung' in model), 'keine Benotung im Druckmodell');
  assert.ok(!('beispieltext' in model), 'Druckmodell hat kein Beispieltext-Feld');
  assert.ok(!JSON.stringify(model).includes('Tower Bridge'), 'Druckmodell enthält keinen Beispieltext');
  assert.ok(!JSON.stringify(model).includes('I have never been to England before'), 'kein Mustertext im Druckmodell');

  const empty = buildWritingPrintModel(sort, null, { printedAt: T0 });
  assert.equal(empty.hasText, false);
  assert.equal(empty.words, 0);
  assert.equal(empty.checkedCount, 0);
  assert.equal(buildWritingPrintModel(null, draft), null);
});

test('R41: Oberfläche, Schreibplatz, Prüfliste, Portal-Druck und Ehrlichkeit sind verankert', () => {
  const view = read('app/src/PublicSchreibtraining.jsx');
  const sheet = read('app/src/SchreibtrainingPrintSheet.jsx');
  const css = read('app/src/css/schreibtraining.css');
  const patchFile = read('app/publicViewPatch.js');
  const app = read('app/src/App.jsx');
  assert.ok(app.split(/\r?\n/).length <= 1200, 'App.jsx bleibt unter 1200 Zeilen');
  for (const marker of [
    'data-schreibtraining',
    'data-writing-card={sort.id}',
    'data-writing-open={sort.id}',
    'Weiter schreiben',
    'Schreiben starten',
    'data-writing-workspace={activeSort.id}',
    'data-writing-text',
    'data-writing-wordcount',
    'data-writing-time',
    'data-writing-save',
    'data-writing-print',
    'data-writing-back',
    'data-writing-task',
    'data-writing-structure',
    'data-writing-starters',
    'data-writing-sample',
    'data-writing-checklist',
    'data-writing-check={item.id}',
    'data-writing-check-count',
    'data-writing-status',
    'data-writing-honesty',
    'Die App benotet Stil und Inhalt nicht.',
    'window.print()',
    'createPortal(',
    'formatWritingTime',
    'countWords',
    'cleanWritingChecklist',
    'commitWritingDraft',
    'maxLength={WRITING_TEXT_MAX}',
    'Speichern war auf diesem Gerät nicht möglich. Dein Text bleibt im Feld, damit du ihn sichern kannst.',
  ]) {
    assert.ok(view.includes(marker), `PublicSchreibtraining enthält ${marker}`);
  }
  assert.ok(!/localStorage\.getItem|localStorage\.setItem/.test(view), 'Speicherzugriff läuft über die Helfer');
  assert.ok(!view.includes('cleanChecklistFor'), 'keine doppelte Prüflisten-Bereinigung in der Oberfläche');
  assert.ok(view.includes('aria-label={`${summary.hasDraft'), 'Kartenbutton nennt die Schreibsorte barrierefrei');
  assert.ok(view.includes(': ${sort.titel}`}'), 'Kartenbutton aria-label enthält den Titel');
  assert.ok(!/updateWritingDraft/.test(view), 'Schreibstand wird über commitWritingDraft gespeichert');
  for (const marker of [
    'data-writing-print-root',
    'data-writing-print-sheet={model.sortId}',
    'data-writing-print-text',
    'data-writing-print-checklist',
    'data-writing-print-check={item.id}',
    'data-writing-print-checked',
    'Dein Text',
    'Prüfliste',
    'Gut:',
    'Nicht gut:',
    'keine Bewertung, keine Note',
    'buildWritingPrintModel',
  ]) {
    assert.ok(sheet.includes(marker), `Druckblatt enthält ${marker}`);
  }
  for (const marker of [
    '@media print',
    '.dc-ws-sheet__text p',
    '.dc-ws-sheet__checks li',
    'scroll-margin-top',
    '.dc-wt-textarea:focus-visible',
    '.dc-wt-check input:focus-visible',
    '@media (max-width: 700px)',
  ]) {
    assert.ok(css.includes(marker), `CSS enthält ${marker}`);
  }
  assert.ok(patchFile.includes("import PublicSchreibtraining from '../../../app/src/PublicSchreibtraining.jsx';"));
  assert.ok(patchFile.includes('<PublicSchreibtraining />'), 'Einbindung in beide LearnTrainer-Zweige');
  assert.equal((patchFile.match(/<PublicSchreibtraining \/>/g) || []).length, 2);
  assert.ok(patchFile.includes("has('PublicSchreibtraining')(code)"));
  assert.ok(patchFile.includes('PublicProbelauf'), 'Probeläufe bleiben eingebunden');
  assert.ok(read('package.json').includes('server/tests/round41.test.mjs'), 'npm test führt R41 aus');
});

test('R41: Erhalt – 704 Übungen, 156 Klasse-10-Aufgaben, Pools, Probeläufe und Fehlerheft bleiben getrennt', () => {
  const files = ['mathematik', 'deutsch', 'englisch', 'physik', 'biologie', 'geschichte'];
  const rawByFile = Object.fromEntries(
    files.map((file) => [file, readJson(`src/data/uebungen/${file}.json`)]),
  );
  const rawBank = files.flatMap((file) => rawByFile[file]);
  const bank = buildExerciseBank(rawBank);
  assert.equal(rawBank.length, 704);
  assert.deepEqual(files.map((file) => rawByFile[file].length), [176, 158, 154, 72, 72, 72]);
  assert.equal(validateExerciseBank(rawBank).ok, true);
  assert.deepEqual(BANK_CLASSES, [5, 6, 7, 8, 9, 10, 11, 12, 13]);
  assert.equal(filterExercises(bank, { klasse: 10 }).length, 156);
  const poolCounts = { Mathematik: 36, Deutsch: 34, Englisch: 38, Physik: 16, Biologie: 16, Geschichte: 16 };
  for (const [fach, count] of Object.entries(poolCounts)) {
    assert.equal(filterExercises(bank, { fach, klasse: 10 }).length, count, `${fach}: Pool Klasse 10`);
  }
  const bankIds = new Set(bank.map((item) => item.id));
  const writingIds = new Set(SCHREIBTRAINING_SORTS.map((sort) => sort.id));
  const examIds = PROBELAUF_EXAMS.flatMap((exam) => probelaufTasks(exam).map((task) => task.id));
  assert.equal(PROBELAUF_EXAMS.length, 6);
  assert.equal(examIds.length, 102);
  assert.ok(examIds.every((id) => id.startsWith('pr-') && !bankIds.has(id)));
  assert.ok(SCHREIBTRAINING_SORTS.every((sort) => !bankIds.has(sort.id) && !examIds.includes(sort.id)));
  assert.ok(bank.every((item) => !writingIds.has(item.id) && !item.id.startsWith('pr-') && !item.id.startsWith('writing-')));
  const patchFile = read('app/publicViewPatch.js');
  assert.ok(patchFile.includes('<PublicProbelauf'), 'Probeläufe bleiben im Prüfungstrainer');
  const mistakeBook = read('app/src/mistakeBook.js');
  assert.ok(mistakeBook.includes('buildProbelaufRound'), 'Fehlerheft-Runde bleibt erhalten');
  assert.ok(mistakeBook.includes("source: 'probelauf'"), 'Fehlerheft-Quelle bleibt erhalten');
});
