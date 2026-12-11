import {describe, expect, it} from 'vitest';
import {fitWithin, plan} from './images.js';
import {navMode, railCollapsed, swipeOutcome} from './mobile.js';
import {applyChanges, isLocal, localNote, viewKey} from './offline.js';

describe('image preparation', () => {
  it('fits large photos within 2000 px and keeps the aspect ratio', () => {
    expect(fitWithin(4000, 3000)).toEqual({width: 2000, height: 1500});
    expect(fitWithin(3000, 12000)).toEqual({width: 500, height: 2000});
    expect(fitWithin(1200, 800)).toBeNull();
    expect(fitWithin(0, 100)).toBeNull();
  });
  it('sends small supported files unchanged and converts the rest', () => {
    expect(plan({type: 'image/jpeg', size: 300_000}, 1200, 900)).toBeNull();
    expect(plan({type: 'image/png', size: 5_000_000}, 1200, 900)).toBeNull();
    expect(plan({type: 'image/jpeg', size: 6_000_000}, 4000, 3000)).toEqual({width: 2000, height: 1500, type: 'image/jpeg', force: true});
    expect(plan({type: 'image/png', size: 9_000_000}, 4000, 2000)).toEqual({width: 2000, height: 1000, type: 'image/webp', force: true});
    expect(plan({type: 'image/heic', size: 900_000}, 1500, 1000)).toEqual({width: 1500, height: 1000, type: 'image/jpeg', force: true});
    expect(plan({type: 'image/jpeg', size: 3_000_000}, 1800, 1200)).toEqual({width: 1800, height: 1200, type: 'image/jpeg', force: false});
  });
});

describe('swipe', () => {
  it('needs a long drag or a fast flick in the same direction', () => {
    expect(swipeOutcome(30, 300)).toBeNull();
    expect(swipeOutcome(120, 300)).toBe('right');
    expect(swipeOutcome(-120, 300)).toBe('left');
    expect(swipeOutcome(-90, 400)).toBeNull();
    expect(swipeOutcome(-50, 400, -0.9)).toBe('left');
    expect(swipeOutcome(50, 400, -0.9)).toBeNull();
  });
});

describe('offline copy', () => {
  it('caches plain views but not searches or filters', () => {
    expect(viewKey({view: 'notes'})).toBe('notes:notes:');
    expect(viewKey({view: 'label', label: 3})).toBe('notes:label:3');
    expect(viewKey({q: 'milk'})).toBeNull();
    expect(viewKey({type: 'checklist'})).toBeNull();
  });
  it('builds a local note that sorts first and keeps its labels', () => {
    const labels = [{id: 1, name: 'home'}, {id: 2, name: 'work'}];
    const a = localNote({title: 'A', items: [{text: 'milk'}, {text: 'eggs', checked: true}], label_ids: [2]}, labels, 'local-a', '2026-01-01T00:00:00Z');
    const b = localNote({body: 'B'}, labels, 'local-b', '2026-01-02T00:00:00Z');
    expect(isLocal(a.id)).toBe(true);
    expect(isLocal(42)).toBe(false);
    expect(a.type).toBe('checklist');
    expect(a.items.map((i) => [i.text, i.checked])).toEqual([['milk', false], ['eggs', true]]);
    expect(a.labels).toEqual([labels[1]]);
    expect(b.type).toBe('text');
    expect(b.position).toBeLessThan(a.position);
    expect(a.position).toBeLessThan(-1e14);
  });
  it('shows queued edits on the note', () => {
    const labels = [{id: 1, name: 'home'}];
    const note = {id: 7, title: 'Old', type: 'checklist', items: [{id: 70, text: 'a', checked: false}], labels: []};
    const next = applyChanges(note, {title: 'New', label_ids: [1], items: [{text: 'a', checked: true}, {text: 'b'}]}, labels);
    expect(next.title).toBe('New');
    expect(next.labels).toEqual(labels);
    expect(next.items.map((i) => [i.id, i.text, i.checked])).toEqual([[70, 'a', true], ['7-q1', 'b', false]]);
    expect(applyChanges(note, {type: 'text', body: 'x'}).items).toEqual([]);
    expect(note.title).toBe('Old');
  });
});

describe('navigation by screen size', () => {
  it('uses a drawer on phones, a rail on tablets and a sidebar on computers', () => {
    expect(navMode(390)).toBe('drawer');
    expect(navMode(599)).toBe('drawer');
    expect(navMode(600)).toBe('rail');
    expect(navMode(899)).toBe('rail');
    expect(navMode(900)).toBe('sidebar');
    expect(navMode(1920)).toBe('sidebar');
  });
  it('keeps the saved sidebar choice and otherwise collapses below 1200 px', () => {
    expect(railCollapsed('collapsed', 1600)).toBe(true);
    expect(railCollapsed('expanded', 1000)).toBe(false);
    expect(railCollapsed(null, 1000)).toBe(true);
    expect(railCollapsed(null, 1280)).toBe(false);
  });
});
