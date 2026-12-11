import {useCallback, useEffect, useRef, useState} from 'react';
import {Icon} from '../icons.jsx';
import {api, ApiError} from '../api.js';
import {useApp} from '../context.js';
import {bodyToItems, itemsToBody} from '../lib/checklist.js';
import {formatEdited} from '../lib/time.js';
import {diffPayload, draftPayload, noteToDraft, useDraft} from '../lib/useDraft.js';
import {useBackClose} from '../lib/mobile.js';
import {ChecklistMenuItems} from './ChecklistEditor.jsx';
import {NoteBody} from './NoteBody.jsx';
import {NoteToolbar} from './NoteToolbar.jsx';

/** Centered editor for an existing note. Everything autosaves 500 ms after the last change. */
export function NoteModal({note, onClose}) {
  const app = useApp();
  const {draft, set, get, undo, redo, canUndo, canRedo} = useDraft(noteToDraft(note));
  const [status, setStatus] = useState('saved');
  const [edited, setEdited] = useState(note.updated_at);
  const base = useRef(draftPayload(noteToDraft(note)));
  const queue = useRef(Promise.resolve());
  const timer = useRef(null);
  const closing = useRef(false);
  const dialog = useRef(null);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    queue.current = queue.current.then(async () => {
      const next = draftPayload(get());
      const changes = diffPayload(base.current, next);
      if (!Object.keys(changes).length) return;
      setStatus('saving');
      try {
        const saved = await api.patchNote(note.id, changes);
        base.current = next;
        setEdited(saved.updated_at);
        setStatus('saved');
        app.noteSaved(saved);
      } catch (error) {
        // No connection: keep the change on this device; it's sent when the connection is back.
        if (error instanceof ApiError && error.status === 0 && await app.keepOffline(note.id, changes, note)) {
          base.current = next;
          setStatus('device');
          return;
        }
        setStatus('error');
        app.toast(error instanceof ApiError ? error.message : 'Could not save this note.');
      }
    });
    return queue.current;
  }, [get, note.id, app]);

  // Autosave on every change after a 500 ms pause.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    if (status !== 'error') setStatus('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(save, 500);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const close = useCallback(async (after) => {
    if (closing.current) return;
    closing.current = true;
    await save();
    onClose();
    after?.();
  }, [save, onClose]);

  useBackClose(true, () => close());

  useEffect(() => {
    const onKey = (e) => {
      if (document.querySelector('.lightbox, [data-popover]')) return;
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); close(); }
    };
    window.addEventListener('keydown', onKey);
    const previous = document.activeElement;
    return () => { window.removeEventListener('keydown', onKey); previous?.focus?.({preventScroll: true}); };
  }, [close]);

  // Keep Tab inside the dialog.
  const trap = (e) => {
    if (e.key !== 'Tab') return;
    const items = [...dialog.current.querySelectorAll('button:not([disabled]), input:not([hidden]), textarea, [tabindex="0"]')].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const [a, z] = [items[0], items[items.length - 1]];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  };

  const convert = () => {
    const d = get();
    if (d.type === 'text') set({type: 'checklist', items: bodyToItems(d.body), body: ''});
    else set({type: 'text', body: itemsToBody(d.items), items: []});
  };
  const uploads = async (files) => {
    const added = await app.uploadImages(note.id, files, get().images.length);
    if (added.length) set({images: [...get().images, ...added]});
  };
  const removeImage = async (img) => {
    try {
      await api.deleteImage(img.id);
      set({images: get().images.filter((i) => i.id !== img.id)});
      app.refreshNote(note.id);
    } catch (e) { app.toast(e.message); }
  };
  const setLabels = (ids) => set({labels: app.labelsFor(ids)});
  const finish = (fn) => async () => { await close(); fn(); };

  const merged = {...note, ...draft};
  return (
    <div className="modal-backdrop sheet" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className={`modal note-${draft.color}`} role="dialog" aria-modal="true" aria-label="Edit note" ref={dialog} onKeyDown={trap}>
        <button type="button" className={`icon-btn pin-btn${draft.pinned ? ' on' : ''}`} aria-pressed={draft.pinned}
          aria-label={draft.pinned ? 'Unpin note' : 'Pin note'} title={draft.pinned ? 'Unpin note' : 'Pin note'} onClick={() => set({pinned: !draft.pinned})}>
          <Icon name="pin" size={22} filled={draft.pinned} />
        </button>
        <NoteBody draft={draft} set={set} big moveCompleted={app.settings.move_completed} autoFocus={draft.type === 'text' ? 'body' : false}
          onFiles={uploads} onRemoveImage={removeImage} onOpenImage={(id) => app.openLightbox(draft.images.map((i) => i.id), id)}
          undoRedo={{undo, redo}} />
        <div className="modal-footer">
          <NoteToolbar note={merged}
            onColor={(color) => set({color})}
            onReminder={(at, repeat) => { set({reminder_at: at, reminder_repeat: repeat, reminder_done: false}); if (at) app.askNotifications(); }}
            onLabels={setLabels} onFiles={uploads}
            onArchive={finish(() => app.setArchived(note.id, !draft.archived))}
            onTrash={finish(() => app.trash(note.id))}
            undo={{undo, redo, canUndo, canRedo}}
            menuItems={[
              {label: draft.type === 'text' ? 'Show checkboxes' : 'Hide checkboxes', icon: 'checklist', onClick: convert},
              ...(draft.type === 'checklist' ? ChecklistMenuItems(draft.items, (items) => set({items})) : []),
            ]} />
          <div className="modal-meta">
            <span className={`save-state ${status}`} role="status" aria-live="polite">{status === 'saving' ? 'Saving…' : status === 'error' ? 'Not saved' : status === 'device' ? 'Saved on this device' : 'Saved'}</span>
            <span className="edited">{formatEdited(edited)}</span>
          </div>
          <button type="button" className="btn text" onClick={() => close()}>Close</button>
        </div>
      </div>
    </div>
  );
}
