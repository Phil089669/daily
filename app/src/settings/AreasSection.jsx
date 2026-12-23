import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Layers,
  LayoutGrid,
  Lock,
  RefreshCw,
} from 'lucide-react';
import CardHead from '../../../src/components/CardHead.jsx';
import SettingsSwitch from './SettingsSwitch.jsx';
import {
  MODULE_CATALOG,
  MODULE_GROUPS,
  ROLES,
  formatModuleList,
  moduleById,
  moduleLabels,
  roleById,
  rolePreset,
} from '../modules.js';
import { ModulePreview, RoleGlyph } from '../moduleUi.jsx';

export default function AreasSection({
  section,
  activeRole,
  selectedModules,
  onChangeRole,
  onApplyRolePreset,
  onToggleModule,
  onMoveModule,
}) {
  const [areasNote, setAreasNote] = useState('');
  return (
      <section className="card glass settings-section settings-areas" aria-labelledby="areas-title">
        <CardHead
          icon={section === 'modules' ? Layers : LayoutGrid}
          tone="blue"
          titleId="areas-title"
          title={section === 'order' ? 'Reihenfolge' : section === 'modules' ? 'Module' : 'Meine Bereiche'}
          subtitle={
            section === 'order'
              ? 'So erscheinen deine Module in der unteren Leiste. „Heute“ bleibt immer an erster Stelle.'
              : section === 'modules'
                ? 'Tippe Module an oder ab. „Heute“ bleibt immer da; das letzte Modul lässt sich nicht abschalten.'
                : 'Rolle wählen und passenden Modul-Vorschlag übernehmen.'
          }
        />

        {section === 'areas' ? (
        <div className="settings-areas__block">
          <div className="settings-areas__head">
            <div>
              <strong>Rolle</strong>
              <p>
                Die Rolle setzt nur einen Vorschlag. Sie schränkt keine Module dauerhaft ein.
              </p>
            </div>
            <span className="pill">{activeRole.label}</span>
          </div>
          <div className="settings-role-grid" role="radiogroup" aria-label="Rolle wählen">
            {ROLES.map((entry) => {
              const selected = activeRole.id === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-settings-role={entry.id}
                  className={`settings-role-card${selected ? ' is-selected' : ''}`}
                  onClick={() => {
                    onChangeRole?.(entry.id);
                    setAreasNote(
                      `Rolle ${entry.label} gewählt. Mit „Rollen-Vorschlag neu laden“ übernimmst du die passenden Module.`,
                    );
                  }}
                >
                  <span className="settings-role-card__icon" aria-hidden="true">
                    <RoleGlyph id={entry.id} size={18} />
                  </span>
                  <span className="settings-role-card__copy">
                    <strong>{entry.label}</strong>
                    <small>{entry.sentence}</small>
                  </span>
                  <span className="settings-role-card__check" aria-hidden="true">
                    {selected ? <Check size={14} strokeWidth={3} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="settings-areas__preset">
            <p>
              <strong>Vorschlag für {activeRole.label}:</strong>{' '}
              {formatModuleList(moduleLabels(rolePreset(activeRole.id)))}
            </p>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => {
                onApplyRolePreset?.();
                setAreasNote(`Rollen-Vorschlag für ${activeRole.label} neu geladen.`);
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Rollen-Vorschlag neu laden
            </button>
          </div>
        </div>
        ) : null}

        {section === 'modules' ? (
        <div className="settings-areas__block">
          <div className="settings-areas__head">
            <div>
              <strong>Module</strong>
              <p>
                Tippe Module an oder ab. „Heute“ bleibt immer da; das letzte Modul lässt sich
                nicht abschalten.
              </p>
            </div>
          </div>
          {['general', 'school'].map((group) => (
            <div key={group} className="settings-module-group">
              <h4>{MODULE_GROUPS[group]}</h4>
              <div className="settings-module-list">
                {MODULE_CATALOG.filter((entry) => entry.group === group).map((entry) => {
                  const selected = selectedModules.includes(entry.id);
                  const locked = Boolean(entry.locked);
                  return (
                    <div
                      key={entry.id}
                      className={`settings-module-row${selected ? ' is-selected' : ''}${
                        locked ? ' is-locked' : ''
                      }`}
                    >
                      <ModulePreview id={entry.id} size="sm" />
                      <div className="settings-module-row__text">
                        <strong id={`settings-module-${entry.id}-label`}>
                          {entry.label}
                          {locked ? <span className="settings-module-lock">Immer dabei</span> : null}
                        </strong>
                        <p>{entry.sentence}</p>
                      </div>
                      <SettingsSwitch
                        checked={selected || locked}
                        onChange={() => onToggleModule?.(entry.id)}
                        labelledBy={`settings-module-${entry.id}-label`}
                        disabled={locked || !onToggleModule}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        ) : null}

        {section === 'order' ? (
        <div className="settings-areas__block">
          <div className="settings-areas__head">
            <div>
              <strong>Reihenfolge</strong>
              <p>
                So erscheinen deine Module in der unteren Leiste. „Heute“ bleibt immer an erster
                Stelle. Mit einer Wischgeste wechselst du zwischen deinen Bereichen.
              </p>
            </div>
          </div>
          <ol className="settings-order-list">
            {selectedModules.map((id, index) => {
              const entry = moduleById(id);
              if (!entry) return null;
              const locked = Boolean(entry.locked);
              const canUp = index > 1;
              const canDown = !locked && index < selectedModules.length - 1;
              return (
                <li key={id} className={`settings-order-item${locked ? ' is-locked' : ''}`}>
                  <span className="settings-order-index" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="settings-order-name">
                    {entry.label}
                    {locked ? <Lock size={12} aria-hidden="true" /> : null}
                  </span>
                  <span className="settings-order-actions">
                    <button
                      type="button"
                      className="icon-btn icon-btn--quiet"
                      aria-label={`${entry.label} nach oben`}
                      title="Nach oben"
                      disabled={!canUp || !onMoveModule}
                      onClick={() => onMoveModule?.(id, -1)}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--quiet"
                      aria-label={`${entry.label} nach unten`}
                      title="Nach unten"
                      disabled={!canDown || !onMoveModule}
                      onClick={() => onMoveModule?.(id, 1)}
                    >
                      <ArrowDown size={15} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        ) : null}

        {areasNote ? (
          <p className="settings-permission-note" role="status">
            {areasNote}
          </p>
        ) : null}
      </section>
  );
}
