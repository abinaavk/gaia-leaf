// Small undo/redo stack for the note editor. Snapshots are plain JSON-able objects.
export function createHistory(initial, limit = 100) {
  return {past: [], present: initial, future: [], limit};
}
export function push(h, next) {
  if (JSON.stringify(next) === JSON.stringify(h.present)) return h;
  return {...h, past: [...h.past, h.present].slice(-h.limit), present: next, future: []};
}
export const canUndo = (h) => h.past.length > 0;
export const canRedo = (h) => h.future.length > 0;
export function undo(h) {
  if (!canUndo(h)) return h;
  return {...h, past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future]};
}
export function redo(h) {
  if (!canRedo(h)) return h;
  return {...h, past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1)};
}
