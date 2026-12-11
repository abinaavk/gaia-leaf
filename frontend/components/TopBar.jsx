import {useRef, useState} from 'react';
import {Icon, Logo} from '../icons.jsx';
import {PopButton} from './Popover.jsx';
import {SearchBar} from './SearchBar.jsx';
import {useApp} from '../context.js';
import {offlineEnabled, setOfflineEnabled} from '../lib/offline.js';

function SettingsPanel({close}) {
  const app = useApp();
  const {settings} = app;
  const file = useRef(null);
  const [offline, setOffline] = useState(offlineEnabled);
  const radio = (key, options) => (
    <div className="seg" role="radiogroup" aria-label={key}>
      {options.map(([value, text]) => (
        <button key={value} type="button" role="radio" aria-checked={settings[key] === value} className={settings[key] === value ? 'on' : ''}
          onClick={() => app.saveSettings({[key]: value})}>{text}</button>
      ))}
    </div>
  );
  return (
    <div className="settings-panel">
      <p className="pop-title">Theme</p>
      {radio('theme', [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']])}
      <p className="pop-title">Density</p>
      {radio('density', [['comfortable', 'Comfortable'], ['compact', 'Compact']])}
      <label className="check-row spaced">
        <input type="checkbox" checked={settings.move_completed} onChange={(e) => app.saveSettings({move_completed: e.target.checked})} />
        <span>Move checked items to the bottom</span>
      </label>
      <label className="check-row spaced">
        <input type="checkbox" checked={offline} onChange={(e) => {
          setOffline(e.target.checked); setOfflineEnabled(e.target.checked);
        }} />
        <span>Keep notes on this device for offline use</span>
      </label>
      <div className="divider" />
      <button type="button" className="menu-item phone-only" onClick={() => { close(); app.refresh(); }}><Icon name="refresh" size={18} /><span>Refresh</span></button>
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

export function TopBar({query, setQuery, filters, setFilters, inputRef, loading}) {
  const app = useApp();
  const [mobileSearch, setMobileSearch] = useState(false);
  const list = app.settings.view === 'list';
  return (
    <header className={`topbar${mobileSearch ? ' searching' : ''}`}>
      {/* On phones this row is one rounded search bar: menu, search, view and settings. */}
      <div className="topbar-row">
        <button type="button" className="icon-btn menu-btn" aria-label="Main menu" aria-expanded={app.navExpanded} title={'Main menu (Ctrl+\\)'} onClick={app.toggleNav}><Icon name="menu" /></button>
        <a className="brand" href="#/" aria-label="Gaia Leaf home"><Logo size={32} /><span>Gaia Leaf</span></a>
        <SearchBar query={query} setQuery={setQuery} filters={filters} setFilters={setFilters} labels={app.labels} inputRef={inputRef}
          mobileOpen={mobileSearch} setMobileOpen={setMobileSearch} />
        <div className="top-actions">
          <button type="button" className={`icon-btn refresh-btn${loading ? ' spin' : ''}`} aria-label="Refresh" title="Refresh" onClick={app.refresh}><Icon name="refresh" /></button>
          <button type="button" className="icon-btn" aria-label={list ? 'Grid view' : 'List view'} title={list ? 'Grid view' : 'List view'}
            onClick={() => app.saveSettings({view: list ? 'grid' : 'list'})}><Icon name={list ? 'grid' : 'list'} /></button>
          <PopButton icon={<Icon name="settings" />} label="Settings" popClass="settings-pop">
            {(close) => <SettingsPanel close={close} />}
          </PopButton>
        </div>
      </div>
    </header>
  );
}
