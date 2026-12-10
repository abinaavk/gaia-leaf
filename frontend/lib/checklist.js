// Pure checklist helpers shared by the editor, the cards and the tests.
let counter = 0;
export const newKey = () => `k${Date.now().toString(36)}${(counter++).toString(36)}`;

export const makeItem = (text = '', extra = {}) => ({key: newKey(), text, checked: false, indent: 0, ...extra});

export const fromServer = (items) => items.map((i) => ({key: i.id, text: i.text, checked: !!i.checked, indent: i.indent || 0}));
export const toServer = (items) => items.map(({text, checked, indent}) => ({text, checked: !!checked, indent: indent ? 1 : 0}));

/** Split into the active list and the "completed" list, keeping original order in each. */
export function splitCompleted(items, moveCompleted = true) {
  if (!moveCompleted) return {open: items, done: []};
  return {open: items.filter((i) => !i.checked), done: items.filter((i) => i.checked)};
}

export const indentItem = (items, key, delta) =>
  items.map((i, n) => {
    if (i.key !== key) return i;
    // The first item can never be a child.
    return {...i, indent: n === 0 ? 0 : Math.max(0, Math.min(1, i.indent + delta))};
  });

export const toggleItem = (items, key) => items.map((i) => (i.key === key ? {...i, checked: !i.checked} : i));
export const deleteChecked = (items) => items.filter((i) => !i.checked);
export const uncheckAll = (items) => items.map((i) => (i.checked ? {...i, checked: false} : i));

/** Insert a new empty item right after `key` (or at the end). Returns [items, newKey]. */
export function insertAfter(items, key, text = '') {
  const item = makeItem(text);
  const at = items.findIndex((i) => i.key === key);
  if (at < 0) return [[...items, item], item.key];
  item.indent = items[at].indent;
  return [[...items.slice(0, at + 1), item, ...items.slice(at + 1)], item.key];
}

/** Move `key` so it sits before/after `targetKey`. */
export function moveItem(items, key, targetKey, after = false) {
  if (key === targetKey) return items;
  const moving = items.find((i) => i.key === key);
  if (!moving) return items;
  const rest = items.filter((i) => i.key !== key);
  const at = rest.findIndex((i) => i.key === targetKey);
  if (at < 0) return items;
  rest.splice(after ? at + 1 : at, 0, moving);
  return rest;
}

/** Text note -> checklist: every non-empty line becomes an item. Leading "- [ ]" / "- [x]" markers are honoured. */
export function bodyToItems(body) {
  return body.split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim()).map((line) => {
    const m = /^(\s*)(?:[-*]\s+)?(?:\[( |x|X)\]\s+)?(.*)$/.exec(line);
    const indent = m[1].length >= 2 ? 1 : 0;
    return makeItem(m[3] || line.trim(), {checked: m[2] === 'x' || m[2] === 'X', indent});
  });
}

/** Checklist -> text note: one line per item. */
export const itemsToBody = (items) => items.map((i) => (i.indent ? '  ' : '') + i.text).join('\n');

export const countDone = (items) => items.filter((i) => i.checked).length;
