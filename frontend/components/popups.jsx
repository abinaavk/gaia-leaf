import {useMemo, useRef, useState} from 'react';
import {Icon} from '../icons.jsx';
import {COLORS} from '../lib/colors.js';
import {fromLocalInput, quickReminders, toLocalInput, formatReminder} from '../lib/time.js';

export function Palette({value, onPick}) {
  return (
    <div className="palette" role="radiogroup" aria-label="Note color">
      {COLORS.map(([key, name]) => (
        <button key={key} type="button" role="radio" aria-checked={value === key} aria-label={name} title={name}
          className={`swatch note-${key}${value === key ? ' selected' : ''}`} onClick={() => onPick(key)}>
          {value === key && <Icon name="check" size={16} />}
        </button>
      ))}
    </div>
  );
}

export function ReminderPicker({note, onSet, onClear, onClose}) {
  const [custom, setCustom] = useState(() => toLocalInput(note.reminder_at ? new Date(note.reminder_at) : new Date(Date.now() + 3600e3)));
  const [repeat, setRepeat] = useState(note.reminder_repeat || '');
  const [showCustom, setShowCustom] = useState(false);
  const quick = useMemo(() => quickReminders(), []);
  const choose = (date) => { onSet(date.toISOString(), repeat || null); onClose(); };
  return (
    <div className="reminder-picker">
      <p className="pop-title">Remind me</p>
      {note.reminder_at && <p className="pop-sub">Currently {formatReminder(note.reminder_at)}{note.reminder_repeat ? `, repeats ${note.reminder_repeat}` : ''}</p>}
      {quick.map((o) => (
        <button key={o.id} type="button" className="menu-item" onClick={() => choose(o.date)}>
          <span>{o.label}</span><span className="muted">{o.date.toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit'})}</span>
        </button>
      ))}
      {!showCustom && <button type="button" className="menu-item" onClick={() => setShowCustom(true)}><span><Icon name="clock" size={18} /> Pick date &amp; time</span></button>}
      {showCustom && (
        <div className="custom-reminder">
          <label>Date and time<input type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} /></label>
          <button type="button" className="btn primary" disabled={!custom} onClick={() => choose(new Date(fromLocalInput(custom)))}>Save</button>
        </div>
      )}
      <label className="repeat-row">Repeat
        <select value={repeat} onChange={(e) => setRepeat(e.target.value)}>
          <option value="">Does not repeat</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
        </select>
      </label>
      {note.reminder_at && <button type="button" className="menu-item danger" onClick={() => { onClear(); onClose(); }}>Remove reminder</button>}
    </div>
  );
}

export function LabelPicker({labels, selected, onToggle, onCreate}) {
  const [filter, setFilter] = useState('');
  const name = filter.trim();
  const shown = labels.filter((l) => l.name.toLowerCase().includes(name.toLowerCase()));
  const exists = labels.some((l) => l.name.toLowerCase() === name.toLowerCase());
  return (
    <div className="label-picker">
      <p className="pop-title">Label note</p>
      <input className="pop-input" type="text" placeholder="Enter label name" aria-label="Search or create label" value={filter} maxLength={80}
        onChange={(e) => setFilter(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && name && !exists) { e.preventDefault(); onCreate(name); setFilter(''); } }} />
      <div className="label-list">
        {shown.map((l) => (
          <label key={l.id} className="check-row">
            <input type="checkbox" checked={selected.includes(l.id)} onChange={() => onToggle(l.id)} /> <span>{l.name}</span>
          </label>
        ))}
        {!shown.length && !name && <p className="muted pad">No labels yet. Type a name to create one.</p>}
      </div>
      {name && !exists && (
        <button type="button" className="menu-item" onClick={() => { onCreate(name); setFilter(''); }}>
          <span><Icon name="plus" size={18} /> Create “{name}”</span>
        </button>
      )}
    </div>
  );
}

export function Menu({items, onClose}) {
  return (
    <div className="menu" role="menu">
      {items.filter(Boolean).map((item) => (
        <button key={item.label} type="button" role="menuitem" className={`menu-item${item.danger ? ' danger' : ''}`} disabled={item.disabled}
          onClick={() => { if (!item.keepOpen) onClose(); item.onClick(); }}>
          {item.icon && <Icon name={item.icon} size={18} />}<span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

export function FilePicker({onFiles, children, label = 'Add image', className = 'icon-btn'}) {
  const input = useRef(null);
  return (
    <>
      <button type="button" className={className} aria-label={label} title={label} onClick={() => input.current.click()}>{children}</button>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden
        onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
    </>
  );
}
