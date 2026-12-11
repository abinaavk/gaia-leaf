import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {api, ApiError, setUnauthorizedHandler} from './api.js';
import {AppContext} from './context.js';
import {Banner, EmptyState, OfflineScreen, Skeletons, Snackbar} from './components/Extras.jsx';
import {ConfirmDialog, LabelsDialog, Lightbox, ShortcutsDialog} from './components/Dialogs.jsx';
import {Login} from './components/Login.jsx';
import {NoteModal} from './components/NoteModal.jsx';
import {NotesGrid} from './components/NotesGrid.jsx';
import {Sidebar} from './components/Sidebar.jsx';
import {TakeNote} from './components/TakeNote.jsx';
import {TopBar} from './components/TopBar.jsx';
import {Icon} from './icons.jsx';
import {groupReminders, isOverdue} from './lib/time.js';
import {
  addToOutbox, applyChanges, clearDevice, isLocal, localNote, queueEdit, readCache, readEdits, readOutbox, removeEdit, removeFromOutbox,
  viewKey, writeCache,
} from './lib/offline.js';
import {narrowScreen, navMode, railCollapsed, trackKeyboard, useBackClose} from './lib/mobile.js';

const DEFAULT_SETTINGS = {theme: 'system', view: 'grid', density: 'comfortable', move_completed: true};
let toastId = 0;

const parseRoute = () => {
  const [name, id] = (location.hash.replace(/^#\/?/, '') || 'notes').split('/');
  return ['notes', 'reminders', 'archive', 'trash', 'label'].includes(name) ? {name, id: id || ''} : {name: 'notes', id: ''};
};
const sortNotes = (list) => [...list].sort((a, b) => (b.pinned - a.pinned) || (a.position - b.position) || a.id.localeCompare(b.id));
const toServerItems = (items) => items.map(({text, checked, indent}) => ({text, checked: !!checked, indent: indent ? 1 : 0}));
const messageOf = (e) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');

export default function App() {
  const [auth, setAuth] = useState('loading');
  const [settings, setSettings] = useState(() => ({...DEFAULT_SETTINGS, theme: localStorage.getItem('gleaf-theme') || 'system'}));
  const [labels, setLabels] = useState([]);
  const [route, setRoute] = useState(parseRoute);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({});
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [reminders, setReminders] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [toastState, setToast] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  // Computers: the sidebar can collapse to a rail; the choice is kept on this device.
  const [collapsed, setCollapsed] = useState(() => railCollapsed(localStorage.getItem('gleaf-sidebar'), window.innerWidth));
  const [mode, setMode] = useState(() => navMode(window.innerWidth));
  const [openRequest, setOpenRequest] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [dismissed, setDismissed] = useState(() => new Set());
  const [tick, setTick] = useState(0);
  const [outbox, setOutbox] = useState([]); // notes written offline, shown until they sync
  const [queuedEdits, setQueuedEdits] = useState(0);
  const [fromDevice, setFromDevice] = useState(false);
  const syncing = useRef(false);
  const offlineToast = useRef(0);
  const lastLoad = useRef(0);
  const searchInput = useRef(null);
  const notesRef = useRef(notes);
  const labelsRef = useRef([]);
  const pending = useRef(new Map());
  const queues = useRef(new Map());
  const loadId = useRef(0);
  const dragged = useRef(false);
  const gPressed = useRef(0);
  notesRef.current = notes;
  labelsRef.current = labels;

  const searching = !!(query.trim() || filters.type || filters.color || filters.label);
  const rkey = `${route.name}/${route.id}`;

  // ---- helpers -----------------------------------------------------------------------------
  const toast = useCallback((message, undo) => setToast({id: ++toastId, message, undo}), []);
  const closeToast = useCallback(() => setToast(null), []);
  const fail = useCallback((e) => toast(messageOf(e)), [toast]);

  useEffect(() => trackKeyboard(), []);
  // Scroll state for the styles: the top bar lifts once the page scrolls, and on phones the note bar at the bottom
  // slides away while scrolling down and returns on the way up. Set on <html> so nothing re-renders.
  useEffect(() => {
    const root = document.documentElement;
    let last = window.scrollY;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const y = window.scrollY;
        root.classList.toggle('scrolled', y > 4);
        if (Math.abs(y - last) > 8) { root.classList.toggle('scroll-down', y > last && y > 120); last = y; }
      });
    };
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => { window.removeEventListener('scroll', onScroll); root.classList.remove('scrolled', 'scroll-down'); };
  }, []);
  useEffect(() => {
    const onResize = () => setMode(navMode(window.innerWidth));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => { if (mode === 'sidebar') setNavOpen(false); }, [mode]);
  const toggleNav = useCallback(() => {
    if (navMode(window.innerWidth) !== 'sidebar') { setNavOpen((o) => !o); return; }
    setCollapsed((c) => { localStorage.setItem('gleaf-sidebar', c ? 'expanded' : 'collapsed'); return !c; });
  }, []);
  useEffect(() => {
    // Signed out elsewhere or the password changed: forget the device copy (unsynced work is kept).
    setUnauthorizedHandler(() => { setAuth('out'); clearDevice(); });
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    const onHash = () => { setRoute(parseRoute()); setNavOpen(false); setEditingId(null); };
    window.addEventListener('hashchange', onHash);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); window.removeEventListener('hashchange', onHash); };
  }, []);

  // ---- theme --------------------------------------------------------------------------------
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#111412' : '#f6f8f5');
    };
    apply();
    localStorage.setItem('gleaf-theme', settings.theme);
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings.theme]);
  useEffect(() => { document.documentElement.dataset.density = settings.density; }, [settings.density]);

  // ---- loading ------------------------------------------------------------------------------
  const params = useMemo(() => {
    if (searching) return {q: query.trim(), all: true, type: filters.type, color: filters.color, label: filters.label};
    if (route.name === 'archive') return {view: 'archive'};
    if (route.name === 'trash') return {view: 'trash'};
    if (route.name === 'reminders') return {view: 'reminders'};
    if (route.name === 'label') return {view: 'notes', label: route.id};
    return {view: 'notes'};
  }, [searching, query, filters, route.name, route.id]);

  const loadNotes = useCallback(async (quiet = false) => {
    const id = ++loadId.current;
    if (!quiet) setLoading(true);
    const key = viewKey(params);
    try {
      const list = await api.notes(params);
      lastLoad.current = Date.now();
      if (id === loadId.current) { setNotes(list); setLoaded(true); setFromDevice(false); }
      if (key) writeCache(key, list);
    } catch (e) {
      // No connection: show the copy saved on this device for this view, if there is one.
      const cached = e.status === 0 && key ? await readCache(key) : null;
      if (id !== loadId.current) return;
      if (cached) { setNotes(cached); setLoaded(true); setFromDevice(true); } else fail(e);
    } finally { if (id === loadId.current) setLoading(false); }
  }, [params, fail]);

  const loadReminders = useCallback(async () => {
    try {
      const list = await api.notes({view: 'reminders'});
      setReminders(list);
      writeCache('reminders', list);
    } catch (e) {
      if (e.status === 0) { const cached = await readCache('reminders'); if (cached) setReminders(cached); }
    }
  }, []);

  const boot = useCallback(async () => {
    readOutbox().then((list) => setOutbox(list.map((x) => x.note)));
    readEdits().then((all) => setQueuedEdits(Object.keys(all).length));
    try {
      await api.me();
      const [s, l] = await Promise.all([api.settings(), api.labels()]);
      setSettings(s);
      setLabels(l);
      setAuth('in');
    } catch (e) {
      if (e.status === 0) {
        // Offline: open with the copy saved on this device, if there is one.
        const saved = await readCache('boot');
        if (saved) { setSettings({...DEFAULT_SETTINGS, ...saved.settings}); setLabels(saved.labels || []); setAuth('in'); return; }
      }
      setAuth(e.status === 401 ? 'out' : e.status === 0 ? 'offline' : 'out');
    }
  }, []);
  useEffect(() => { boot(); }, [boot]);
  useEffect(() => { if (auth === 'in') writeCache('boot', {settings, labels}); }, [auth, settings, labels]);

  useEffect(() => {
    if (auth !== 'in') return undefined;
    const delay = query ? 140 : 0;
    const t = setTimeout(() => loadNotes(loaded), delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth, params]);

  useEffect(() => {
    if (auth !== 'in') return undefined;
    loadReminders();
    const t = setInterval(() => { loadReminders(); setTick((n) => n + 1); }, 30000);
    return () => clearInterval(t);
  }, [auth, loadReminders]);

  // ---- notes state --------------------------------------------------------------------------
  const belongs = useCallback((n) => {
    if (searching) return !n.trashed_at;
    switch (route.name) {
      case 'archive': return n.archived && !n.trashed_at;
      case 'trash': return !!n.trashed_at;
      case 'reminders': return !!n.reminder_at && !n.trashed_at;
      case 'label': return !n.archived && !n.trashed_at && n.labels.some((l) => l.id === route.id);
      default: return !n.archived && !n.trashed_at;
    }
  }, [searching, route.name, route.id]);

  const upsert = useCallback((note) => setNotes((list) => {
    const merged = list.some((n) => n.id === note.id)
      ? list.map((n) => (n.id === note.id ? {...n, ...note} : n))
      : [...list, note];
    return sortNotes(merged.filter(belongs));
  }), [belongs]);
  const drop = useCallback((id) => setNotes((list) => list.filter((n) => n.id !== id)), []);
  const find = (id) => notesRef.current.find((n) => n.id === id);

  const offlineNotice = useCallback(() => {
    if (Date.now() - offlineToast.current < 60000) return;
    offlineToast.current = Date.now();
    toast("You're offline. Changes are kept on this device and sync when you reconnect.");
  }, [toast]);

  /** Keep a PATCH on this device when the server can't be reached. Returns false if the device can't store it. */
  const keepOffline = useCallback(async (id, changes, base) => {
    if (isLocal(id)) return false;
    try {
      await queueEdit(id, changes);
      readEdits().then((all) => setQueuedEdits(Object.keys(all).length));
      const current = find(id) || base;
      if (current) upsert(applyChanges(current, changes, labelsRef.current));
      offlineNotice();
      return true;
    } catch { return false; }
  }, [upsert, offlineNotice]);

  /** Optimistic PATCH: UI changes at once, saves are serialised per note, failures roll back. */
  const patch = useCallback((id, changes) => {
    const before = find(id);
    if (!before) return Promise.resolve();
    const body = {...changes};
    if (body.labels) { body.label_ids = body.labels.map((l) => l.id); delete body.labels; }
    if (body.items) body.items = toServerItems(body.items);
    upsert({...before, ...changes, items: changes.items || before.items});
    pending.current.set(id, (pending.current.get(id) || 0) + 1);
    const run = (queues.current.get(id) || Promise.resolve()).then(async () => {
      try {
        const saved = await api.patchNote(id, body);
        if (pending.current.get(id) === 1) upsert(saved);
        if ('reminder_at' in changes || 'reminder_done' in changes) loadReminders();
      } catch (e) {
        if (e.status === 0 && await keepOffline(id, body)) return;
        const revert = Object.fromEntries(Object.keys(changes).map((k) => [k, before[k]]));
        upsert({...(find(id) || before), ...revert});
        fail(e);
      } finally {
        pending.current.set(id, pending.current.get(id) - 1);
      }
    });
    queues.current.set(id, run);
    return run;
  }, [upsert, loadReminders, fail, keepOffline]);

  const noteSaved = useCallback((saved) => { upsert(saved); loadReminders(); }, [upsert, loadReminders]);
  const refreshNote = useCallback(async (id) => { try { upsert(await api.getNote(id)); } catch { /* ignore */ } }, [upsert]);

  const togglePin = (id) => patch(id, {pinned: !find(id)?.pinned});

  const setArchived = useCallback((id, on) => {
    const n = find(id);
    const wasPinned = !!n?.pinned;
    patch(id, on ? {archived: true, pinned: false} : {archived: false});
    toast(on ? 'Note archived' : 'Note unarchived', async () => {
      try {
        await (queues.current.get(id) || Promise.resolve());
        await api.patchNote(id, on ? {archived: false, pinned: wasPinned} : {archived: true});
        loadNotes(true);
      } catch (e) { fail(e); }
    });
  }, [patch, toast, loadNotes, fail]);

  const trash = useCallback(async (id) => {
    try {
      await api.trashNote(id);
      drop(id);
      loadReminders();
      toast('Note moved to Trash', async () => { try { await api.restoreNote(id); loadNotes(true); loadReminders(); } catch (e) { fail(e); } });
    } catch (e) { fail(e); }
  }, [drop, toast, loadNotes, loadReminders, fail]);

  const restore = useCallback(async (id) => {
    try {
      await api.restoreNote(id);
      drop(id);
      toast('Note restored', async () => { try { await api.trashNote(id); loadNotes(true); } catch (e) { fail(e); } });
    } catch (e) { fail(e); }
  }, [drop, toast, loadNotes, fail]);

  const deleteForever = useCallback((id) => setDialog({
    kind: 'confirm', title: 'Delete forever?', message: 'This note will be permanently deleted. This cannot be undone.', confirm: 'Delete forever',
    run: async () => { try { await api.deleteForever(id); drop(id); toast('Note deleted forever'); } catch (e) { fail(e); } },
  }), [drop, toast, fail]);

  const emptyTrash = useCallback(() => setDialog({
    kind: 'confirm', title: 'Empty Trash?', message: 'All notes in Trash will be permanently deleted. This cannot be undone.', confirm: 'Empty Trash',
    run: async () => {
      try { await Promise.all(notesRef.current.map((n) => api.deleteForever(n.id))); setNotes([]); toast('Trash emptied'); } catch (e) { fail(e); loadNotes(true); }
    },
  }), [toast, fail, loadNotes]);

  const uploadImages = useCallback(async (id, files, existing = 0) => {
    const room = Math.max(0, 10 - existing);
    if (files.length > room) toast('Each note can contain up to 10 images.');
    const added = [];
    for (const file of files.slice(0, room)) {
      try { added.push(await api.uploadImage(id, file)); } catch (e) { fail(e); }
    }
    if (added.length) refreshNote(id);
    return added;
  }, [toast, fail, refreshNote]);

  const createNote = useCallback(async (payload, files = []) => {
    try {
      let note = await api.createNote(payload);
      if (files.length) {
        for (const file of files.slice(0, 10)) { try { await api.uploadImage(note.id, file); } catch (e) { fail(e); } }
        note = await api.getNote(note.id);
      }
      if (payload.archived) toast('Note archived');
      upsert(note);
      loadReminders();
    } catch (e) {
      if (e.status !== 0) { fail(e); return; }
      // Offline: keep the note (and its photos) on this device and send it when the connection is back.
      const note = localNote(payload, labelsRef.current);
      try {
        await addToOutbox({id: note.id, payload, files: files.slice(0, 10), note});
        setOutbox((list) => [...list, note]);
        toast("Saved on this device. It syncs when you're back online.");
      } catch { fail(e); }
    }
  }, [upsert, toast, fail, loadReminders]);

  /** Send notes written offline and queued edits. Safe to call often; runs one pass at a time. */
  const sync = useCallback(async () => {
    if (syncing.current) return;
    syncing.current = true;
    let sent = 0;
    try {
      const edits = await readEdits();
      for (const [id, changes] of Object.entries(edits)) {
        try {
          const saved = await api.patchNote(id, changes);
          await removeEdit(id, changes);
          upsert(saved);
          sent += 1;
        } catch (e) {
          if (e.status === 0) return;
          await removeEdit(id); // the note is gone or the change is invalid: it can't succeed later either
          if (e.status !== 404) fail(e);
        }
      }
      for (const entry of await readOutbox()) {
        try {
          let note;
          try { note = await api.createNote(entry.payload); } catch (e) {
            // A label deleted meanwhile shouldn't block the note itself.
            if (e.status !== 404 || !entry.payload.label_ids?.length) throw e;
            note = await api.createNote({...entry.payload, label_ids: []});
          }
          await removeFromOutbox(entry.id);
          setOutbox((list) => list.filter((n) => n.id !== entry.id));
          for (const file of entry.files || []) { try { await api.uploadImage(note.id, file); } catch (e) { fail(e); } }
          sent += 1;
        } catch (e) {
          if (e.status === 0) return;
          fail(e);
        }
      }
    } finally {
      syncing.current = false;
      setQueuedEdits(Object.keys(await readEdits()).length);
      if (sent) { loadNotes(true); loadReminders(); toast(sent === 1 ? 'Synced 1 offline change' : `Synced ${sent} offline changes`); }
    }
  }, [upsert, fail, loadNotes, loadReminders, toast]);

  // Coming back to the app (phone unlocked, tab switched) or reconnecting: send offline work, then fetch
  // what changed on other devices.
  useEffect(() => {
    if (auth !== 'in') return undefined;
    const refresh = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      sync();
      if (Date.now() - lastLoad.current > 15000) { loadNotes(true); loadReminders(); }
    };
    const back = () => { setOnline(true); sync(); loadNotes(true); loadReminders(); };
    if (navigator.onLine) sync();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', back);
    return () => { document.removeEventListener('visibilitychange', refresh); window.removeEventListener('online', back); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth, params]);

  const toggleItem = useCallback((noteId, itemId) => {
    const n = find(noteId);
    if (n) patch(noteId, {items: n.items.map((i) => (i.id === itemId ? {...i, checked: !i.checked} : i))});
  }, [patch]);

  const askNotifications = useCallback(() => {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  }, []);
  const setReminder = useCallback((id, at, repeat) => {
    patch(id, {reminder_at: at, reminder_repeat: repeat, reminder_done: false});
    if (at) askNotifications();
  }, [patch, askNotifications]);

  const reorderNotes = useCallback(async (id, ids, neighbours) => {
    if (!neighbours) return;
    const byId = new Map(notesRef.current.map((n) => [n.id, n]));
    const at = ids.indexOf(id);
    const prev = byId.get(ids[at - 1])?.position;
    const next = byId.get(ids[at + 1])?.position;
    const position = prev !== undefined && next !== undefined ? (prev + next) / 2 : prev !== undefined ? prev + 1 : next !== undefined ? next - 1 : 0;
    setNotes((list) => sortNotes(list.map((n) => (n.id === id ? {...n, position} : n))));
    try { await api.reorder({id, ...neighbours}); } catch (e) { fail(e); loadNotes(true); }
  }, [fail, loadNotes]);

  // ---- labels -------------------------------------------------------------------------------
  const createLabel = useCallback(async (name, onError) => {
    try {
      const existing = labels.find((l) => l.name.toLowerCase() === name.toLowerCase());
      if (existing) return existing;
      const label = await api.createLabel(name);
      labelsRef.current = [...labelsRef.current, label];
      setLabels((l) => [...l, label].sort((a, b) => a.name.localeCompare(b.name)));
      return label;
    } catch (e) { (onError || toast)(messageOf(e)); return null; }
  }, [labels, toast]);
  const createLabelSafe = createLabel;
  const renameLabel = useCallback(async (id, name) => {
    try {
      await api.renameLabel(id, name);
      setLabels((l) => l.map((x) => (x.id === id ? {...x, name} : x)).sort((a, b) => a.name.localeCompare(b.name)));
      setNotes((list) => list.map((n) => ({...n, labels: n.labels.map((x) => (x.id === id ? {...x, name} : x))})));
      return true;
    } catch (e) { fail(e); return false; }
  }, [fail]);
  const deleteLabel = useCallback((label) => setDialog({
    kind: 'confirm', title: `Delete label “${label.name}”?`, message: 'The label is removed from your notes. The notes themselves are kept.', confirm: 'Delete label',
    run: async () => {
      try {
        await api.deleteLabel(label.id);
        setLabels((l) => l.filter((x) => x.id !== label.id));
        setNotes((list) => list.map((n) => ({...n, labels: n.labels.filter((x) => x.id !== label.id)})));
        if (route.name === 'label' && route.id === label.id) location.hash = '#/';
        toast('Label deleted');
      } catch (e) { fail(e); }
    },
  }), [route, toast, fail]);
  const setNoteLabels = useCallback((id, ids) => patch(id, {labels: labelsRef.current.filter((l) => ids.includes(l.id))}), [patch]);

  // ---- settings & session -------------------------------------------------------------------
  const saveSettings = useCallback(async (change) => {
    const before = settings;
    setSettings((s) => ({...s, ...change}));
    try { await api.saveSettings(change); } catch (e) { setSettings(before); fail(e); }
  }, [settings, fail]);
  const signOut = useCallback(async () => {
    try { await api.logout(); } catch { /* ignore */ }
    await clearDevice();
    setAuth('out'); setNotes([]); setLoaded(false);
  }, []);
  const importFile = useCallback(async (file) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const result = await api.import(data);
      setLabels(await api.labels());
      loadNotes(true);
      loadReminders();
      toast(`Imported ${result.imported} ${result.imported === 1 ? 'note' : 'notes'}`);
    } catch (e) { toast(e instanceof SyntaxError ? 'That file is not valid JSON.' : messageOf(e)); }
  }, [loadNotes, loadReminders, toast]);

  // ---- share target -------------------------------------------------------------------------
  useEffect(() => {
    if (auth !== 'in' || location.pathname !== '/share') return;
    const p = new URLSearchParams(location.search);
    const body = [p.get('text'), p.get('url')].filter(Boolean).join('\n');
    history.replaceState(null, '', '/');
    if (p.get('title') || body) createNote({title: (p.get('title') || '').slice(0, 500), body: body.slice(0, 100000)}).then(() => toast('Saved from share'));
  }, [auth, createNote, toast]);

  // ---- reminders: browser notifications and overdue banner ------------------------------------
  const overdue = useMemo(() => reminders.filter((n) => isOverdue(n) && !dismissed.has(n.id + n.reminder_at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reminders, dismissed, tick]);
  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const seen = new Set(JSON.parse(localStorage.getItem('gleaf-notified') || '[]'));
    let changed = false;
    for (const n of reminders.filter((x) => isOverdue(x))) {
      const key = n.id + n.reminder_at;
      if (seen.has(key)) continue;
      seen.add(key);
      changed = true;
      try { new Notification(n.title || 'Reminder', {body: n.body.slice(0, 120) || n.items.map((i) => i.text).join(', ').slice(0, 120), tag: key, icon: '/icons/icon-192.png'}); } catch { /* unsupported */ }
    }
    if (changed) localStorage.setItem('gleaf-notified', JSON.stringify([...seen].slice(-200)));
  }, [reminders, tick]);

  // ---- keyboard shortcuts -------------------------------------------------------------------
  // Notes written offline show in their view until the server has them.
  const shown = useMemo(() => {
    const local = searching ? [] : outbox.filter(belongs);
    return local.length ? sortNotes([...local, ...notes]) : notes;
  }, [notes, outbox, belongs, searching]);

  const sections = useMemo(() => {
    const notes = shown;
    if (searching) return [{key: 'results', notes}];
    if (route.name === 'reminders') {
      const g = groupReminders(notes.filter((n) => n.reminder_at));
      return [{key: 'upcoming', title: 'Upcoming', notes: g.upcoming}, {key: 'done', title: 'Done', notes: g.done}].filter((s) => s.notes.length);
    }
    if (route.name === 'notes' || route.name === 'label') {
      const pinned = notes.filter((n) => n.pinned);
      const others = notes.filter((n) => !n.pinned);
      if (pinned.length) return [{key: 'pinned', title: 'Pinned', notes: pinned}, ...(others.length ? [{key: 'others', title: 'Others', notes: others}] : [])];
    }
    return [{key: 'all', notes}];
  }, [shown, searching, route.name]);

  const focusedCard = () => document.activeElement?.closest?.('.card[data-id]');
  const moveFocus = (dir) => {
    const ids = sections.flatMap((s) => s.notes.map((n) => n.id));
    if (!ids.length) return;
    const current = focusedCard()?.dataset.id;
    const at = ids.indexOf(current);
    const next = ids[at < 0 ? (dir > 0 ? 0 : ids.length - 1) : Math.min(ids.length - 1, Math.max(0, at + dir))];
    document.querySelector(`.card[data-id="${next}"]`)?.focus();
  };
  const startNew = (type) => {
    if (!['notes', 'label'].includes(route.name) || searching) { setQuery(''); setFilters({}); location.hash = '#/'; }
    setOpenRequest({type, n: Date.now()});
  };

  useEffect(() => {
    if (auth !== 'in') return undefined;
    const onKey = (e) => {
      const t = e.target;
      const typing = t.closest?.('input, textarea, select, [contenteditable="true"]');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchInput.current?.focus(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === '\\' && !typing) { e.preventDefault(); toggleNav(); return; }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (editingId || dialog || lightbox || document.querySelector('[data-popover]')) return;
      const card = focusedCard();
      if (card && isLocal(card.dataset.id) && ['e', '#', 'p'].includes(e.key)) return;
      if (gPressed.current && Date.now() - gPressed.current < 1200) {
        gPressed.current = 0;
        const go = {a: '#/archive', n: '#/', r: '#/reminders', t: '#/trash'}[e.key];
        if (go) { e.preventDefault(); location.hash = go; return; }
      }
      switch (e.key) {
        case 'c': e.preventDefault(); startNew('text'); break;
        case 'l': e.preventDefault(); startNew('checklist'); break;
        case '/': e.preventDefault(); searchInput.current?.focus(); break;
        case 'g': gPressed.current = Date.now(); break;
        case 'j': moveFocus(1); break;
        case 'k': moveFocus(-1); break;
        case 'e': if (card && route.name !== 'trash') setArchived(card.dataset.id, !find(card.dataset.id)?.archived); break;
        case '#': if (card && route.name !== 'trash') trash(card.dataset.id); break;
        case 'p': if (card && route.name !== 'trash') togglePin(card.dataset.id); break;
        case '?': setDialog({kind: 'shortcuts'}); break;
        default:
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- context ------------------------------------------------------------------------------
  const ctx = {
    settings, labels, createLabel: createLabelSafe, renameLabel, deleteLabel, toast, patch, setArchived, trash, restore, deleteForever, togglePin,
    toggleItem, uploadImages, createNote, noteSaved, refreshNote, setReminder, setLabels: setNoteLabels, reorderNotes, saveSettings, signOut, importFile,
    labelsFor: (ids) => labelsRef.current.filter((l) => ids.includes(l.id)),
    askNotifications, refresh: () => { loadNotes(true); loadReminders(); },
    openNote: setEditingId, openLightbox: (ids, current) => setLightbox({ids, current}),
    goLabel: (id) => { setQuery(''); setFilters({}); location.hash = `#/label/${id}`; },
    editLabels: () => setDialog({kind: 'labels'}), showShortcuts: () => setDialog({kind: 'shortcuts'}),
    suppressClick: () => { dragged.current = true; setTimeout(() => { dragged.current = false; }, 0); },
    consumeDrag: () => dragged.current,
    navOpen, toggleNav,
    navExpanded: mode === 'sidebar' ? !collapsed : navOpen,
    keepOffline, sync,
  };

  // Back closes the slide-out menu on phones instead of leaving the app.
  useBackClose(navOpen && narrowScreen(), () => setNavOpen(false));

  if (auth === 'loading') return <div className="boot" aria-busy="true" />;
  if (auth === 'offline') return <OfflineScreen onRetry={() => { setAuth('loading'); boot(); }} />;
  if (auth === 'out') return <Login onSignedIn={() => { setLoaded(false); boot(); }} />;

  const editing = editingId ? notes.find((n) => n.id === editingId) || reminders.find((n) => n.id === editingId) : null;
  const kind = searching ? 'search' : route.name;
  const labelRoute = route.name === 'label' ? labels.find((l) => l.id === route.id) : null;
  const showTake = !searching && (route.name === 'notes' || route.name === 'label');
  const dueNow = overdue.slice(0, 3);
  const pageTitle = searching ? '' : labelRoute ? labelRoute.name : {reminders: 'Reminders', archive: 'Archive', trash: 'Trash'}[route.name] || '';

  return (
    <AppContext.Provider value={ctx}>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main').focus(); }}>Skip to notes</a>
      <div className={`app${navOpen ? ' nav-open' : ''}`}>
        <TopBar query={query} setQuery={setQuery} filters={filters} setFilters={setFilters} inputRef={searchInput} loading={loading && loaded} />
        <div className="layout">
          <div className={`rail${collapsed ? ' collapsed' : ''}${navOpen ? ' open' : ''}`}>
            <Sidebar route={route} labels={labels} open={navOpen} onNavigate={() => setNavOpen(false)} />
          </div>
          <main id="main" tabIndex={-1}>
            <div className="content">
              {pageTitle && <h1 className="page-title">{pageTitle}</h1>}
              {(!online || fromDevice) && (
                <Banner tone="warn"><Icon name="offline" size={20} />
                  {fromDevice ? ' Showing the copy saved on this device.' : " You're offline."} New notes and edits are kept on this device and sync when you reconnect.
                </Banner>
              )}
              {online && !fromDevice && (outbox.length > 0 || queuedEdits > 0) && (
                <Banner tone="info" actions={<button type="button" className="btn text" onClick={sync}>Sync now</button>}>
                  <Icon name="refresh" size={20} /> {outbox.length + queuedEdits === 1 ? '1 change is' : `${outbox.length + queuedEdits} changes are`} waiting to sync.
                </Banner>
              )}
              {dueNow.length > 0 && (
                <Banner tone="reminder" actions={<button type="button" className="btn text" onClick={() => setDismissed((d) => new Set([...d, ...overdue.map((n) => n.id + n.reminder_at)]))}>Dismiss</button>}>
                  <Icon name="bell" size={20} /> <strong>{overdue.length === 1 ? '1 reminder is due' : `${overdue.length} reminders are due`}:</strong>{' '}
                  {dueNow.map((n, i) => (
                    <span key={n.id}>{i > 0 && ', '}<button type="button" className="link" onClick={() => setEditingId(n.id)}>{n.title || n.body.slice(0, 30) || 'Untitled note'}</button>
                      {' '}<button type="button" className="link" onClick={() => patch(n.id, {reminder_done: true})}>(mark done)</button></span>
                  ))}
                </Banner>
              )}
              {route.name === 'trash' && !searching && (
                <Banner tone="info" actions={notes.length > 0 && <button type="button" className="btn text" onClick={emptyTrash}>Empty trash</button>}>
                  <Icon name="trash" size={20} /> Notes in Trash are deleted after 7 days.
                </Banner>
              )}
              {showTake && <TakeNote key={rkey} defaultLabel={labelRoute} openRequest={openRequest} />}
              {!loaded ? <Skeletons /> : shown.length === 0 ? (loading ? <Skeletons /> : <EmptyState kind={kind} />) : (
                <NotesGrid sections={sections} view={route.name} query={query.trim()} reorderable={!searching && ['notes', 'label', 'archive'].includes(route.name)} />
              )}
            </div>
          </main>
        </div>
      </div>
      {editing && <NoteModal key={editing.id} note={editing} onClose={() => setEditingId(null)} />}
      {lightbox && <Lightbox ids={lightbox.ids} current={lightbox.current} onClose={() => setLightbox(null)} onNavigate={(current) => setLightbox({...lightbox, current})} />}
      {dialog?.kind === 'labels' && <LabelsDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'shortcuts' && <ShortcutsDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && <ConfirmDialog title={dialog.title} message={dialog.message} confirm={dialog.confirm} onConfirm={dialog.run} onClose={() => setDialog(null)} />}
      <Snackbar toast={toastState} onClose={closeToast} />
    </AppContext.Provider>
  );
}
