import {memo} from 'react';
import {Icon} from '../icons.jsx';
import {imageUrl} from '../api.js';
import {useApp} from '../context.js';
import {highlightText} from '../lib/highlight.js';
import {formatReminder, isOverdue} from '../lib/time.js';
import {NoteToolbar} from './NoteToolbar.jsx';

export function Hl({text, query}) {
  if (!query) return text;
  return highlightText(text, query).map((s, i) => (s.mark ? <mark key={i}>{s.text}</mark> : s.text));
}

const MAX_ITEMS = 8;

export const NoteCard = memo(function NoteCard({note, query, section, view, onPointerDown, onKeyNav, dragging}) {
  const app = useApp();
  const trashed = view === 'trash';
  const local = !!note.local; // written offline, not on the server yet
  const open = () => {
    if (app.consumeDrag() || trashed) return;
    if (local) app.toast("This note syncs when you're back online. You can edit it after that.");
    else app.openNote(note.id);
  };
  const long = note.type === 'text' && (note.body.length > 420 || (note.body.match(/\n/g) || []).length > 12);
  const openItems = note.items.filter((i) => !i.checked);
  const doneItems = note.items.filter((i) => i.checked);
  const shown = openItems.slice(0, MAX_ITEMS);
  const hidden = openItems.length - shown.length;
  const images = note.images.slice(0, 4);
  const label = note.title || (note.type === 'text' ? note.body.slice(0, 60) : note.items[0]?.text) || 'Empty note';

  return (
    <article className={`card note-${note.color}${dragging ? ' dragging' : ''}${note.pinned ? ' pinned' : ''}${local ? ' local' : ''}`} data-id={note.id} data-section={section}
      tabIndex={0} aria-label={label} onPointerDown={onPointerDown} onClick={(e) => { if (!e.target.closest('button, input, a, mark')) open(); }}
      onKeyDown={(e) => { if (e.target === e.currentTarget) { if (e.key === 'Enter') open(); else onKeyNav?.(e); } }}>
      {images.length > 0 && (
        <div className={`card-images n${images.length}`}>
          {images.map((img, n) => (
            <button key={img.id} type="button" className="thumb-open" aria-label={`Open image ${n + 1}`} onClick={() => app.openLightbox(note.images.map((i) => i.id), img.id)}>
              <img src={imageUrl(img.id, true)} alt="" loading="lazy" width={img.width} height={img.height} />
            </button>
          ))}
        </div>
      )}
      {!trashed && !local && (
        <button type="button" className={`icon-btn pin-btn${note.pinned ? ' on' : ''}`} aria-pressed={note.pinned}
          aria-label={note.pinned ? 'Unpin note' : 'Pin note'} title={note.pinned ? 'Unpin note' : 'Pin note'} onClick={() => app.togglePin(note.id)}>
          <Icon name="pin" size={20} filled={note.pinned} />
        </button>
      )}
      {note.title && <h3 className="card-title"><Hl text={note.title} query={query} /></h3>}
      {note.type === 'text' && note.body && <p className={`card-body${long ? ' clamped' : ''}`}><Hl text={note.body} query={query} /></p>}
      {note.type === 'checklist' && (
        <ul className="card-items">
          {shown.map((i) => (
            <li key={i.id} className={`indent-${i.indent}`}>
              <input type="checkbox" className="check-box" checked={false} disabled={trashed || local} aria-label={`Mark "${i.text}" done`} onChange={() => app.toggleItem(note.id, i.id)} />
              <span><Hl text={i.text} query={query} /></span>
            </li>
          ))}
          {hidden > 0 && <li className="more-items">+ {hidden} more</li>}
          {doneItems.length > 0 && <li className="more-items">{doneItems.length} completed {doneItems.length === 1 ? 'item' : 'items'}</li>}
        </ul>
      )}
      {(note.reminder_at || note.labels.length > 0 || local) && (
        <div className="chips">
          {local && <span className="chip pending"><Icon name="offline" size={14} />Waiting to sync</span>}
          {note.reminder_at && (
            <span className={`chip reminder${note.reminder_done ? ' done' : ''}${isOverdue(note) ? ' overdue' : ''}`}>
              <Icon name={note.reminder_repeat ? 'repeat' : 'clock'} size={14} />{formatReminder(note.reminder_at)}
            </span>
          )}
          {note.labels.map((l) => <button key={l.id} type="button" className="chip" onClick={() => app.goLabel(l.id)}>{l.name}</button>)}
        </div>
      )}
      {!local && <div className="card-actions">
        {trashed ? (
          <>
            <button type="button" className="icon-btn" aria-label="Restore" title="Restore" onClick={() => app.restore(note.id)}><Icon name="restore" size={20} /></button>
            <button type="button" className="icon-btn" aria-label="Delete forever" title="Delete forever" onClick={() => app.deleteForever(note.id)}><Icon name="trash" size={20} /></button>
          </>
        ) : (
          <NoteToolbar note={note}
            onColor={(color) => app.patch(note.id, {color})}
            onReminder={(at, repeat) => app.setReminder(note.id, at, repeat)}
            onLabels={(ids) => app.setLabels(note.id, ids)}
            onFiles={(files) => app.uploadImages(note.id, files, note.images.length)}
            onArchive={() => app.setArchived(note.id, !note.archived)}
            onTrash={() => app.trash(note.id)} />
        )}
      </div>}
    </article>
  );
});
