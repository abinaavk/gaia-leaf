// Lightweight masonry: order is preserved, each card goes into the currently shortest column.

export function columnCount(width, view = 'grid') {
  if (view === 'list') return 1;
  if (width < 300) return 1;
  if (width < 600) return 2; // phones: two columns, like other note boards
  if (width < 900) return 2;
  if (width < 1100) return 3;
  if (width < 1300) return 4;
  if (width < 1700) return 5;
  return 6;
}

/** Rough card height in px, good enough for balancing before real measurements exist. */
export function estimateHeight(note) {
  let h = 56;
  if (note.title) h += 28;
  if (note.type === 'checklist') h += Math.min(note.items.length, 8) * 28 + (note.items.length > 8 ? 24 : 0);
  else h += Math.min(Math.ceil(note.body.length / 34) + (note.body.match(/\n/g) || []).length, 12) * 21;
  if (note.images?.length) h += 140;
  if (note.labels?.length) h += 30;
  return h;
}

/** Distribute items into `count` columns. `height(item)` gives its weight. */
export function distribute(items, count, height = () => 1) {
  const columns = Array.from({length: Math.max(1, count)}, () => []);
  const heights = columns.map(() => 0);
  for (const item of items) {
    let shortest = 0;
    for (let c = 1; c < columns.length; c++) if (heights[c] < heights[shortest] - 0.5) shortest = c;
    columns[shortest].push(item);
    heights[shortest] += height(item);
  }
  return columns;
}
