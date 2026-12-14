import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Icon} from '../icons.jsx';
import {api, ApiError, imageUrl} from '../api.js';
import {useApp} from '../context.js';
import {bodyToItems, countDone, fromServer, itemsToBody, makeItem} from '../lib/checklist.js';
import {formatEdited, formatReminder, isOverdue, wordCount} from '../lib/time.js';
import {draftPayload, emptyDraft, isEmptyDraft, noteToDraft, useDraft} from '../lib/useDraft.js';
import {AutoText, ChecklistEditor, ChecklistMenuItems} from './ChecklistEditor.jsx';
import {PopButton} from './Popover.jsx';
import {FilePicker, LabelPicker, Menu, Palette, ReminderPicker} from './popups.jsx';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const STATUS = {
  new: '', saving: 'Saving…', saved: 'Saved', device: 'Saved on this device', later: 'Saves when you’re back online', error: 'Not saved',
};

function freshDraft({type = 'text', label} = {}) {
  const d = emptyDraft(type);
  if (label) d.labels = [label];
  if (type === 'checklist') d.items = [makeItem('')];
  return d;
}

/** Only what changed since `base`. A type switch always carries both body and items. */
function changesSince(base, next) {
  const out = {};
  for (const key of Object.keys(next)) if (!same(base[key], next[key])) out[key] = next[key];
  if (out.type) { out.items = next.type === 'checklist' ? next.items : []; out.body = next.body; }
  return out;
}

/**
 * The writing pane. Opens an existing note (`note`) or a brand-new one (`fresh`). Every change saves 500 ms after
 * the last keystroke; a new note is created on the server once it has any content, so nothing is lost if the tab
 * closes. Offline, a new note is kept on this device when the editor closes and syncs later.
 */
export function Editor({note, fresh, editorKey, focus, onClose}) {
  const app = useApp();
  const initial = useMemo(() => (note ? noteToDraft(note) : freshDraft(fresh)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const {draft, set, get, undo, redo, canUndo, canRedo} = useDraft(initial);
  const [status, setStatus] = useState(note ? 'saved' : 'new');
  const idRef = useRef(note?.id || null);
  const base = useRef(note ? draftPayload(initial) : null);
  const queue = useRef(Promise.resolve());
  const timer = useRef(null);
  const holdOffline = useRef(false); // a new note that couldn't be created: it goes to the outbox on close
  const closed = useRef(false);
  const titleRef = useRef(null);
  const pane = useRef(null);

  const uploadPending = useCallback(async (id) => {
    const pending = get().pending;
    const added = [];
    for (const p of pending) {
      try { added.push(await api.uploadImage(id, p.file)); } catch (e) { app.toast(e instanceof ApiError ? e.message : 'Could not add the image.'); }
      URL.revokeObjectURL(p.url);
    }
    set({images: [...get().images, ...added], pending: get().pending.filter((p) => !pending.includes(p))});
    if (added.length) app.refreshNote(id);
  }, [app, get, set]);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    queue.current = queue.current.then(async () => {
      const d = get();
      const next = draftPayload(d);
      if (!idRef.current) {
        if (isEmptyDraft(d) || holdOffline.current) return;
        setStatus('saving');
        try {
          const saved = await api.createNote(next);
          idRef.current = saved.id;
          base.current = next;
          app.noteCreated(saved, editorKey);
          if (d.pending.length) await uploadPending(saved.id);
          setStatus('saved');
        } catch (error) {
          if (error instanceof ApiError && error.status === 0) { holdOffline.current = true; setStatus('later'); return; }
          setStatus('error');
          app.toast(error instanceof ApiError ? error.message : 'Could not save this note.');
        }
        return;
      }
      const changes = changesSince(base.current, next);
      if (!Object.keys(changes).length) { setStatus((s) => (s === 'saving' ? 'saved' : s)); return; }
      setStatus('saving');
      try {
        const saved = await api.patchNote(idRef.current, changes);
        base.current = next;
        setStatus('saved');
        app.noteSaved(saved);
      } catch (error) {
        // No connection: keep the change on this device; it's sent when the connection is back.
        if (error instanceof ApiError && error.status === 0 && await app.keepOffline(idRef.current, changes, note)) {
          base.current = next;
          setStatus('device');
          return;
        }
        setStatus('error');
        app.toast(error instanceof ApiError ? error.message : 'Could not save this note.');
      }
    });
    return queue.current;
  }, [get, app, editorKey, uploadPending, note]);

  /** Save everything, and hand a new note that couldn't be created to the outbox. */
  const flush = useCallback(async () => {
    if (closed.current) return;
    closed.current = true;
    await save();
    const d = get();
    if (!idRef.current && !isEmptyDraft(d)) {
      const payload = draftPayload(d);
      if (payload.type === 'checklist') payload.items = payload.items.filter((i) => i.text.trim());
      await app.createNote(payload, d.pending.map((p) => p.file));
    }
    d.pending.forEach((p) => URL.revokeObjectURL(p.url));
  }, [save, get, app]);

  // Autosave 500 ms after the last change.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    if (status !== 'error' && (idRef.current || !isEmptyDraft(get()))) setStatus('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(save, 500);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  // Switching notes, changing view or closing: save on the way out.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => { flushRef.current(); }, []);

  // Leaving the app (phone locked, tab hidden): save now. A new note that is waiting for a connection goes to the
  // outbox and the editor closes, so it can't be lost with the tab.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return;
      if (!idRef.current && holdOffline.current) { flush().then(onClose); return; }
      save();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', save); };
  }, [save, flush, onClose]);

  // Changes made outside the editor (a checkbox ticked in the list, pin from the keyboard, a reminder marked done)
  // are taken in, unless this editor has its own unsaved change to the same field.
  useEffect(() => {
    if (!note || note.id !== idRef.current || !base.current) return;
    const theirs = draftPayload(noteToDraft(note));
    const mine = draftPayload(get());
    const patch = {};
    for (const key of Object.keys(theirs)) {
      if (key === 'type' || theirs.type !== mine.type) continue;
      if (same(theirs[key], base.current[key]) || !same(mine[key], base.current[key])) continue;
      base.current = {...base.current, [key]: theirs[key]};
      if (key === 'label_ids') patch.labels = note.labels;
      else if (key === 'items') patch.items = fromServer(note.items);
      else patch[key] = note[key];
    }
    if (!get().pending.length && !same(get().images.map((i) => i.id), (note.images || []).map((i) => i.id))) patch.images = note.images || [];
    if (Object.keys(patch).length) set(patch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note]);

  // Opened with Enter or as a new note: put the cursor where writing starts.
  useEffect(() => {
    if (!focus && note) return;
    const target = pane.current?.querySelector(initial.type === 'checklist' ? '.check-list .item-text' : '.body-text');
    if (!target) return;
    target.focus({preventScroll: true});
    target.setSelectionRange?.(target.value.length, target.value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(async () => { await flush(); onClose(); }, [flush, onClose]);

  useEffect(() => {
    const onKey = (e) => {
      if (document.querySelector('.lightbox, [data-popover], .modal-backdrop')) return;
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
        if (e.key === 'Escape' && !pane.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
        e.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  // ---- actions -------------------------------------------------------------------------------------
  const onKeyDown = (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? redo : undo)(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  };
  const convert = () => {
    const d = get();
    if (d.type === 'text') set({type: 'checklist', items: d.body.trim() ? bodyToItems(d.body) : [makeItem('')], body: ''});
    else set({type: 'text', body: itemsToBody(d.items), items: []});
  };
  const addFiles = async (files) => {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (!images.length) return;
    const d = get();
    const room = Math.max(0, 10 - d.images.length - d.pending.length);
    if (images.length > room) app.toast('Each note can contain up to 10 images.');
    if (idRef.current) {
      const added = await app.uploadImages(idRef.current, images.slice(0, room), d.images.length);
      if (added.length) set({images: [...get().images, ...added]});
      return;
    }
    set({pending: [...d.pending, ...images.slice(0, room).map((file) => ({file, url: URL.createObjectURL(file)}))]});
    save();
  };
  const removeImage = async (img) => {
    if (img.pending !== undefined) {
      const list = get().pending;
      URL.revokeObjectURL(list[img.pending]?.url);
      set({pending: list.filter((_, n) => n !== img.pending)});
      return;
    }
    try {
      await api.deleteImage(img.id);
      set({images: get().images.filter((i) => i.id !== img.id)});
      app.refreshNote(idRef.current);
    } catch (e) { app.toast(e.message); }
  };
  const setReminder = (at, repeat) => { set({reminder_at: at, reminder_repeat: repeat, reminder_done: false}); if (at) app.askNotifications(); };
  const toggleLabel = (id) => {
    const ids = get().labels.map((l) => l.id);
    set({labels: app.labelsFor(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])});
  };
  const createLabel = async (name) => {
    const label = await app.createLabel(name);
    if (label) set({labels: [...get().labels.filter((l) => l.id !== label.id), label]});
  };
  const leave = async (then) => {
    await flush();
    onClose();
    if (idRef.current) then(idRef.current);
  };
  const archive = () => (idRef.current ? leave((id) => app.setArchived(id, !draft.archived)) : set({archived: !draft.archived}));
  const remove = async () => {
    await queue.current; // a create may be on its way
    if (idRef.current) { leave((id) => app.trash(id)); return; }
    closed.current = true; // never saved: just discard it
    get().pending.forEach((p) => URL.revokeObjectURL(p.url));
    onClose();
  };
  const copyText = async () => {
    const d = get();
    const text = [d.title, d.type === 'text' ? d.body : d.items.map((i) => `${i.indent ? '  ' : ''}${i.checked ? '[x]' : '[ ]'} ${i.text}`).join('\n')].filter(Boolean).join('\n\n');
    try { await navigator.clipboard.writeText(text); app.toast('Copied to clipboard'); } catch { app.toast('Copying isn’t allowed here.'); }
  };
  const duplicate = async () => {
    const d = get();
    const payload = {...draftPayload(d), title: d.title ? `${d.title} (copy)` : '', pinned: false, reminder_at: null, reminder_repeat: null};
    await flush();
    onClose();
    app.createNote(payload).then(() => app.toast('Copy made'));
  };

  // ---- view --------------------------------------------------------------------------------------
  const images = [
    ...draft.images.map((i) => ({id: i.id, src: imageUrl(i.id, true), saved: true})),
    ...draft.pending.map((p, n) => ({id: `p${n}`, src: p.url, pending: n})),
  ];
  const checklist = draft.type === 'checklist';
  const done = checklist ? countDone(draft.items) : 0;
  const words = checklist ? 0 : wordCount(`${draft.title} ${draft.body}`);
  const reminderOn = !!draft.reminder_at;
  const overdue = isOverdue(draft);
  const edited = note?.updated_at;
  const labelIds = draft.labels.map((l) => l.id);

  const labelPicker = () => <LabelPicker labels={app.labels} selected={labelIds} onToggle={toggleLabel} onCreate={createLabel} />;
  const reminderPicker = (close) => <ReminderPicker note={draft} onSet={setReminder} onClear={() => setReminder(null, null)} onClose={close} />;
  const menu = (close) => (
    <Menu onClose={close} items={[
      {label: checklist ? 'Turn into text' : 'Turn into checklist', icon: checklist ? 'note' : 'checklist', onClick: convert},
      ...(checklist ? ChecklistMenuItems(draft.items, (items) => set({items})) : []),
      {label: 'Copy text', icon: 'copy', onClick: copyText},
      {label: 'Make a copy', icon: 'duplicate', onClick: duplicate},
      {label: idRef.current ? 'Delete note' : 'Discard note', icon: 'trash', danger: true, onClick: remove},
    ]} />
  );

  return (
    <div className={`editor note-${draft.color}`} ref={pane} role="region" aria-label={idRef.current ? 'Edit note' : 'New note'}
      onKeyDown={onKeyDown} onPaste={(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.some((x) => x.type.startsWith('image/'))) { e.preventDefault(); addFiles(f); } }}
      onDrop={(e) => { const f = [...(e.dataTransfer?.files || [])]; if (f.length) { e.preventDefault(); addFiles(f); } }} onDragOver={(e) => e.preventDefault()}>
      <div className="bar">
        <button type="button" className="back" onClick={close} aria-label="Back to notes"><Icon name="back" size={22} /><span>Notes</span></button>
        <span className="meta">
          <span className={`save-state ${status}`} role="status" aria-live="polite">{STATUS[status]}</span>
        </span>
        <div className="tools" role="toolbar" aria-label="Note tools">
          <PopButton icon={<Icon name="bell" size={20} />} label="Remind me" buttonClass={`tool${reminderOn ? ' on' : ''}`} popClass="wide">{reminderPicker}</PopButton>
          <PopButton icon={<Icon name="palette" size={20} />} label="Note color" buttonClass="tool">
            {(close) => <Palette value={draft.color} onPick={(color) => { set({color}); close(); }} />}
          </PopButton>
          <PopButton icon={<Icon name="label" size={20} />} label="Labels" buttonClass="tool">{labelPicker}</PopButton>
          <FilePicker onFiles={addFiles} className="tool" label="Add image"><Icon name="image" size={20} /></FilePicker>
          <button type="button" className={`tool${checklist ? ' on' : ''}`} aria-pressed={checklist} title={checklist ? 'Turn into text' : 'Turn into checklist'}
            aria-label="Checklist" onClick={convert}><Icon name="checklist" size={20} /></button>
          <button type="button" className="tool" aria-label={draft.archived ? 'Unarchive' : 'Archive'} title={draft.archived ? 'Unarchive' : 'Archive'} onClick={archive}>
            <Icon name={draft.archived ? 'unarchive' : 'archive'} size={20} />
          </button>
          <button type="button" className="tool" aria-label={idRef.current ? 'Delete note' : 'Discard note'} title={idRef.current ? 'Delete' : 'Discard'} onClick={remove}>
            <Icon name="trash" size={20} />
          </button>
        </div>
        <div className="bar-end">
          <button type="button" className="tool" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}><Icon name="undo" size={20} /></button>
          <button type="button" className="tool" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}><Icon name="redo" size={20} /></button>
          <button type="button" className={`tool pin${draft.pinned ? ' on' : ''}`} aria-pressed={draft.pinned} aria-label={draft.pinned ? 'Unpin note' : 'Pin note'}
            title={draft.pinned ? 'Unpin' : 'Pin to top'} onClick={() => set({pinned: !draft.pinned})}><Icon name="pin" size={20} filled={draft.pinned} /></button>
          <PopButton icon={<Icon name="more" size={20} />} label="More" buttonClass="tool" popClass="menu-pop">{menu}</PopButton>
        </div>
      </div>

      <div className="page">
        <input ref={titleRef} className="title" type="text" placeholder="Untitled" aria-label="Title" maxLength={500} value={draft.title}
          onChange={(e) => set({title: e.target.value})}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); pane.current.querySelector('.body-text, .item-text')?.focus(); } }} />
        <div className="taglist">
          {draft.labels.map((l) => (
            <span key={l.id} className="tag">
              {l.name}
              <button type="button" className="tag-x" aria-label={`Remove label ${l.name}`} onClick={() => toggleLabel(l.id)}><Icon name="close" size={14} /></button>
            </span>
          ))}
          <PopButton label="Add label" buttonClass="tag add" content={<><Icon name="plus" size={14} />Label</>}>{labelPicker}</PopButton>
          <PopButton label={reminderOn ? `Reminder ${formatReminder(draft.reminder_at)}` : 'Add reminder'} popClass="wide"
            buttonClass={`tag add${reminderOn ? ' reminder' : ''}${overdue ? ' overdue' : ''}${draft.reminder_done ? ' done' : ''}`}
            content={<><Icon name={draft.reminder_repeat ? 'repeat' : 'clock'} size={14} />{reminderOn ? formatReminder(draft.reminder_at) : 'Reminder'}</>}>
            {reminderPicker}
          </PopButton>
          {draft.archived && <span className="tag quiet">Archived</span>}
        </div>
        {images.length > 0 && (
          <div className="images">
            {images.map((img, n) => (
              <div key={img.id} className="image">
                <button type="button" className="thumb-open" aria-label={`Open image ${n + 1}`}
                  onClick={() => img.saved && app.openLightbox(draft.images.map((i) => i.id), img.id)}>
                  <img src={img.src} alt="" loading="lazy" />
                </button>
                <button type="button" className="image-remove" aria-label={`Remove image ${n + 1}`} onClick={() => removeImage(img)}><Icon name="close" size={14} /></button>
              </div>
            ))}
          </div>
        )}
        {checklist ? (
          <ChecklistEditor items={draft.items} moveCompleted={app.settings.move_completed} onChange={(items) => set({items})} />
        ) : (
          <AutoText className="body-text" placeholder="Start writing…" aria-label="Note" maxLength={100000} value={draft.body}
            onChange={(body) => set({body})} />
        )}
        <button type="button" className="page-end" tabIndex={-1} aria-hidden="true"
          onClick={() => { const el = pane.current.querySelector(checklist ? '.add-item' : '.body-text'); if (checklist) el?.click(); else { el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); } }} />
      </div>

      <div className="foot">
        <span>{checklist ? `${done} of ${draft.items.length} done` : `${words} ${words === 1 ? 'word' : 'words'}`}</span>
        <span>{edited ? formatEdited(edited) : 'New note'}</span>
      </div>
    </div>
  );
}

/** What the editor pane shows on wide screens when no note is open. */
export function EditorEmpty({onNew}) {
  return (
    <div className="editor-empty">
      <p className="brandmark" aria-hidden="true">Gaia Leaf<span>.</span></p>
      <p>Pick a note from the list, or start a new one.</p>
      <div className="empty-actions">
        <button type="button" className="btn primary" onClick={() => onNew('text')}><Icon name="plus" size={18} />New note</button>
        <button type="button" className="btn" onClick={() => onNew('checklist')}><Icon name="checklist" size={18} />New list</button>
      </div>
      <p className="hint"><kbd>c</kbd> note · <kbd>l</kbd> list · <kbd>/</kbd> search · <kbd>j</kbd> <kbd>k</kbd> move · <kbd>?</kbd> all shortcuts</p>
    </div>
  );
}
