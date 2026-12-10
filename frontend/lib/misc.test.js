import {describe, expect, it} from 'vitest';
import {segments, highlightText} from './highlight.js';
import {canRedo, canUndo, createHistory, push, redo, undo} from './history.js';
import {formatEdited, groupReminders, isOverdue, quickReminders, toLocalInput} from './time.js';

describe('highlight', () => {
  it('parses snippets without HTML', () => {
    expect(segments('a ⟦b⟧ <c>')).toEqual([{text: 'a ', mark: false}, {text: 'b', mark: true}, {text: ' <c>', mark: false}]);
    expect(segments('')).toEqual([]);
  });
  it('highlights query words case-insensitively and escapes regex', () => {
    expect(highlightText('Hello World', 'wor').filter((s) => s.mark).map((s) => s.text)).toEqual(['Wor']);
    expect(highlightText('a.b', '.*(')).toEqual([{text: 'a.b', mark: false}]);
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
