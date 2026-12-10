import {Icon} from '../icons.jsx';
import {imageUrl} from '../api.js';
import {formatReminder} from '../lib/time.js';
import {AutoText, ChecklistEditor} from './ChecklistEditor.jsx';

/** Title, content, images and chips for a draft. Shared by the take-a-note bar and the editor modal. */
export function NoteBody({draft, set, moveCompleted, autoFocus, onFiles, onRemoveImage, onOpenImage, undoRedo, big = false}) {
  const onKeyDown = (e) => {
    if (!undoRedo) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? undoRedo.redo : undoRedo.undo)(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); undoRedo.redo(); }
  };
  const files = (list) => [...list].filter((f) => f.type.startsWith('image/'));
  const onPaste = (e) => { const f = files(e.clipboardData?.files || []); if (f.length) { e.preventDefault(); onFiles?.(f); } };
  const onDrop = (e) => { const f = files(e.dataTransfer?.files || []); if (f.length) { e.preventDefault(); onFiles?.(f); } };
  const images = [...draft.images.map((i) => ({id: i.id, src: imageUrl(i.id, true), width: i.width, height: i.height, saved: true})),
    ...draft.pending.map((p, n) => ({id: `p${n}`, src: p.url, pending: n}))];

  return (
    <div className="note-body" onKeyDown={onKeyDown} onPaste={onPaste} onDrop={onDrop} onDragOver={(e) => e.preventDefault()}>
      {images.length > 0 && (
        <div className={`editor-images n${Math.min(images.length, 3)}`}>
          {images.map((img, n) => (
            <div key={img.id} className="editor-image">
              <button type="button" className="thumb-open" aria-label={`Open image ${n + 1}`} onClick={() => img.saved && onOpenImage?.(img.id)}>
                <img src={img.src} alt="" loading="lazy" />
              </button>
              <button type="button" className="icon-btn small image-remove" aria-label="Remove image" onClick={() => onRemoveImage?.(img)}><Icon name="close" size={16} /></button>
            </div>
          ))}
        </div>
      )}
      <input className={`note-title${big ? ' big' : ''}`} type="text" placeholder="Title" aria-label="Title" maxLength={500}
        value={draft.title} onChange={(e) => set({title: e.target.value})} autoFocus={autoFocus === 'title'} />
      {draft.type === 'checklist' ? (
        <ChecklistEditor items={draft.items} moveCompleted={moveCompleted} autoFocus={autoFocus === 'body'}
          onChange={(items) => set({items})} />
      ) : (
        <AutoText className="note-text" placeholder="Take a note..." aria-label="Note" maxLength={100000} value={draft.body}
          autoFocus={autoFocus === 'body'} onChange={(body) => set({body})} />
      )}
      {(draft.labels.length > 0 || draft.reminder_at) && (
        <div className="chips">
          {draft.reminder_at && <span className={`chip reminder${draft.reminder_done ? ' done' : ''}`}><Icon name={draft.reminder_repeat ? 'repeat' : 'clock'} size={14} />{formatReminder(draft.reminder_at)}</span>}
          {draft.labels.map((l) => <span key={l.id} className="chip">{l.name}</span>)}
        </div>
      )}
    </div>
  );
}
