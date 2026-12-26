import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

globalThis.__TAGESKLAR_VARIANT__ = 'public';

const root = process.cwd();
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const readJson = (file) => JSON.parse(read(file));
const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim();

const {
  AI_PLANS,
  AI_PLAN_BY_ID,
  AI_FAIR_DAILY_CALLS,
  AI_FAIR_MONTHLY_MAX_CALLS,
  AI_CALL_LIMITS_TEXT,
  AI_CALL_LIMITS_SENTENCE,
  AI_CALL_LIMITS_UPPER,
  formatActionsCount,
  formatEuroCents,
  formatPlanActionLine,
  formatPlanPriceLine,
} = await import('../../src/lib/aiPlans.js');
const {
  EXERCISE_CLASSES,
  EXERCISE_CLASS_RANGE_TEXT,
  EXERCISE_SUBJECTS,
  EXERCISE_SUBJECTS_TEXT,
  buildExerciseBank,
  exerciseStats,
} = await import('../../app/src/uebungen.js');
const { inspectPublicBackup, buildPublicBackup, applyPublicBackup } = await import('../../app/src/backupPublic.js');
const publicStore = await import('../../app/src/app/publicStore.js');

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(String(key), String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    get length() {
      return map.size;
    },
  };
}

const PUBLIC_TEXT_FILES = [
  'public/start/index.html',
  'app/src/ProView.jsx',
  'app/src/PaymentPreview.jsx',
  'app/src/PaymentWaitlistCard.jsx',
  'app/src/payment.js',
  'app/src/PublicSettingsView.jsx',
  'app/src/settings/AreasSection.jsx',
  'app/src/settings/LegalSection.jsx',
  'app/src/settings/PublicBackupSection.jsx',
  'app/src/AutoBackupSection.jsx',
  'app/src/KeySelfTestCard.jsx',
  'app/src/aiKeySelfTest.js',
  'app/src/SampleTrialCard.jsx',
  'app/src/PublicExerciseBank.jsx',
  'app/src/PublicExamSim.jsx',
  'app/src/PublicDailyPlan.jsx',
  'app/src/aiBudget.js',
];

test('Runde 37: Preise, Aktionen und Grenzen kommen aus einer Quelle und stehen überall gleich', () => {
  assert.equal(AI_PLANS.length, 5);
  assert.equal(AI_FAIR_DAILY_CALLS, 8);
  assert.equal(AI_FAIR_MONTHLY_MAX_CALLS, 248);
  assert.equal(AI_CALL_LIMITS_TEXT, '8 KI-Aufrufe pro Tag und 248 im Monat');
  assert.equal(AI_CALL_LIMITS_SENTENCE, 'Für alle Pläne gilt: höchstens 8 KI-Aufrufe pro Tag und 248 im Monat.');
  assert.equal(AI_CALL_LIMITS_UPPER, 'Höchstens 8 KI-Aufrufe pro Tag und 248 im Monat');

  const landing = oneLine(read('public/start/index.html'));
  for (const plan of AI_PLANS) {
    assert.ok(landing.includes(plan.name), `${plan.name}: Name fehlt auf der Landing.`);
    assert.ok(landing.includes(plan.summary), `${plan.name}: Beschreibung weicht von aiPlans.js ab.`);
    assert.ok(landing.includes(formatPlanActionLine(plan)), `${plan.name}: Aktionszeile weicht ab.`);
    const monthly = formatEuroCents(plan.priceMonthlyCents);
    assert.ok(landing.includes(`${monthly} im Monat`) || landing.includes(`Frei ${monthly}`), `${plan.name}: Monatspreis fehlt.`);
    if (plan.priceYearlyCents != null) {
      assert.ok(landing.includes(`oder ${formatEuroCents(plan.priceYearlyCents)} im Jahr`), `${plan.name}: Jahrespreis fehlt.`);
    }
    if (plan.actionsPerMonth != null) {
      assert.ok(
        formatPlanActionLine(plan).includes(`${formatActionsCount(plan.actionsPerMonth)} KI-Aktionen pro Monat`),
        `${plan.name}: Aktionszahl weicht ab.`,
      );
    }
    if (plan.fairUse) assert.ok(plan.includes.some((line) => /Fair Use/.test(line)), `${plan.name}: Fair Use fehlt.`);
  }
  assert.ok(landing.includes(AI_CALL_LIMITS_SENTENCE), 'Landing nennt die gemeinsamen Grenzen nicht.');
  assert.equal(landing.includes('faire Tagesgrenze'), false);
  assert.equal(landing.includes('KI-Anfragen'), false);
  assert.equal(landing.includes('noch nicht buchbar'), false);
  assert.equal(landing.includes('in Vorbereitung'), false);

  const pro = read('app/src/ProView.jsx');
  assert.match(pro, /AI_PLANS\.map/);
  assert.match(pro, /\{formatPlanPriceLine\(plan\)\}/);
  assert.match(pro, /\{formatPlanActionLine\(plan\)\}/);
  assert.match(pro, /\{plan\.summary\}/);
  assert.match(pro, /\{plan\.includes\.map/);
  assert.match(pro, /\{AI_CALL_LIMITS_SENTENCE\}/);
  assert.equal(/\d+,\d{2}\s*€/.test(pro), false, 'ProView enthält keine fest verdrahteten Preise.');
  for (const banned of ['faire Tagesgrenze', 'KI-Anfragen', 'noch nicht buchbar', 'in Vorbereitung']) {
    assert.equal(pro.includes(banned), false, `ProView enthält veralteten Text: ${banned}`);
  }
  assert.equal(AI_PLAN_BY_ID.unlimited.actionsPerMonth, null);
  assert.ok(formatPlanActionLine(AI_PLAN_BY_ID.unlimited).includes(AI_CALL_LIMITS_UPPER));
  assert.ok(AI_PLAN_BY_ID.unlimited.includes.some((line) => line.includes(AI_CALL_LIMITS_TEXT)));

  const settings = read('app/src/PublicSettingsView.jsx');
  assert.match(settings, /\{AI_CALL_LIMITS_SENTENCE\}/);
  assert.match(settings, /description: 'Preise, Grenzen und Warteliste'/);
  assert.equal(/noch nicht buchbar/.test(settings), false);

  const legal = read('app/src/settings/LegalSection.jsx');
  assert.match(legal, /AI_CALL_LIMITS_TEXT/);
  assert.equal(/Tagesgrenze/.test(legal), false);

  const trial = read('app/src/SampleTrialCard.jsx');
  assert.match(trial, /AI_CALL_LIMITS_TEXT/);
  assert.equal(/8 KI-Aufrufe|248/.test(trial), false, 'Beispielkarte holt die Grenzen aus aiPlans.js.');

  const panel = read('src/components/AiPanel.jsx');
  assert.match(panel, /AI_FAIR_DAILY_CALLS/);
  assert.match(panel, /AI_FAIR_MONTHLY_MAX_CALLS/);
  const patch = read('app/publicViewPatch.js');
  assert.ok(patch.includes('budgetInfo?.dailyLimit || AI_FAIR_DAILY_CALLS'));
  assert.ok(patch.includes('budgetInfo?.monthlyLimit || AI_FAIR_MONTHLY_MAX_CALLS'));
  assert.ok(patch.includes('({dailyLimit} am Tag, {monthlyLimit} im Monat)'));
  assert.equal(patch.includes('budgetInfo?.dailyLimit || 8'), false);
  assert.equal(patch.includes('budgetInfo?.monthlyLimit || 248'), false);
  assert.equal(patch.includes('(8 am Tag, 248 im Monat)'), false);
});

test('Runde 37: Übungsbestand, Fächer, Klassen und Namen stimmen mit den Quellen überein', () => {
  const files = ['mathematik.json', 'deutsch.json', 'englisch.json', 'physik.json', 'biologie.json', 'geschichte.json'];
  const raw = files.flatMap((file) => readJson(`src/data/uebungen/${file}`));
  const stats = exerciseStats(buildExerciseBank(raw));
  assert.deepEqual(readdirSync(path.join(root, 'src/data/uebungen')).filter((file) => file.endsWith('.json')).sort(), files.slice().sort());
  assert.deepEqual(EXERCISE_SUBJECTS.map((entry) => entry.fach), stats.bySubject.map((entry) => entry.fach));
  assert.equal(stats.bySubject.length, EXERCISE_SUBJECTS.length);
  assert.equal(EXERCISE_SUBJECTS.length, 6);
  assert.equal(stats.total, raw.length);
  assert.equal(stats.total, 704);
  assert.equal(EXERCISE_CLASSES[0], 5);
  assert.equal(EXERCISE_CLASSES[EXERCISE_CLASSES.length - 1], 13);
  assert.equal(EXERCISE_CLASS_RANGE_TEXT, 'Klasse 5 bis 13');
  assert.equal(
    EXERCISE_SUBJECTS_TEXT,
    'Mathematik, Deutsch, Englisch, Physik, Biologie und Geschichte',
  );

  const bankView = read('app/src/PublicExerciseBank.jsx');
  assert.ok(bankView.includes('{BANK_STATS.total} Aufgaben in {EXERCISE_SUBJECTS_TEXT}'));
  assert.ok(bankView.includes('Übungsbestand · {EXERCISE_CLASS_RANGE_TEXT}'));
  assert.ok(bankView.includes('{BANK_STATS.bySubject.length}'));
  assert.equal(bankView.includes('Klasse 5 bis 13'), false);
  assert.equal(bankView.includes('Mathematik, Deutsch, Englisch, Physik'), false);

  const examView = read('app/src/PublicExamSim.jsx');
  assert.ok(examView.includes('Prüfungs-Simulation · {EXERCISE_CLASS_RANGE_TEXT}'));
  assert.equal(examView.includes('Klasse 5 bis 13'), false);

  const planView = read('app/src/PublicDailyPlan.jsx');
  assert.ok(planView.includes('Die App verteilt {EXERCISE_SUBJECTS_TEXT} auf die'));
  assert.equal(planView.includes('Mathe, Deutsch, Englisch'), false);

  const patch = read('app/publicViewPatch.js');
  assert.ok(patch.includes(`Der Übungsbestand unten läuft sofort: ${EXERCISE_SUBJECTS_TEXT}`));

  const publicSources = [
    ...PUBLIC_TEXT_FILES,
    'app/src/settings/WishesSection.jsx',
    'app/src/uebungen.js',
  ];
  for (const file of publicSources) {
    const source = read(file);
    assert.equal(/\bTagesklar\b/.test(source), false, `${file}: falscher Produktname Tagesklar.`);
  }
});

test('Runde 37: Texte sind kurz, klar, in du-Anrede und ohne Platzhalter-Floskeln', () => {
  const banned = [
    /kommt bald/i,
    /in Vorbereitung/i,
    /noch nicht buchbar/i,
    /demnächst/i,
    /bald verfügbar/i,
    /Bescheid geben, wenn es losgeht/i,
    /faire Tagesgrenze/i,
    /KI-Anfragen/i,
  ];
  for (const file of PUBLIC_TEXT_FILES) {
    const source = read(file);
    for (const pattern of banned) {
      assert.equal(pattern.test(source), false, `${file}: verbotene Formulierung ${pattern}.`);
    }
    assert.equal(/\bIhnen\b/.test(source), false, `${file}: formelle Anrede Ihnen.`);
    assert.equal(/\bIhr(?:e|en|er|em|es)?\b/.test(source), false, `${file}: formelle Anrede Ihr…`);
    assert.equal(/\b(?:wählen|geben|tragen|öffnen|prüfen)\s+Sie\b/.test(source), false, `${file}: formelle Anrede mit Sie.`);
  }

  const landing = read('public/start/index.html');
  assert.match(landing, /für Schülerinnen und Schüler/);
  assert.equal(landing.includes('für Schüler:'), false);
  assert.equal(landing.includes('für Schüler.'), false);
  assert.equal(landing.includes(' für Schüler\n'), false);
  assert.equal(landing.includes('Dayclear ist die App für Schüler:'), false);

  const legal = read('app/src/settings/LegalSection.jsx');
  assert.ok(legal.includes('Dayclear meldet sich nicht bei WebUntis an und fragt keine'));
  assert.equal(legal.includes('PC-App'), false);
  assert.equal((legal.match(/Deine Einträge bleiben in diesem Browser auf diesem Gerät\./g) || []).length, 1);

  const budgetSource = read('app/src/aiBudget.js');
  assert.ok(budgetSource.includes('Aufrufgrenze erreicht: Heute wurden'));
  assert.ok(budgetSource.includes('Aufrufgrenze erreicht: In diesem Monat wurden'));
  assert.equal(/Tagesgrenze erreicht|Monatsgrenze erreicht/.test(budgetSource), false);

  const panel = read('src/components/AiPanel.jsx');
  const leadStart = panel.indexOf('<p className="ai-lead">');
  const leadEnd = panel.indexOf('</p>', leadStart);
  const lead = panel.slice(leadStart, leadEnd);
  assert.ok(leadStart > 0 && leadEnd > leadStart);
  assert.equal(lead.includes('Der Schlüssel bleibt'), false, 'Lead wiederholt den Sicherheitshinweis nicht.');
  assert.equal(panel.includes('bei einer KI-Anfrage'), false);
  assert.equal(panel.includes('KI-Anfragen'), false);
  assert.equal(panel.includes('Noch keine Anfrage'), false);

  const backup = read('app/src/settings/PublicBackupSection.jsx');
  assert.equal((backup.match(/Die Datei bleibt auf deinem Gerät/g) || []).length, 1);
  assert.equal(backup.includes('keine Übertragung an uns'), false);

  const preview = read('app/src/PaymentPreview.jsx');
  assert.equal(preview.includes('disabled aria-disabled="true"'), false);
  assert.equal(preview.includes('Zahlung starten'), false);
  assert.match(preview, /Vorschau abbrechen/);

  const waitlist = read('app/src/PaymentWaitlistCard.jsx');
  assert.ok(waitlist.includes('Bei Interesse melden'));
  assert.ok(waitlist.includes('Mail-Entwurf öffnen'));
});

test('Runde 37: Keine Sackgassen — Links, Rechtsseiten und Aktionen führen weiter', () => {
  const landing = read('public/start/index.html');
  const ids = new Set([...landing.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
  const hrefs = [...landing.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(hrefs.length >= 15);
  for (const href of hrefs) {
    if (/^https?:/i.test(href)) continue;
    if (href.startsWith('/daily/')) {
      assert.ok(
        existsSync(path.join(root, 'public', href.slice('/daily/'.length))),
        `Verknüpfte Datei ${href} fehlt.`,
      );
      continue;
    }
    if (href.startsWith('#')) {
      assert.ok(ids.has(href.slice(1)), `Interner Link ${href} hat kein Ziel.`);
      continue;
    }
    if (href === './') continue;
    if (href === '../lernen/') {
      assert.ok(
        existsSync(path.join(root, 'scripts/build-lernseiten.mjs')) &&
          existsSync(path.join(root, 'site/lernen/topicGuides.js')),
        'Lernseiten-Quelle für ../lernen/ fehlt.',
      );
      continue;
    }
    if (href.startsWith('../app/')) {
      const rest = href.slice('../app/'.length).split('?')[0].split('#')[0];
      if (!rest) {
        assert.ok(existsSync(path.join(root, 'app/index.html')), 'App-Startseite fehlt.');
        continue;
      }
      const legalMatch = /^rechtliches\/([a-z-]+)\/?$/.exec(rest);
      if (legalMatch) {
        assert.ok(
          existsSync(path.join(root, 'app/public/rechtliches', legalMatch[1], 'index.html')),
          `Rechtsseite ${legalMatch[1]} fehlt.`,
        );
        continue;
      }
    }
    if (href.startsWith('./assets/') || href.startsWith('../app/icons/')) {
      const base = href.startsWith('./assets/') ? path.join(root, 'public/start') : path.join(root, 'app/public');
      const relative = href.startsWith('./assets/') ? href : href.replace('../app/', '');
      assert.ok(existsSync(path.join(base, relative)), `Verknüpfte Datei ${href} fehlt.`);
      continue;
    }
    assert.fail(`Ungeprüfter Landing-Link: ${href}`);
  }

  const appSources = [
    'app/src/App.jsx',
    'app/src/IntroSlides.jsx',
    'app/src/ProView.jsx',
    'app/src/PaymentPreview.jsx',
    'app/src/CheckoutLegalNotice.jsx',
    'app/src/settings/LegalSection.jsx',
  ];
  let legalLinks = 0;
  for (const file of appSources) {
    const source = read(file);
    for (const match of source.matchAll(/legalHref\('([^']*)'\)/g)) {
      legalLinks += 1;
      const page = match[1];
      const target = page
        ? path.join(root, 'app/public/rechtliches', page, 'index.html')
        : path.join(root, 'app/public/rechtliches', 'index.html');
      assert.ok(existsSync(target), `${file}: Rechtslink ${page || 'Übersicht'} fehlt.`);
    }
  }
  assert.ok(legalLinks >= 10);

  const wishes = read('app/src/settings/WishesSection.jsx');
  assert.match(wishes, /data-wishes-save/);
  assert.match(wishes, /data-wish-copy/);
  assert.match(wishes, /data-wish-mailto/);
  assert.match(wishes, /data-wishes-export/);
  assert.equal(/toBeImplemented|TODO|href="#"|onClick=\{\(\) => \{\}\}/.test(wishes), false);

  const payDoc = read('app/src/PaymentPreview.jsx');
  assert.equal(/href="#"/.test(payDoc), false);
  assert.equal(/Zahlung starten/.test(payDoc), false);

  for (const file of PUBLIC_TEXT_FILES) {
    const source = read(file);
    assert.equal(/href="#"/.test(source), false, `${file}: toter Ankerlink.`);
    assert.equal(/window\.alert\(/.test(source), false, `${file}: kein alert als Platzhalter.`);
  }
});

function bigState() {
  const now = new Date('2026-12-25T12:00:00.000Z');
  const state = publicStore.createEmptyState(now);
  state.meta.ownerName = 'Test';
  state.meta.onboardingDone = true;
  state.tasks = Array.from({ length: 2000 }, (_, index) => ({
    id: `task-${index}`,
    title: `Aufgabe ${index}`,
    subject: 'Mathematik',
    dueDate: '2027-01-15',
    priority: 'normal',
    done: index % 2 === 0,
    note: `Notiz ${index} ${'x'.repeat(420)}`,
  }));
  state.events = Array.from({ length: 3000 }, (_, index) => ({
    id: `event-${index}`,
    title: `Termin ${index}`,
    date: '2027-02-01',
    time: '08:00',
    note: 'y'.repeat(300),
  }));
  state.projects = Array.from({ length: 500 }, (_, index) => ({
    id: `project-${index}`,
    title: `Projekt ${index}`,
    note: 'z'.repeat(200),
    steps: [],
  }));
  state.learning = {
    ...state.learning,
    subjects: [{ id: 's1', name: 'Mathematik', color: 'blue', icon: 'calc' }],
    cards: Array.from({ length: 500 }, (_, index) => ({
      id: `card-${index}`,
      front: `Frage ${index} ${'f'.repeat(200)}`,
      back: `Antwort ${index} ${'a'.repeat(500)}`,
      subjectId: 's1',
      box: 1,
      dueDate: '2027-01-10',
    })),
    trainerAttempts: Array.from({ length: 160 }, (_, index) => ({
      id: `attempt-${index}`,
      runId: `run-${index}`,
      subjectId: 's1',
      mode: 'single',
      title: `Übung ${index}`,
      topic: 'Grundlagen',
      prompt: `Aufgabe ${index} ${'p'.repeat(600)}`,
      answer: `Lösung ${index} ${'o'.repeat(600)}`,
      points: 5,
      earnedPoints: 2,
      userAnswer: `Antwort ${index}`,
      durationMinutes: 5,
      timeUsedSeconds: 120,
      createdAt: '2027-01-01T10:00:00.000Z',
      completedAt: '2027-01-01T10:02:00.000Z',
    })),
    sessions: Array.from({ length: 500 }, (_, index) => ({
      id: `session-${index}`,
      subjectId: 's1',
      startedAt: '2027-01-01T10:00:00.000Z',
      endedAt: '2027-01-01T10:20:00.000Z',
      day: '2027-01-01',
      focusSeconds: 1200,
      breakSeconds: 0,
      rhythm: 'off',
    })),
  };
  return state;
}

test('Runde 37: Viele Aufgaben und Ergebnisse bleiben ladbar und sicherbar', () => {
  const state = bigState();
  const raw = JSON.stringify(state);
  assert.ok(raw.length > 3_000_000, `Testdaten müssen über der alten 3-MB-Grenze liegen (${raw.length}).`);
  assert.ok(raw.length < 5_000_000, `Testdaten müssen unter die Sicherungsgrenze passen (${raw.length}).`);

  const storage = memoryStorage({ 'dayclear.store.v1': raw });
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: storage };
  try {
    const loaded = publicStore.loadState();
    assert.equal(loaded.tasks.length, 2000, 'Alle Aufgaben überstehen das Laden.');
    assert.equal(loaded.events.length, 3000, 'Alle Termine überstehen das Laden.');
    assert.equal(loaded.learning.cards.length, 500);
    assert.equal(loaded.learning.trainerAttempts.length, 160);
    assert.equal(publicStore.saveState(loaded), true);
    assert.equal(publicStore.loadState().tasks.length, 2000);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }

  const backup = buildPublicBackup({ storage, now: new Date('2026-12-25T12:00:00.000Z') });
  const text = JSON.stringify(backup, null, 2);
  assert.ok(text.length > 3_000_000, `Sicherung enthält die vielen Daten (${text.length}).`);
  const inspected = inspectPublicBackup(text, { storage, now: new Date('2026-12-25T12:00:00.000Z') });
  assert.equal(inspected.ok, true, inspected.ok ? '' : inspected.message);
  assert.equal(inspected.info.counts.tasks, 2000);
  assert.equal(inspected.info.counts.events, 3000);
  assert.equal(inspected.info.counts.projects, 500);
  assert.equal(inspected.info.counts.cards, 500);

  const restoredStorage = memoryStorage();
  const restored = applyPublicBackup(inspected.backup, { storage: restoredStorage });
  assert.equal(restored.data.store.tasks.length, 2000);
  assert.equal(restored.data.store.events.length, 3000);
  const restoredRaw = restoredStorage.getItem('dayclear.store.v1');
  assert.ok(restoredRaw.length > 3_000_000);
  assert.ok(restoredRaw.length < 5 * 1024 * 1024);

  // Wiederherstellen im vollen Speicher wirft einen verständlichen Fehler und lässt den Speicher heil.
  const fullStorage = memoryStorage({ ...Object.fromEntries(Array.from({ length: 1 }, () => ['dayclear.store.v1', raw])), keep: '1' });
  fullStorage.setItem = () => {
    const error = new Error('QuotaExceededError');
    error.name = 'QuotaExceededError';
    throw error;
  };
  assert.equal(publicStore.saveState(state), false, 'Voller Speicher führt nicht zum Absturz.');
  assert.throws(
    () => applyPublicBackup(inspected.backup, { storage: fullStorage }),
    /Speicher im Browser ist voll oder gesperrt/,
  );
  assert.equal(fullStorage.getItem('dayclear.store.v1'), raw, 'Der alte Stand bleibt erhalten.');
  assert.equal(fullStorage.getItem('keep'), '1');
});
