import {describe, expect, it} from 'vitest';
import {bodyToItems, deleteChecked, indentItem, insertAfter, itemsToBody, makeItem, moveItem, splitCompleted, toggleItem, uncheckAll} from './checklist.js';

const list = () => [makeItem('a', {key: 'a'}), makeItem('b', {key: 'b', checked: true}), makeItem('c', {key: 'c'})];

describe('checklist', () => {
  it('splits completed items and keeps order', () => {
    const {open, done} = splitCompleted(list());
    expect(open.map((i) => i.key)).toEqual(['a', 'c']);
    expect(done.map((i) => i.key)).toEqual(['b']);
    expect(splitCompleted(list(), false).done).toEqual([]);
  });
  it('toggles, unchecks and deletes checked', () => {
    expect(toggleItem(list(), 'a')[0].checked).toBe(true);
    expect(uncheckAll(list()).every((i) => !i.checked)).toBe(true);
    expect(deleteChecked(list()).map((i) => i.key)).toEqual(['a', 'c']);
  });
  it('indents one level only and never the first item', () => {
    let items = indentItem(list(), 'b', 1);
    expect(items[1].indent).toBe(1);
    items = indentItem(items, 'b', 1);
    expect(items[1].indent).toBe(1);
    expect(indentItem(items, 'b', -1)[1].indent).toBe(0);
    expect(indentItem(list(), 'a', 1)[0].indent).toBe(0);
  });
  it('inserts after an item and inherits its indent', () => {
    const items = indentItem(list(), 'a', 0);
    items[1].indent = 1;
    const [next, key] = insertAfter(items, 'b');
    expect(next).toHaveLength(4);
    expect(next[2].key).toBe(key);
    expect(next[2].indent).toBe(1);
  });
  it('moves items before and after a target', () => {
    expect(moveItem(list(), 'c', 'a').map((i) => i.key)).toEqual(['c', 'a', 'b']);
    expect(moveItem(list(), 'a', 'c', true).map((i) => i.key)).toEqual(['b', 'c', 'a']);
    expect(moveItem(list(), 'a', 'a')).toHaveLength(3);
  });
  it('converts text to items and back', () => {
    const items = bodyToItems('Milk\n\n- [x] Bread\n  - [ ] Rye\n');
    expect(items.map((i) => [i.text, i.checked, i.indent])).toEqual([['Milk', false, 0], ['Bread', true, 0], ['Rye', false, 1]]);
    expect(itemsToBody(items)).toBe('Milk\nBread\n  Rye');
  });
});
