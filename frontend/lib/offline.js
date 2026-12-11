// Device copy for offline use: the last loaded notes per view, settings and labels, plus an outbox of notes
// written while offline. Kept in IndexedDB on this device only; cleared on sign-out or when turned off.
const DB = 'gaia-leaf';
const STORE = 'kv';
const PREF = 'gleaf-offline-copy';

export const offlineEnabled = () => typeof localStorage !== 'undefined' && localStorage.getItem(PREF) !== 'off';
export const setOfflineEnabled = (on) => { localStorage.setItem(PREF, on ? 'on' : 'off'); if (!on) clearDevice(); };

let opening = null;
function open() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('no indexedDB'));
  opening ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { opening = null; reject(req.error); };
  });
  return opening;
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Never throws: storage may be full, blocked (private mode) or unsupported. */
export async function readCache(key) {
  try { return (await run('readonly', (s) => s.get(key))) ?? null; } catch { return null; }
}
export async function writeCache(key, value) {
  if (!offlineEnabled()) return;
  try { await run('readwrite', (s) => s.put(value, key)); } catch { /* ignore */ }
}
/** Forget the device copy. Notes and edits that haven't reached the server yet are kept so nothing is lost. */
export async function clearDevice() {
  try {
    await run('readwrite', (s) => {
      const keys = s.getAllKeys();
      keys.onsuccess = () => keys.result.filter((k) => k !== 'outbox' && k !== 'edits').forEach((k) => s.delete(k));
      return keys;
    });
  } catch { /* ignore */ }
}

/** Cache key for a notes request. Searches are not kept. */
export const viewKey = (params) => (params.q || params.type || params.color || params.all ? null : `notes:${params.view || 'notes'}:${params.label || ''}`);

// ---- outbox and queued edits -------------------------------------------------------------------
// Kept even when the offline copy is off: they hold what the user wrote and the server hasn't saved yet.
export async function readOutbox() {
  try { return (await run('readonly', (s) => s.get('outbox'))) || []; } catch { return []; }
}
async function writeOutbox(list) {
  await run('readwrite', (s) => s.put(list, 'outbox'));
}
// Read-modify-write steps run one at a time so quick successive saves never overwrite each other.
let chain = Promise.resolve();
const serial = (fn) => { const next = chain.then(fn, fn); chain = next.catch(() => {}); return next; };

export const addToOutbox = (entry) => serial(async () => { await writeOutbox([...(await readOutbox()), entry]); });
export const removeFromOutbox = (id) => serial(async () => { await writeOutbox((await readOutbox()).filter((e) => e.id !== id)); });

export async function readEdits() {
  try { return (await run('readonly', (s) => s.get('edits'))) || {}; } catch { return {}; }
}
/** Queue a PATCH for an existing note. Later changes to the same note are merged (last write wins per field). */
export const queueEdit = (id, changes) => serial(async () => {
  const all = await readEdits();
  const merged = {...(all[id] || {}), ...changes};
  await run('readwrite', (s) => s.put({...all, [id]: merged}, 'edits'));
  return merged;
});
export const removeEdit = (id, sent) => serial(async () => {
  const all = await readEdits();
  // Keep fields that changed again while the request was in flight.
  const rest = Object.fromEntries(Object.entries(all[id] || {}).filter(([k, v]) => JSON.stringify(sent?.[k]) !== JSON.stringify(v)));
  const next = {...all};
  if (sent && Object.keys(rest).length) next[id] = rest; else delete next[id];
  await run('readwrite', (s) => s.put(next, 'edits'));
});

const localId = () => `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const isLocal = (id) => typeof id === 'string' && id.startsWith('local-');

/** A note-shaped object for a queued payload, so it can show in the grid until it syncs. */
export function localNote(payload, labels = [], id = localId(), created = new Date().toISOString()) {
  const items = (payload.items || []).map((item, n) => ({id: `${id}-i${n}`, text: item.text, checked: !!item.checked, indent: item.indent ? 1 : 0, position: n}));
  return {
    id, local: true, type: payload.type || (payload.items ? 'checklist' : 'text'), title: payload.title || '', body: payload.body || '',
    color: payload.color || 'default', pinned: !!payload.pinned, archived: !!payload.archived, trashed_at: null,
    position: -1e15 - Date.parse(created) / 1000, created_at: created, updated_at: created,
    reminder_at: payload.reminder_at || null, reminder_repeat: payload.reminder_repeat || null, reminder_done: false,
    items, labels: labels.filter((l) => (payload.label_ids || []).includes(l.id)), images: [],
  };
}

/** How a note looks after a PATCH payload, for showing queued edits before the server confirms them. */
export function applyChanges(note, changes, labels = []) {
  const {label_ids: labelIds, items, ...rest} = changes;
  const next = {...note, ...rest, updated_at: new Date().toISOString()};
  if (labelIds) next.labels = labels.filter((l) => labelIds.includes(l.id));
  if (items) next.items = items.map((item, n) => ({id: item.id || note.items?.[n]?.id || `${note.id}-q${n}`, text: item.text, checked: !!item.checked, indent: item.indent ? 1 : 0, position: n}));
  if (rest.type === 'text' && !items) next.items = [];
  return next;
}
