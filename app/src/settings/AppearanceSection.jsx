import { useEffect, useState } from 'react';
import { Palette, ShieldCheck } from 'lucide-react';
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
            subtitle="Ruhige dunkle Silber-Optik – mit zwei Komfortschaltern."
          />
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
          <p className="settings-note">
            <ShieldCheck size={14} aria-hidden="true" />
            Die Einstellungen gelten nur auf diesem Gerät und werden lokal gespeichert.
          </p>
        </section>
  );
}
