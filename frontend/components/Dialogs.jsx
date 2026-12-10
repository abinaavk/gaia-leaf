import {useEffect, useRef, useState} from 'react';
import {Icon} from '../icons.jsx';
import {imageUrl} from '../api.js';
import {useApp} from '../context.js';

/** Generic modal with focus trap, Esc to close and focus restore. */
export function Dialog({title, onClose, children, className = ''}) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    ref.current.querySelector('input, button:not(.dialog-close)')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.querySelector('.lightbox, [data-popover]')) { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab') {
        const items = [...ref.current.querySelectorAll('button:not([disabled]), input, [href]')];
        if (!items.length) return;
        const [a, z] = [items[0], items[items.length - 1]];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); previous?.focus?.({preventScroll: true}); };
  }, [onClose]);
  return (
    <div className="modal-backdrop dim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`dialog ${className}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({title, message, confirm, onConfirm, onClose}) {
  return (
    <Dialog title={title} onClose={onClose} className="small">
      <p>{message}</p>
      <div className="dialog-actions">
        <button type="button" className="btn text" onClick={onClose}>Cancel</button>
        <button type="button" className="btn danger" onClick={() => { onClose(); onConfirm(); }}>{confirm}</button>
      </div>
    </Dialog>
  );
}

export function LabelsDialog({onClose}) {
  const app = useApp();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const add = async () => {
    if (!name.trim()) return;
    const label = await app.createLabel(name.trim(), (m) => setError(m));
    if (label) { setName(''); setError(''); }
  };
  return (
    <Dialog title="Edit labels" onClose={onClose} className="labels-dialog">
      <div className="label-row">
        <Icon name="plus" size={20} />
        <input type="text" placeholder="Create new label" aria-label="New label name" value={name} maxLength={80}
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
        <button type="button" className="icon-btn" aria-label="Create label" onClick={add} disabled={!name.trim()}><Icon name="check" size={20} /></button>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <ul className="label-edit-list">
        {app.labels.map((l) => <LabelRow key={l.id} label={l} />)}
      </ul>
      {!app.labels.length && <p className="muted pad">No labels yet.</p>}
      <div className="dialog-actions"><button type="button" className="btn text" onClick={onClose}>Done</button></div>
    </Dialog>
  );
}

function LabelRow({label}) {
  const app = useApp();
  const [value, setValue] = useState(label.name);
  const rename = () => { if (value.trim() && value.trim() !== label.name) app.renameLabel(label.id, value.trim()).then((ok) => { if (!ok) setValue(label.name); }); else setValue(label.name); };
  return (
    <li className="label-row">
      <Icon name="label" size={20} />
      <input type="text" aria-label={`Rename label ${label.name}`} value={value} maxLength={80} onChange={(e) => setValue(e.target.value)} onBlur={rename}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <button type="button" className="icon-btn" aria-label={`Delete label ${label.name}`} title="Delete label" onClick={() => app.deleteLabel(label)}><Icon name="trash" size={20} /></button>
    </li>
  );
}

const SHORTCUTS = [
  ['c', 'New note'], ['l', 'New list'], ['/ or Ctrl+K', 'Search'], ['Esc', 'Close and save'], ['Ctrl+Enter', 'Save and close'],
  ['g then n', 'Go to Notes'], ['g then a', 'Go to Archive'], ['j / k', 'Next / previous note'], ['Enter', 'Open focused note'],
  ['e', 'Archive focused note'], ['#', 'Delete focused note'], ['p', 'Pin focused note'], ['Alt + arrows', 'Move focused note'],
  ['Ctrl+Z', 'Undo in a note'], ['Ctrl+Shift+Z', 'Redo in a note'], ['?', 'This help'],
];
export function ShortcutsDialog({onClose}) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose}>
      <dl className="shortcuts">
        {SHORTCUTS.map(([keys, text]) => (<div key={keys}><dt>{keys.split(' ').map((k, i) => (/^(or|then)$/.test(k) ? <span key={i}> {k} </span> : <kbd key={i}>{k}</kbd>))}</dt><dd>{text}</dd></div>))}
      </dl>
      <div className="dialog-actions"><button type="button" className="btn text" onClick={onClose}>Close</button></div>
    </Dialog>
  );
}

export function Lightbox({ids, current, onClose, onNavigate}) {
  const at = ids.indexOf(current);
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    ref.current.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose(); }
      else if (e.key === 'ArrowRight' && at < ids.length - 1) onNavigate(ids[at + 1]);
      else if (e.key === 'ArrowLeft' && at > 0) onNavigate(ids[at - 1]);
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); previous?.focus?.({preventScroll: true}); };
  }, [at, ids, onClose, onNavigate]);
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Image viewer" ref={ref} tabIndex={-1} onClick={onClose}>
      <button type="button" className="icon-btn lb-close" aria-label="Close image" onClick={onClose}><Icon name="close" /></button>
      {at > 0 && <button type="button" className="icon-btn lb-prev" aria-label="Previous image" onClick={(e) => { e.stopPropagation(); onNavigate(ids[at - 1]); }}><Icon name="chevronRight" className="flip" /></button>}
      <img src={imageUrl(current)} alt={`Image ${at + 1} of ${ids.length}`} onClick={(e) => e.stopPropagation()} />
      {at < ids.length - 1 && <button type="button" className="icon-btn lb-next" aria-label="Next image" onClick={(e) => { e.stopPropagation(); onNavigate(ids[at + 1]); }}><Icon name="chevronRight" /></button>}
    </div>
  );
}
