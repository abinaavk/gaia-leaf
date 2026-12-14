import {describe, expect, it} from 'vitest';
import {dropTarget, moveId, neighbours} from './reorder.js';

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
