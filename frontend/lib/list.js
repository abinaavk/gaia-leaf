// Pure helpers for the note list. Kept free of React so they can be unit tested.

/** Pinned first, then your own order (drag to reorder) or the most recently edited. */
export function sortNotes(list, order = 'custom') {
  return [...list].sort((a, b) => (b.pinned - a.pinned)
    || (order === 'edited' ? (b.updated_at || '').localeCompare(a.updated_at || '') : a.position - b.position)
    || a.id.localeCompare(b.id));
}

/** The title and preview a row shows. Notes without a title use their first line, like a page heading. */
export function rowText(note) {
  if (note.title.trim()) return {title: note.title, preview: note.type === 'text' ? note.body : ''};
  if (note.type === 'checklist') return {title: note.items[0]?.text.trim() || 'Untitled', preview: ''};
  const lines = note.body.split('\n');
  const first = lines.findIndex((l) => l.trim());
  if (first < 0) return {title: 'Untitled', preview: ''};
  return {title: lines[first].trim(), preview: lines.slice(first + 1).join('\n').trim()};
}
