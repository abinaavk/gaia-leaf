// Drag-and-drop maths. Kept free of the DOM so it can be unit tested.

/** Return a new array of ids with `id` moved before/after `targetId`. */
export function moveId(ids, id, targetId, after = false) {
  if (id === targetId || !ids.includes(id) || !ids.includes(targetId)) return ids;
  const rest = ids.filter((x) => x !== id);
  rest.splice(rest.indexOf(targetId) + (after ? 1 : 0), 0, id);
  return rest;
}

/**
 * Pick the drop target under a point. `rects` is [{id, left, top, width, height}] of the other cards.
 * Returns {targetId, after} or null when there is nothing to drop onto.
 */
export function dropTarget(rects, x, y) {
  if (!rects.length) return null;
  let best = null;
  for (const r of rects) {
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const inside = x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height;
    // Prefer the rectangle containing the pointer; otherwise the nearest centre.
    const distance = inside ? -1 : Math.hypot(x - cx, (y - cy) * 1.4);
    if (!best || distance < best.distance) best = {r, distance, cy};
  }
  return {targetId: best.r.id, after: y > best.cy};
}

/** Neighbour ids the API wants after `id` has been placed in `ids`. */
export function neighbours(ids, id) {
  const at = ids.indexOf(id);
  if (at < 0) return null;
  if (at < ids.length - 1) return {before_id: ids[at + 1]};
  if (at > 0) return {after_id: ids[at - 1]};
  return null;
}
