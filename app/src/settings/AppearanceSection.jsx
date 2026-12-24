import { useEffect, useState } from 'react';
import { Keyboard, Palette, ShieldCheck, Sun } from 'lucide-react';
import CardHead from '../../../src/components/CardHead.jsx';
import { applyAppearance, loadAppearance, saveAppearance } from '../publicAppearance.js';
import SettingsSwitch from './SettingsSwitch.jsx';

export default function AppearanceSection() {
  const [appearance, setAppearance] = useState(() => loadAppearance());

  useEffect(() => {
    applyAppearance(appearance);
  }, [appearance]);

  const updateAppearance = (patch) => {
    const next = { ...appearance, ...patch };
    setAppearance(next);
    saveAppearance(next);
    applyAppearance(next);
  };

  return (
        <section className="card glass settings-section" aria-labelledby="appearance-title" data-settings-appearance="true">
          <CardHead
            icon={Palette}
            tone="violet"
            titleId="appearance-title"
            title="Darstellung"
            subtitle="Ruhige Silber-Optik, dunkel oder hell – plus Komfortschalter."
          />
          <div className="settings-row settings-row--toggle">
            <div className="settings-row__text">
              <strong id="appearance-theme-label">Helles Theme</strong>
              <p>Grauweiße, ruhige Optik statt Dunkelgrau. Gilt nur auf diesem Gerät.</p>
            </div>
            <SettingsSwitch
              checked={appearance.theme === 'light'}
              onChange={(value) => updateAppearance({ theme: value ? 'light' : 'dark' })}
              labelledBy="appearance-theme-label"
            />
          </div>
          <div className="settings-row settings-row--toggle">
            <div className="settings-row__text">
              <strong id="appearance-motion-label">Bewegung reduzieren</strong>
              <p>Blendet Animationen und weiche Übergänge aus.</p>
            </div>
            <SettingsSwitch
              checked={appearance.reduceMotion}
              onChange={(value) => updateAppearance({ reduceMotion: value })}
              labelledBy="appearance-motion-label"
            />
          </div>
          <div className="settings-row settings-row--toggle">
            <div className="settings-row__text">
              <strong id="appearance-contrast-label">Hoher Kontrast</strong>
              <p>Hellt Hilfstexte und Linien auf, damit alles leichter lesbar bleibt.</p>
            </div>
            <SettingsSwitch
              checked={appearance.highContrast}
              onChange={(value) => updateAppearance({ highContrast: value })}
              labelledBy="appearance-contrast-label"
            />
          </div>
          <div className="settings-shortcuts" data-settings-shortcuts>
            <strong className="settings-shortcuts__title">
              <Keyboard size={15} aria-hidden="true" />
              Tastaturkürzel am Desktop
            </strong>
            <ul className="settings-shortcuts__list">
              <li>
                <span className="settings-shortcuts__keys">
                  <kbd>Strg</kbd>
                  <span>+</span>
                  <kbd>K</kbd>
                  <span className="settings-shortcuts__or">oder</span>
                  <kbd>/</kbd>
                </span>
                <span>Suche öffnen</span>
              </li>
              <li>
                <span className="settings-shortcuts__keys">
                  <kbd>N</kbd>
                </span>
                <span>Neue Aufgabe anlegen</span>
              </li>
            </ul>
            <p className="settings-note">
              <Sun size={14} aria-hidden="true" />
              Nur am Desktop (ab 960 px). In Eingabefeldern und offenen Dialogen sind die Kürzel aus.
            </p>
          </div>
          <p className="settings-note">
            <ShieldCheck size={14} aria-hidden="true" />
            Die Einstellungen gelten nur auf diesem Gerät und werden lokal gespeichert.
          </p>
        </section>
  );
}
