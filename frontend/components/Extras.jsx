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
  notes: ['Notes you add appear here', 'Press “c” or use the bar above to write your first note.'],
  label: ['No notes with this label yet', 'Add this label to a note from its menu.'],
  archive: ['Your archived notes appear here', 'Archive notes you want to keep but not see every day.'],
  trash: ['No notes in Trash', 'Deleted notes stay here for 7 days.'],
  reminders: ['Notes with upcoming reminders appear here', 'Use the bell on any note to set one.'],
  search: ['No matching notes', 'Try different words or remove a filter.'],
};
export function EmptyState({kind}) {
  const [title, text] = EMPTY[kind] || EMPTY.notes;
  return (
    <div className="empty">
      <Illustration kind={kind === 'search' ? 'search' : kind === 'label' ? 'notes' : kind} />
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

export function Skeletons() {
  return (
    <div className="masonry skeleton" aria-busy="true" aria-label="Loading notes">
      {[0, 1, 2].map((c) => (
        <div className="column" key={c}>
          {[0, 1].map((r) => <div className="card skel" key={r}><div className="bar w60" /><div className="bar" /><div className="bar w80" />{(c + r) % 2 === 0 && <div className="bar" />}</div>)}
        </div>
      ))}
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
