import {useRef, useState} from 'react';
import {Icon} from '../icons.jsx';
import {useApp} from '../context.js';
import {offlineEnabled, setOfflineEnabled} from '../lib/offline.js';

/** Theme, list and writing preferences, export / import and sign out. */
export function SettingsPanel({close}) {
  const app = useApp();
  const {settings, prefs} = app;
  const file = useRef(null);
  const [offline, setOffline] = useState(offlineEnabled);
  const seg = (label, value, options, onPick) => (
    <div className="seg-row">
      <span>{label}</span>
      <div className="seg" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onPick(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
  return (
    <div className="settings-panel">
      {seg('Theme', settings.theme, [['light', 'Light'], ['dark', 'Dark'], ['system', 'Auto']], (theme) => app.saveSettings({theme}))}
      {seg('Order', prefs.order, [['custom', 'My order'], ['edited', 'Last edited']], (order) => app.setPrefs({order}))}
      {seg('List', settings.density, [['comfortable', 'Previews'], ['compact', 'Compact']], (density) => app.saveSettings({density}))}
      {seg('Writing', prefs.font, [['serif', 'Serif'], ['sans', 'Sans']], (font) => app.setPrefs({font}))}
      <label className="check-row">
        <input type="checkbox" checked={settings.move_completed} onChange={(e) => app.saveSettings({move_completed: e.target.checked})} />
        <span>Move ticked items to the bottom</span>
      </label>
      <label className="check-row">
        <input type="checkbox" checked={offline} onChange={(e) => { setOffline(e.target.checked); setOfflineEnabled(e.target.checked); }} />
        <span>Keep notes on this device for offline use</span>
      </label>
      <div className="divider" />
      <button type="button" className="menu-item" onClick={() => { close(); app.refresh(); app.sync(); }}><Icon name="refresh" size={18} /><span>Refresh and sync</span></button>
      <a className="menu-item" href="/api/export.zip" download><Icon name="download" size={18} /><span>Export Markdown + images (ZIP)</span></a>
      <a className="menu-item" href="/api/export.json" download><Icon name="download" size={18} /><span>Export everything (JSON)</span></a>
      <button type="button" className="menu-item" onClick={() => file.current.click()}><Icon name="upload" size={18} /><span>Import JSON export…</span></button>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { app.importFile(e.target.files[0]); e.target.value = ''; close(); }} />
      <div className="divider" />
      <button type="button" className="menu-item" onClick={() => { close(); app.showShortcuts(); }}><Icon name="keyboard" size={18} /><span>Keyboard shortcuts</span></button>
      <button type="button" className="menu-item" onClick={() => { close(); app.signOut(); }}><Icon name="logout" size={18} /><span>Sign out</span></button>
    </div>
  );
}
