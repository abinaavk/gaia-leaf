import {describe, expect, it} from 'vitest';
import {segments, highlightText} from './highlight.js';
import {canRedo, canUndo, createHistory, push, redo, undo} from './history.js';
import {ago, formatEdited, groupReminders, isOverdue, quickReminders, toLocalInput, wordCount} from './time.js';
import {rowText, sortNotes} from './list.js';

describe('highlight', () => {
  it('parses snippets without HTML', () => {
    expect(segments('a ⟦b⟧ <c>')).toEqual([{text: 'a ', mark: false}, {text: 'b', mark: true}, {text: ' <c>', mark: false}]);
    expect(segments('')).toEqual([]);
  });
  it('highlights query words case-insensitively and escapes regex', () => {
    expect(highlightText('Hello World', 'wor').filter((s) => s.mark).map((s) => s.text)).toEqual(['Wor']);
    expect(highlightText('a.b', '.*(')).toEqual([{text: 'a.b', mark: false}]);
    // A match at the very start must stay the marked piece.
    expect(highlightText('tomatoes and basil', 'tomat')).toEqual([{text: 'tomat', mark: true}, {text: 'oes and basil', mark: false}]);
  });
});

describe('history', () => {
  it('undoes and redoes snapshots', () => {
    let h = createHistory({t: 'a'});
    h = push(h, {t: 'b'});
    h = push(h, {t: 'b'});
    expect(h.past).toHaveLength(1);
    h = undo(h);
    expect(h.present.t).toBe('a');
    expect(canRedo(h)).toBe(true);
    h = redo(h);
    expect(h.present.t).toBe('b');
    expect(canUndo(undo(undo(h)))).toBe(false);
    expect(push(undo(h), {t: 'c'}).future).toEqual([]);
  });
});

describe('time', () => {
  const now = new Date(2026, 5, 10, 9, 0);
  it('offers sensible quick reminders', () => {
    expect(quickReminders(now).map((o) => o.id)).toEqual(['later', 'tomorrow', 'week']);
    expect(quickReminders(new Date(2026, 5, 10, 20, 0)).map((o) => o.id)).toEqual(['tomorrow', 'week']);
    const week = quickReminders(now).find((o) => o.id === 'week').date;
    expect(week.getDay()).toBe(1);
    expect(week > now).toBe(true);
  });
  it('formats and groups', () => {
    expect(formatEdited(new Date(2026, 5, 10, 8, 5).toISOString(), now)).toMatch(/^Edited /);
    expect(toLocalInput(now)).toBe('2026-06-10T09:00');
    const g = groupReminders([{reminder_at: '2026-02-01T00:00:00Z', reminder_done: true}, {reminder_at: '2026-03-01T00:00:00Z'}, {reminder_at: '2026-01-01T00:00:00Z'}]);
    expect(g.upcoming.map((n) => n.reminder_at)).toEqual(['2026-01-01T00:00:00Z', '2026-03-01T00:00:00Z']);
    expect(g.done).toHaveLength(1);
    expect(isOverdue({reminder_at: '2020-01-01T00:00:00Z', reminder_done: false})).toBe(true);
    expect(isOverdue({reminder_at: '2020-01-01T00:00:00Z', reminder_done: true})).toBe(false);
  });
});

describe('note list', () => {
  const now = new Date(2026, 5, 10, 9, 0);
  it('says how long ago a note changed', () => {
    expect(ago(new Date(2026, 5, 10, 8, 59, 40).toISOString(), now)).toBe('just now');
    expect(ago(new Date(2026, 5, 10, 8, 15).toISOString(), now)).toBe('45 min ago');
    expect(ago(new Date(2026, 5, 10, 6, 0).toISOString(), now)).toBe('3 h ago');
    expect(ago(new Date(2026, 5, 9, 23, 0).toISOString(), now)).toBe('Yesterday');
    expect(ago(new Date(2026, 5, 6, 9, 0).toISOString(), now)).toBe('4 d ago');
    expect(ago(new Date(2026, 1, 3).toISOString(), now)).not.toMatch(/ago/);
    expect(wordCount('  one two\nthree ')).toBe(3);
    expect(wordCount('')).toBe(0);
  });
  it('uses the first line as the title when a note has none', () => {
    expect(rowText({type: 'text', title: 'Hi', body: 'a\nb', items: []})).toEqual({title: 'Hi', preview: 'a\nb'});
    expect(rowText({type: 'text', title: '', body: '\n First line \nrest', items: []})).toEqual({title: 'First line', preview: 'rest'});
    expect(rowText({type: 'checklist', title: '', body: '', items: [{text: 'milk'}]})).toEqual({title: 'milk', preview: ''});
    expect(rowText({type: 'text', title: '', body: '', items: []}).title).toBe('Untitled');
  });
  it('sorts pinned first, then by your order or by last edit', () => {
    const notes = [
      {id: 'a', pinned: false, position: 1, updated_at: '2026-01-03T00:00:00Z'},
      {id: 'b', pinned: true, position: 5, updated_at: '2026-01-01T00:00:00Z'},
      {id: 'c', pinned: false, position: 0, updated_at: '2026-01-02T00:00:00Z'},
    ];
    expect(sortNotes(notes).map((n) => n.id)).toEqual(['b', 'c', 'a']);
    expect(sortNotes(notes, 'edited').map((n) => n.id)).toEqual(['b', 'a', 'c']);
  });
});
