import { applyOrder, dropPositionAt, moveItem, orderChanges, sameOrder, targetIndex, type Box } from './reorder';

describe('moveItem', () => {
  it('moves forward and backward', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('is a no-op for the same index and clamps the target', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 1, 1)).toEqual(list);
    expect(moveItem(list, 0, 99)).toEqual(['b', 'c', 'a']);
    expect(moveItem(list, 2, -5)).toEqual(['c', 'a', 'b']);
    expect(moveItem(list, 7, 0)).toEqual(list);
  });
});

describe('targetIndex', () => {
  it('discounts the dragged item when it is inserted after itself', () => {
    expect(targetIndex(0, 3)).toBe(2);
    expect(targetIndex(3, 0)).toBe(0);
    expect(targetIndex(1, 1)).toBe(1);
    expect(targetIndex(1, 2)).toBe(1);
  });
});

describe('orderChanges', () => {
  it('renumbers 1..n and reports only the values that change', () => {
    const current = new Map([
      ['a', 1],
      ['b', 2],
      ['c', 3],
    ]);
    // c moved to the front: everything shifts.
    expect(orderChanges(['c', 'a', 'b'], (s) => current.get(s))).toEqual([
      { slug: 'c', order: 1 },
      { slug: 'a', order: 2 },
      { slug: 'b', order: 3 },
    ]);
    // a and b swapped: c keeps 3 and is not written.
    expect(orderChanges(['b', 'a', 'c'], (s) => current.get(s))).toEqual([
      { slug: 'b', order: 1 },
      { slug: 'a', order: 2 },
    ]);
  });

  it('reports nothing when the order already matches', () => {
    const current = new Map([
      ['a', 1],
      ['b', 2],
    ]);
    expect(orderChanges(['a', 'b'], (s) => current.get(s))).toEqual([]);
  });

  it('numbers projects that have no order yet, and fixes gaps', () => {
    const current = new Map<string, number | undefined>([
      ['a', 5],
      ['b', undefined],
      ['c', 2],
    ]);
    expect(orderChanges(['c', 'a', 'b'], (s) => current.get(s))).toEqual([
      { slug: 'c', order: 1 },
      { slug: 'a', order: 2 },
      { slug: 'b', order: 3 },
    ]);
    expect(orderChanges(['x'], () => undefined)).toEqual([{ slug: 'x', order: 1 }]);
  });
});

describe('applyOrder', () => {
  it('arranges by slugs, skips unknown ones and appends unnamed items', () => {
    const items = [{ slug: 'a' }, { slug: 'b' }, { slug: 'c' }, { slug: 'new' }];
    expect(applyOrder(items, ['c', 'gone', 'a', 'b']).map((i) => i.slug)).toEqual(['c', 'a', 'b', 'new']);
  });

  it('compares orders', () => {
    expect(sameOrder(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(sameOrder(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(sameOrder(['a'], ['a', 'b'])).toBe(false);
  });
});

describe('dropPositionAt', () => {
  // Three columns of 100×80 boxes with 20px gaps: row 0 = 0,1,2 (y 0–80), row 1 = 3,4 (y 100–180).
  const grid = (count: number, columns: number): Box[] =>
    Array.from({ length: count }, (_, i) => ({
      left: (i % columns) * 120,
      top: Math.floor(i / columns) * 100,
      width: 100,
      height: 80,
    }));
  const boxes = grid(5, 3);

  it('inserts before or after a card by its horizontal middle', () => {
    expect(dropPositionAt(boxes, 10, 40)).toEqual({ index: 0, axis: 'x' });
    expect(dropPositionAt(boxes, 70, 40)).toEqual({ index: 1, axis: 'x' });
    expect(dropPositionAt(boxes, 250, 40)).toEqual({ index: 2, axis: 'x' });
    expect(dropPositionAt(boxes, 290, 40)).toEqual({ index: 3, axis: 'x' }); // after the row's last card
    expect(dropPositionAt(boxes, 130, 140)).toEqual({ index: 4, axis: 'x' });
  });

  it('handles gaps, the empty end of the last row and points outside the grid', () => {
    expect(dropPositionAt(boxes, 110, 40)).toEqual({ index: 1, axis: 'x' }); // horizontal gap
    expect(dropPositionAt(boxes, 10, 88)).toEqual({ index: 0, axis: 'x' }); // vertical gap, nearer row 0
    expect(dropPositionAt(boxes, 10, 95)).toEqual({ index: 3, axis: 'x' }); // vertical gap, nearer row 1
    expect(dropPositionAt(boxes, 300, 140)).toEqual({ index: 5, axis: 'x' }); // empty slot = end
    expect(dropPositionAt(boxes, 10, -50)).toEqual({ index: 0, axis: 'x' });
    expect(dropPositionAt(boxes, 10, 500)).toEqual({ index: 3, axis: 'x' });
    expect(dropPositionAt(boxes, 500, 500)).toEqual({ index: 5, axis: 'x' });
  });

  it('uses vertical middles in a single column', () => {
    const column = grid(3, 1);
    expect(dropPositionAt(column, 50, 10)).toEqual({ index: 0, axis: 'y' });
    expect(dropPositionAt(column, 50, 60)).toEqual({ index: 1, axis: 'y' });
    expect(dropPositionAt(column, 50, 90)).toEqual({ index: 1, axis: 'y' }); // gap
    expect(dropPositionAt(column, 50, 260)).toEqual({ index: 3, axis: 'y' });
  });

  it('returns null without boxes', () => {
    expect(dropPositionAt([], 0, 0)).toBeNull();
  });
});
