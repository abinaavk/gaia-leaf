import {useCallback, useReducer, useRef, useState} from 'react';
import {canRedo, canUndo, createHistory, push, redo as redoH, undo as undoH} from './history.js';
import {fromServer, toServer} from './checklist.js';

const CONTENT = ['type', 'title', 'body', 'items'];
const snap = (d) => ({type: d.type, title: d.title, body: d.body, items: d.items});

export const emptyDraft = (type = 'text') => ({
  type, title: '', body: '', items: [], color: 'default', pinned: false, archived: false, labels: [],
  reminder_at: null, reminder_repeat: null, reminder_done: false, images: [], pending: [],
});

export const noteToDraft = (n) => ({
  type: n.type, title: n.title, body: n.body, items: fromServer(n.items || []), color: n.color, pinned: n.pinned,
  archived: n.archived, labels: n.labels || [], reminder_at: n.reminder_at, reminder_repeat: n.reminder_repeat,
  reminder_done: n.reminder_done, images: n.images || [], pending: [],
});

/** Fields the API stores, from a draft. */
export function draftPayload(d) {
  const payload = {
    type: d.type, title: d.title, body: d.type === 'text' ? d.body : '', color: d.color, pinned: d.pinned, archived: d.archived,
    reminder_at: d.reminder_at, reminder_repeat: d.reminder_repeat, reminder_done: d.reminder_done, label_ids: d.labels.map((l) => l.id),
  };
  if (d.type === 'checklist') payload.items = toServer(d.items);
  return payload;
}

/** Only what changed since `base` (a draftPayload). Conversions always carry both body and items. */
export function diffPayload(base, next) {
  const out = {};
  for (const key of Object.keys(next)) {
    if (JSON.stringify(base[key]) !== JSON.stringify(next[key])) out[key] = next[key];
  }
  if (out.type) {
    out.items = next.type === 'checklist' ? next.items : [];
    out.body = next.body;
  }
  return out;
}

export const isEmptyDraft = (d) =>
  !d.title.trim() && !d.body.trim() && !d.items.some((i) => i.text.trim()) && !d.images.length && !d.pending.length;

/** Draft state plus a content-only undo/redo history (colour, labels etc. are not undone). */
export function useDraft(initial) {
  const ref = useRef(initial);
  const [draft, setDraft] = useState(initial);
  const hist = useRef(createHistory(snap(initial)));
  const timer = useRef(null);
  const [, bump] = useReducer((n) => n + 1, 0);

  const commit = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = null;
    hist.current = push(hist.current, snap(ref.current));
    bump();
  }, []);

  const set = useCallback((patch) => {
    ref.current = {...ref.current, ...patch};
    setDraft(ref.current);
    if (CONTENT.some((k) => k in patch)) {
      clearTimeout(timer.current);
      timer.current = setTimeout(commit, 400);
    }
  }, [commit]);

  const apply = () => { ref.current = {...ref.current, ...hist.current.present}; setDraft(ref.current); bump(); };
  const undo = useCallback(() => { commit(); hist.current = undoH(hist.current); apply(); }, [commit]);
  const redo = useCallback(() => { commit(); hist.current = redoH(hist.current); apply(); }, [commit]);
  const reset = useCallback((next) => {
    clearTimeout(timer.current);
    ref.current = next;
    hist.current = createHistory(snap(next));
    setDraft(next);
  }, []);

  const dirty = JSON.stringify(snap(ref.current)) !== JSON.stringify(hist.current.present);
  return {draft, set, get: () => ref.current, undo, redo, reset, canUndo: canUndo(hist.current) || dirty, canRedo: canRedo(hist.current)};
}
