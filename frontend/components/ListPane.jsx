import {Icon} from '../icons.jsx';
import {useApp} from '../context.js';
import {COLORS} from '../lib/colors.js';
import {PopButton} from './Popover.jsx';
import {SettingsPanel} from './Settings.jsx';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');
const TYPES = [['checklist', 'Lists', 'checklist'], ['images', 'Images', 'image'], ['reminders', 'Reminders', 'bell']];
const VIEWS = [['notes', 'Notes', '#/', 'note'], ['reminders', 'Reminders', '#/reminders', 'bell'], ['archive', 'Archive', '#/archive', 'archive'], ['trash', 'Trash', '#/trash', 'trash']];

function Filters({filters, setFilters}) {
  const toggle = (key, value) => setFilters({...filters, [key]: filters[key] === value ? undefined : value});
  return (
    <div className="filters" role="group" aria-label="Search filters">
      <p className="pop-title">Show only</p>
      <div className="filter-row">
        {TYPES.map(([id, text, icon]) => (
          <button key={id} type="button" className={`chip${filters.type === id ? ' on' : ''}`} aria-pressed={filters.type === id} onClick={() => toggle('type', id)}>
            <Icon name={icon} size={16} />{text}
          </button>
        ))}
      </div>
      <p className="pop-title">Color</p>
      <div className="filter-row">
        {COLORS.filter(([k]) => k !== 'default').map(([key, name]) => (
          <button key={key} type="button" className={`swatch note-${key}${filters.color === key ? ' selected' : ''}`} aria-label={name} title={name}
            aria-pressed={filters.color === key} onClick={() => toggle('color', key)}>
            {filters.color === key && <Icon name="check" size={16} />}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Left pane (the whole screen on phones): brand and new-note buttons, search, views, labels and the notes. */
export function ListPane({route, query, setQuery, filters, setFilters, searchRef, onNew, dueCount, banners, children, busy, hidden}) {
  const app = useApp();
  const labelName = (id) => app.labels.find((l) => l.id === id)?.name;
  const active = [
    filters.type && {key: 'type', text: TYPES.find((t) => t[0] === filters.type)?.[1]},
    filters.color && {key: 'color', text: COLORS.find((c) => c[0] === filters.color)?.[1]},
  ].filter(Boolean);
  const showTags = ['notes', 'label'].includes(route.name);
  const current = route.name === 'label' ? 'notes' : route.name;
  const clear = () => { setQuery(''); setFilters({}); searchRef.current?.blur(); };

  return (
    <aside className="list" aria-label="Notes list" inert={hidden || undefined}>
      <header className="list-head">
        <div className="brand">
          <a href="#/" className="brand-name" aria-label="Gaia Leaf, all notes"><h1>Gaia Leaf<span>.</span></h1></a>
          {busy && <span className="busy" aria-label="Loading" role="status" />}
          <div className="brand-acts">
            <PopButton icon={<Icon name="settings" size={20} />} label="Settings" buttonClass="icon-btn" popClass="settings-pop">
              {(close) => <SettingsPanel close={close} />}
            </PopButton>
            <button type="button" className="icon-btn new-list" aria-label="New list" title="New list (l)" onClick={() => onNew('checklist')}><Icon name="checklist" size={20} /></button>
            <button type="button" className="new" onClick={() => onNew('text')} title="New note (c)"><Icon name="plus" size={18} />New</button>
          </div>
        </div>

        <div className="search" role="search">
          <Icon name="search" size={18} className="search-icon" />
          <input ref={searchRef} type="search" placeholder={route.name === 'label' && labelName(route.id) ? `Search in ${labelName(route.id)}` : 'Search your notes'}
            aria-label="Search notes" value={query} maxLength={200} autoComplete="off" enterKeyHint="search"
            onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); clear(); } }} />
          {!query && !active.length && <kbd className="search-hint" aria-hidden="true">{MAC ? '⌘K' : 'Ctrl K'}</kbd>}
          {(query || active.length > 0) && <button type="button" className="icon-btn small" aria-label="Clear search" onClick={clear}><Icon name="close" size={16} /></button>}
          <PopButton icon={<Icon name="filter" size={18} />} label="Filters" buttonClass={`icon-btn small${active.length ? ' on' : ''}`} popClass="filters-pop">
            {() => <Filters filters={filters} setFilters={setFilters} />}
          </PopButton>
        </div>
        {active.length > 0 && (
          <div className="active-filters">
            {active.map((f) => (
              <button key={f.key} type="button" className="chip on" aria-label={`Remove filter ${f.text}`} onClick={() => setFilters({...filters, [f.key]: undefined})}>
                {f.text}<Icon name="close" size={14} />
              </button>
            ))}
          </div>
        )}

        <nav className="views" aria-label="Main">
          {VIEWS.map(([name, text, href, icon]) => (
            <a key={name} href={href} className={`view${current === name ? ' on' : ''}`} aria-current={current === name ? 'page' : undefined}>
              <Icon name={icon} size={16} /><span>{text}</span>
              {name === 'reminders' && dueCount > 0 && <span className="badge" aria-label={`${dueCount} due`}>{dueCount}</span>}
            </a>
          ))}
        </nav>

        {showTags && (
          <div className="tags" role="group" aria-label="Labels">
            <a href="#/" className={`tag-btn${route.name === 'notes' ? ' on' : ''}`} aria-current={route.name === 'notes' ? 'page' : undefined}>All</a>
            {app.labels.map((l) => (
              <a key={l.id} href={`#/label/${l.id}`} className={`tag-btn${route.name === 'label' && route.id === l.id ? ' on' : ''}`}
                aria-current={route.name === 'label' && route.id === l.id ? 'page' : undefined}>{l.name}</a>
            ))}
            <button type="button" className="tag-btn edit" onClick={app.editLabels} aria-label={app.labels.length ? 'Edit labels' : 'New label'} title="Edit labels">
              <Icon name={app.labels.length ? 'edit' : 'plus'} size={14} />{!app.labels.length && 'Label'}
            </button>
          </div>
        )}
      </header>

      <div className="list-body" id="main" tabIndex={-1}>
        {banners}
        {children}
      </div>

      <div className="fab" role="group" aria-label="Create">
        <button type="button" className="fab-small" aria-label="New list" onClick={() => onNew('checklist')}><Icon name="checklist" size={22} /></button>
        <button type="button" className="fab-main" onClick={() => onNew('text')}><Icon name="plus" size={22} />New note</button>
      </div>
    </aside>
  );
}
