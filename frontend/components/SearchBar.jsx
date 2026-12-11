import {useRef, useState} from 'react';
import {Icon} from '../icons.jsx';
import {COLORS} from '../lib/colors.js';
import {useBackClose} from '../lib/mobile.js';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');
const TYPES = [['checklist', 'Lists', 'checklist'], ['images', 'Images', 'image'], ['reminders', 'Reminders', 'bell']];

/** Search pill with Keep-style suggestion chips (type, colour, label) while focused. */
export function SearchBar({query, setQuery, filters, setFilters, labels, inputRef, mobileOpen, setMobileOpen}) {
  const [focused, setFocused] = useState(false);
  const box = useRef(null);
  const labelName = (id) => labels.find((l) => l.id === id)?.name || 'Label';
  const toggle = (key, value) => setFilters({...filters, [key]: filters[key] === value ? undefined : value});
  const active = [
    filters.type && {key: 'type', text: TYPES.find((t) => t[0] === filters.type)?.[1]},
    filters.color && {key: 'color', text: COLORS.find((c) => c[0] === filters.color)?.[1]},
    filters.label && {key: 'label', text: labelName(filters.label)},
  ].filter(Boolean);
  const showPanel = focused && (!query || active.length < 3);
  const clear = () => { setQuery(''); setFilters({}); setMobileOpen(false); inputRef.current?.blur(); };
  // Phones: Back closes the full-width search first.
  useBackClose(mobileOpen, clear);

  return (
    <div className={`search-wrap${mobileOpen ? ' mobile-open' : ''}`} ref={box}
      onFocus={() => setFocused(true)} onBlur={(e) => { if (!box.current.contains(e.relatedTarget)) setFocused(false); }}>
      <button type="button" className="icon-btn search-toggle" aria-label="Search" onClick={() => { setMobileOpen(true); setTimeout(() => inputRef.current?.focus(), 0); }}>
        <Icon name="search" /><span className="search-toggle-text" aria-hidden="true">Search your notes</span>
      </button>
      <div className="search" role="search">
        <Icon name="search" className="search-icon" />
        {active.map((f) => (
          <button key={f.key} type="button" className="chip removable" aria-label={`Remove filter ${f.text}`} onClick={() => setFilters({...filters, [f.key]: undefined})}>
            {f.text} <Icon name="close" size={14} />
          </button>
        ))}
        <input ref={inputRef} type="search" placeholder="Search your notes" aria-label="Search notes" value={query} maxLength={200} autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); clear(); } }} />
        {!query && !active.length && !focused && <kbd className="search-hint" aria-hidden="true">{MAC ? '⌘ K' : 'Ctrl K'}</kbd>}
        {(query || active.length > 0 || mobileOpen) && (
          <button type="button" className="icon-btn small" aria-label="Clear search" onClick={clear}><Icon name="close" size={18} /></button>
        )}
      </div>
      {showPanel && (
        <div className="search-panel" role="group" aria-label="Search filters">
          <p className="panel-title">Types</p>
          <div className="panel-row">
            {TYPES.map(([id, text, icon]) => (
              <button key={id} type="button" className={`filter-chip${filters.type === id ? ' on' : ''}`} aria-pressed={filters.type === id} onClick={() => toggle('type', id)}>
                <Icon name={icon} size={20} />{text}
              </button>
            ))}
          </div>
          <p className="panel-title">Colors</p>
          <div className="panel-row">
            {COLORS.filter(([k]) => k !== 'default').map(([key, name]) => (
              <button key={key} type="button" className={`swatch note-${key}${filters.color === key ? ' selected' : ''}`} aria-label={name} title={name}
                aria-pressed={filters.color === key} onClick={() => toggle('color', key)}>
                {filters.color === key && <Icon name="check" size={16} />}
              </button>
            ))}
          </div>
          {labels.length > 0 && (
            <>
              <p className="panel-title">Labels</p>
              <div className="panel-row wrap">
                {labels.map((l) => (
                  <button key={l.id} type="button" className={`filter-chip${filters.label === l.id ? ' on' : ''}`} aria-pressed={filters.label === l.id} onClick={() => toggle('label', l.id)}>
                    <Icon name="label" size={18} />{l.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
