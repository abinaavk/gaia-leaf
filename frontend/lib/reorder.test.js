import {describe, expect, it} from 'vitest';
import {dropTarget, moveId, neighbours} from './reorder.js';
import {columnCount, distribute, estimateHeight} from './masonry.js';

describe('reorder', () => {
  it('moves ids before and after', () => {
    expect(moveId(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(moveId(['a', 'b', 'c'], 'a', 'c', true)).toEqual(['b', 'c', 'a']);
    expect(moveId(['a', 'b'], 'a', 'x')).toEqual(['a', 'b']);
  });
  it('finds the drop target', () => {
    const rects = [{id: 'a', left: 0, top: 0, width: 100, height: 100}, {id: 'b', left: 120, top: 0, width: 100, height: 100}];
    expect(dropTarget(rects, 130, 20)).toEqual({targetId: 'b', after: false});
    expect(dropTarget(rects, 130, 90)).toEqual({targetId: 'b', after: true});
    expect(dropTarget(rects, 400, 50).targetId).toBe('b');
    expect(dropTarget([], 1, 1)).toBeNull();
  });
  it('reports neighbours for the API', () => {
    expect(neighbours(['a', 'b', 'c'], 'a')).toEqual({before_id: 'b'});
    expect(neighbours(['a', 'b', 'c'], 'c')).toEqual({after_id: 'b'});
    expect(neighbours(['a'], 'a')).toBeNull();
  });
});

describe('masonry', () => {
  it('chooses columns by width', () => {
    expect([250, 400, 700, 1000, 1200, 1500, 2000].map((w) => columnCount(w))).toEqual([1, 2, 2, 3, 4, 5, 6]);
    expect(columnCount(2000, 'list')).toBe(1);
  });
  it('balances columns and preserves order', () => {
    const cols = distribute(['a', 'b', 'c', 'd'], 2, (x) => (x === 'a' ? 10 : 1));
    expect(cols).toEqual([['a'], ['b', 'c', 'd']]);
    expect(distribute([], 3)).toEqual([[], [], []]);
  });
  it('estimates taller cards for more content', () => {
    const base = {title: 't', body: 'x', type: 'text', items: [], images: [], labels: []};
    expect(estimateHeight({...base, body: 'x'.repeat(400)})).toBeGreaterThan(estimateHeight(base));
    expect(estimateHeight({...base, images: [1]})).toBeGreaterThan(estimateHeight(base));
  });
});
