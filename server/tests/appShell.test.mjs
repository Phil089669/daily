import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { readAppSource } from './appSource.mjs';
import { finishIntroMeta, introDue } from '../../app/src/app/onboarding.js';
import { rolePreset } from '../../app/src/modules.js';
import { whenIdle } from '../../app/src/app/idle.js';

const root = process.cwd();
const source = (file) => readFileSync(path.join(root, file), 'utf8');

test('Sechster Durchgang: Ein Weg beim ersten Start – Wizard entfernt, Profil nur einmal', () => {
  const app = readAppSource();
  const intro = source('app/src/IntroSlides.jsx');

  assert.equal(existsSync(path.join(root, 'app/src/PublicSetupWizard.jsx')), false);
  assert.equal(app.includes('SetupWizard'), false);
  assert.equal(app.includes('finishSetup'), false);
  assert.equal(app.includes('buildPublicSetupChanges'), false);
  assert.equal(source('app/src/publicSetup.js').includes('buildPublicSetupChanges'), false);
  assert.doesNotMatch(app, /if \(!state\.meta\.onboardingDone\)\s*\{/, 'kein Wizard-Gate vor der App');

  // Fresh users see the intro; existing users see it only while their tour is open.
  assert.equal(introDue({ onboardingDone: false }, false), true);
  assert.equal(introDue({ onboardingDone: false }, true), false);
  assert.equal(introDue({ onboardingDone: true, tourDone: false }, false), true);
  assert.equal(introDue({ onboardingDone: true, tourDone: true }, false), false);
  assert.equal(introDue({ ownerName: 'Alt', onboardingDone: true }, false), false);
  assert.equal(introDue({}, true), false);

  // Finishing turns a fresh start into a Schueler preset, existing users stay as they are.
  const fresh = finishIntroMeta({ onboardingDone: false, ownerName: 'Mia', grade: '9' });
  assert.equal(fresh.onboardingDone, true);
  assert.equal(fresh.tourDone, true);
  assert.equal(fresh.role, 'schueler');
  assert.deepEqual(fresh.modules, rolePreset('schueler'));
  assert.equal(fresh.ownerName, 'Mia');
  assert.equal(fresh.grade, '9');
  const existing = finishIntroMeta({
    onboardingDone: true,
    tourDone: false,
    role: 'beruf',
    modules: ['today', 'learn'],
  });
  assert.equal(existing.tourDone, true);
  assert.equal(existing.role, 'beruf');
  assert.deepEqual(existing.modules, ['today', 'learn']);

  // App uses the helpers and shows the intro directly; grade and name are asked once.
  assert.match(app, /useState\(\(\) => introDue\(state\.meta\)\)/);
  assert.match(app, /finishIntroMeta\(previous\.meta\)/);
  assert.match(app, /rememberIntroSeen\(\)/);
  assert.equal(intro.includes('dc-intro-name'), false);
  assert.equal(intro.includes('dc-intro-grade'), false);
  assert.equal((intro.match(/index: '0[1-3]'/g) || []).length, 0, 'kein Mehrschritt-Ablauf mehr');
  assert.match(intro, /data-intro-step="start"/);
  assert.match(app, /<IntroSlides onDone=\{finishIntro\} onAddFirstTask=\{addFirstTask\} \/>/);
  assert.match(intro, /const skipIntro = \(\) => \{[\s\S]{0,60}onDone\(\);[\s\S]{0,10}\};/);
  assert.match(intro, /className="dc-intro__skip" onClick=\{skipIntro\}/);
  assert.doesNotMatch(source('app/src/app/onboarding.js'), /window\.localStorage\.setItem\((?!INTRO_STORAGE_KEY)/);
});

test('Sechster Durchgang: Einstellungen werden im Leerlauf vorgeladen', () => {
  const app = readAppSource();
  const hooks = source('app/src/app/hooks.js');
  const lazy = source('app/src/app/lazyViews.js');
  const idle = source('app/src/app/idle.js');

  assert.match(app, /useSettingsPrefetch\(!showIntro\)/);
  assert.match(hooks, /export function useSettingsPrefetch\(active\)/);
  assert.match(hooks, /return whenIdle\(\(\) => \{[\s\S]{0,80}void prefetchSettingsView\(\);/);
  assert.match(lazy, /const loadSettingsView = \(\) => import\('\.\.\/PublicSettingsView\.jsx'\);/);
  assert.match(lazy, /export const SettingsView = lazy\(loadSettingsView\);/);
  assert.match(lazy, /export function prefetchSettingsView\(\) \{[\s\S]{0,120}loadSettingsView\(\)\.catch/);
  assert.match(idle, /window\.requestIdleCallback\(\(\) => task\(\), \{ timeout \}\)/);
  assert.match(idle, /window\.setTimeout\(\(\) => task\(\), fallbackDelay\)/);

  // Idle callback receives a timeout and cleanup cancels it.
  const calls = [];
  const previousWindow = globalThis.window;
  globalThis.window = {
    requestIdleCallback: (cb, options) => {
      calls.push({ cb, options });
      return 11;
    },
    cancelIdleCallback: (id) => calls.push({ cancelled: id }),
  };
  try {
    const cleanup = whenIdle(() => calls.push('ran'));
    assert.equal(calls[0].options.timeout, 3000);
    calls[0].cb();
    assert.ok(calls.includes('ran'));
    cleanup();
    assert.deepEqual(calls.at(-1), { cancelled: 11 });
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('Sechster Durchgang: App.jsx ist in klare Teile zerlegt, ohne Render-Duplikate', () => {
  const appFile = source('app/src/App.jsx');
  const app = readAppSource();
  const lines = appFile.split('\n').length;
  assert.ok(lines < 1200, `App.jsx bleibt übersichtlich (${lines} Zeilen).`);

  const parts = [
    'app/src/app/lazyViews.js',
    'app/src/app/idle.js',
    'app/src/app/onboarding.js',
    'app/src/app/hooks.js',
    'app/src/app/ids.js',
    'app/src/app/AppNotices.jsx',
    'app/src/app/AppViews.jsx',
    'app/src/app/AppOverlays.jsx',
    'app/src/app/useAiQuotaActions.js',
    'app/src/app/useAutoBackup.js',
    'app/src/app/useLearningActions.js',
  ];
  for (const part of parts) {
    assert.ok(existsSync(path.join(root, part)), `${part} fehlt.`);
    assert.ok(source(part).trim().length > 0, `${part} ist leer.`);
  }
  assert.ok(readdirSync(path.join(root, 'app/src/app')).length >= parts.length);

  // App composes the parts; views, banners and overlays live in their own files.
  assert.match(appFile, /import AppNotices from '\.\/app\/AppNotices\.jsx';/);
  assert.match(appFile, /import AppViews from '\.\/app\/AppViews\.jsx';/);
  assert.match(appFile, /import AppOverlays from '\.\/app\/AppOverlays\.jsx';/);
  assert.match(appFile, /<AppNotices[\s\S]{0,1200}\/>/);
  assert.match(appFile, /<AppViews[\s\S]{0,8000}\/>/);
  assert.match(appFile, /<AppOverlays[\s\S]{0,2000}\/>/);
  assert.equal(appFile.includes('<TodayPage'), false);
  assert.equal(appFile.includes('<SettingsView'), false);
  assert.equal(appFile.includes('<ReminderToast'), false);
  assert.equal(appFile.includes('<ConfirmDialog'), false);
  assert.equal(appFile.includes('lazy(() =>'), false);
  assert.match(app, /<TodayPage/);
  assert.match(app, /<SettingsView/);
  assert.match(app, /<ReminderToast/);
  assert.match(app, /<ConfirmDialog/);
  assert.match(app, /const StudyReadinessCards = lazy\(\(\) => import\('\.\/StudyReadinessCards\.jsx'\)\)|StudyReadinessCards = lazy/);
  assert.match(appFile, /<Topbar/);
  assert.match(appFile, /<BottomNav/);
  assert.match(appFile, /<footer className="app-footer">/);

  // Domain logic lives in hooks, not in App.jsx.
  assert.match(appFile, /useAiQuotaActions\(state, setState, mutate\)/);
  assert.match(appFile, /useAutoBackup\(\{ state, setConfirm \}\)/);
  assert.match(appFile, /useLearningActions\(\{/);
  assert.equal(appFile.includes('createAiQuotaQueue'), false);
  assert.equal(appFile.includes('runDailyAutoBackup'), false);
  assert.equal(appFile.includes('savePracticeRound'), false);
  assert.match(source('app/src/app/useAiQuotaActions.js'), /createAiQuotaQueue\(state\.aiQuota\)/);
  assert.match(source('app/src/app/useAiQuotaActions.js'), /const runAiAction = async \(kind, task\)/);
  assert.match(source('app/src/app/useAutoBackup.js'), /runDailyAutoBackup\(\{ storage: window\.localStorage \}\)/);
  assert.match(source('app/src/app/useLearningActions.js'), /await import\('\.\.\/practiceRound\.js'\)/);

  // The material dialog keeps its open state across the lazy chunk load.
  const views = source('app/src/app/AppViews.jsx');
  assert.match(
    views,
    /renderPublicMaterialModal=\{[\s\S]{0,120}<Suspense fallback=\{null\}>[\s\S]{0,80}<PublicMaterialAddModal/,
    'eigene Suspense-Grenze um den lazy Materialdialog',
  );
});
