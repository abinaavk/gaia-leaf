import {useEffect, useRef, useState} from 'react';
import {Icon, Illustration} from '../icons.jsx';

export function Snackbar({toast, onClose}) {
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!toast || hover) return undefined;
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [toast, hover, onClose]);
  return (
    <div className="snackbar-region" role="status" aria-live="polite" aria-atomic="true">
      {toast && (
        <div className="snackbar" key={toast.id} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
          <span>{toast.message}</span>
          {toast.undo && <button type="button" className="btn text inverse" onClick={() => { onClose(); toast.undo(); }}>Undo</button>}
          <button type="button" className="icon-btn small inverse" aria-label="Dismiss" onClick={onClose}><Icon name="close" size={16} /></button>
        </div>
      )}
    </div>
  );
}

const EMPTY = {
  notes: ['No notes yet', 'Write your first one. Press “c” for a note or “l” for a list.'],
  label: ['Nothing labelled “{label}” yet', 'New notes made here get this label.'],
  archive: ['Nothing archived', 'Archive notes you want to keep but not see every day. On a phone, swipe a note sideways.'],
  trash: ['Trash is empty', 'Deleted notes stay here for 7 days.'],
  reminders: ['No reminders', 'Open a note and use the bell to be reminded about it.'],
  search: ['No matching notes', 'Try other words or remove a filter.'],
};
export function EmptyState({kind, label, onNew}) {
  const [title, text] = (EMPTY[kind] || EMPTY.notes).map((t) => t.replace('{label}', label || ''));
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p>{text}</p>
      {(kind === 'notes' || kind === 'label') && onNew && (
        <button type="button" className="btn primary" onClick={() => onNew('text')}><Icon name="plus" size={18} />New note</button>
      )}
    </div>
  );
}

export function Skeletons() {
  return (
    <div className="notes skeleton" aria-busy="true" aria-label="Loading notes">
      {[0, 1, 2, 3].map((n) => <div className="note skel" key={n}><div className="sk w60" /><div className="sk" /><div className="sk w40" /></div>)}
    </div>
  );
}

export function OfflineScreen({onRetry}) {
  return (
    <main className="login offline">
      <Illustration kind="offline" />
      <h1>You're offline</h1>
      <p className="muted">Gaia Leaf can't reach your server right now. Your notes are safe there — reconnect and try again.</p>
      <button type="button" className="btn primary" onClick={onRetry}>Try again</button>
    </main>
  );
}

export function Banner({tone = 'info', children, actions}) {
  return (
    <div className={`banner ${tone}`} role="status">
      <div className="banner-text">{children}</div>
      <div className="banner-actions">{actions}</div>
    </div>
  );
}
