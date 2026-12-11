import {useCallback, useEffect, useRef, useState} from 'react';
import {Icon} from '../icons.jsx';
import {useApp} from '../context.js';
import {bodyToItems, itemsToBody, makeItem} from '../lib/checklist.js';
import {draftPayload, emptyDraft, isEmptyDraft, useDraft} from '../lib/useDraft.js';
import {useBackClose} from '../lib/mobile.js';
import {ChecklistMenuItems} from './ChecklistEditor.jsx';
import {FilePicker} from './popups.jsx';
import {NoteBody} from './NoteBody.jsx';
import {NoteToolbar} from './NoteToolbar.jsx';

/** The "Take a note..." bar. Expands in place; clicking outside or Close saves, empty notes are dropped. */
export function TakeNote({defaultLabel, openRequest}) {
  const app = useApp();
  const {draft, set, get, undo, redo, reset, canUndo, canRedo} = useDraft(emptyDraft());
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState('body');
  const box = useRef(null);

  const expand = useCallback((type, files = []) => {
    const base = emptyDraft(type);
    if (defaultLabel) base.labels = [defaultLabel];
    if (type === 'checklist') base.items = [makeItem('')];
    if (files.length > 10) app.toast('Each note can contain up to 10 images.');
    base.pending = files.slice(0, 10).map((file) => ({file, url: URL.createObjectURL(file)}));
    reset(base);
    setFocus('body');
    setOpen(true);
  }, [defaultLabel, reset, app]);

  // "c" / "l" keyboard shortcuts and the share target ask the bar to open.
  useEffect(() => {
    if (!openRequest) return;
    expand(openRequest.type);
    if (openRequest.text) setTimeout(() => set({body: openRequest.text, title: openRequest.title || ''}), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequest]);

  const finish = useCallback(async () => {
    const d = get();
    setOpen(false);
    if (isEmptyDraft(d)) { d.pending.forEach((p) => URL.revokeObjectURL(p.url)); return; }
    const payload = draftPayload(d);
    if (payload.type === 'checklist') payload.items = payload.items.filter((i) => i.text.trim());
    await app.createNote(payload, d.pending.map((p) => p.file));
    d.pending.forEach((p) => URL.revokeObjectURL(p.url));
  }, [app, get]);

  // On phones the open bar is a bottom sheet: Back saves and closes it.
  useBackClose(open, finish);

  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!box.current?.contains(e.target) && !e.target.closest?.('[data-popover], .modal-backdrop, .lightbox')) finish(); };
    const key = (e) => {
      if (document.querySelector('[data-popover], .lightbox')) return;
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); finish(); }
    };
    document.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); window.removeEventListener('keydown', key); };
  }, [open, finish]);

  const addFiles = (files) => {
    const room = 10 - get().pending.length;
    if (files.length > room) app.toast('Each note can contain up to 10 images.');
    set({pending: [...get().pending, ...files.slice(0, room).map((file) => ({file, url: URL.createObjectURL(file)}))]});
  };
  const removePending = (img) => {
    const list = get().pending;
    URL.revokeObjectURL(list[img.pending]?.url);
    set({pending: list.filter((_, n) => n !== img.pending)});
  };
  const convert = () => {
    const d = get();
    if (d.type === 'text') set({type: 'checklist', items: bodyToItems(d.body), body: ''});
    else set({type: 'text', body: itemsToBody(d.items), items: []});
  };

  if (!open) {
    return (
      <div className="take-note collapsed">
        <button type="button" className="take-prompt" onClick={() => expand('text')}><Icon name="edit" size={20} className="take-icon" />Take a note...</button>
        <button type="button" className="icon-btn" aria-label="New list" title="New list (l)" onClick={() => expand('checklist')}><Icon name="checklist" size={22} /></button>
        <FilePicker label="New note with image" onFiles={(files) => files.length && expand('text', files)}><Icon name="image" size={22} /></FilePicker>
      </div>
    );
  }
  return (
    <div className={`take-note expanded note-${draft.color}`} ref={box} role="group" aria-label="New note">
      <button type="button" className={`icon-btn pin-btn${draft.pinned ? ' on' : ''}`} aria-pressed={draft.pinned}
        aria-label={draft.pinned ? 'Unpin note' : 'Pin note'} title={draft.pinned ? 'Unpin note' : 'Pin note'} onClick={() => set({pinned: !draft.pinned})}>
        <Icon name="pin" size={22} filled={draft.pinned} />
      </button>
      <NoteBody draft={draft} set={set} autoFocus={focus} moveCompleted={app.settings.move_completed}
        onFiles={addFiles} onRemoveImage={removePending} undoRedo={{undo, redo}} />
      <div className="take-footer">
        <NoteToolbar note={draft}
          onColor={(color) => set({color})}
          onReminder={(at, repeat) => { set({reminder_at: at, reminder_repeat: repeat, reminder_done: false}); if (at) app.askNotifications(); }}
          onLabels={(ids) => set({labels: app.labelsFor(ids)})}
          onFiles={addFiles}
          onArchive={() => set({archived: !draft.archived})}
          onTrash={() => { get().pending.forEach((p) => URL.revokeObjectURL(p.url)); reset(emptyDraft()); setOpen(false); }}
          undo={{undo, redo, canUndo, canRedo}}
          menuItems={[
            {label: draft.type === 'text' ? 'Show checkboxes' : 'Hide checkboxes', icon: 'checklist', onClick: convert},
            ...(draft.type === 'checklist' ? ChecklistMenuItems(draft.items, (items) => set({items})) : []),
          ]} />
        <button type="button" className="btn text" onClick={finish}>Close</button>
      </div>
    </div>
  );
}
