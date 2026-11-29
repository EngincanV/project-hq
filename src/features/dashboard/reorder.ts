// Pure order math for the dashboard's sortable project cards: moving, renumbering and 2D drop positions.

/** `list` with the item at `from` moved so it ends up at `to` (both clamped to the list). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || from >= list.length) return next;
  const target = Math.max(0, Math.min(list.length - 1, to));
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item as T);
  return next;
}

/**
 * Final index of an item moved from `from` when it is inserted before position `insertion` of the
 * current list (which still contains the item itself; `insertion` may be the list length = at the end).
 */
export function targetIndex(from: number, insertion: number): number {
  return insertion > from ? insertion - 1 : insertion;
}

export interface OrderChange {
  slug: string;
  order: number;
}

/**
 * The `order` values (1..n in `sequence`) that differ from `current`, the order each slug has now
 * (undefined = none). Only these files need to be written.
 */
export function orderChanges(sequence: readonly string[], current: (slug: string) => number | undefined): OrderChange[] {
  const changes: OrderChange[] = [];
  sequence.forEach((slug, i) => {
    const order = i + 1;
    if (current(slug) !== order) changes.push({ slug, order });
  });
  return changes;
}

/** `items` arranged by `slugs`; items `slugs` does not name keep their relative order at the end. */
export function applyOrder<T extends { slug: string }>(items: readonly T[], slugs: readonly string[]): T[] {
  const bySlug = new Map(items.map((item) => [item.slug, item]));
  const ordered = slugs.map((slug) => bySlug.get(slug)).filter((item): item is T => item !== undefined);
  const named = new Set(slugs);
  return [...ordered, ...items.filter((item) => !named.has(item.slug))];
}

export function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((slug, i) => slug === b[i]);
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface DropPosition {
  /** Insertion position in the current list (0..length): the drop lands before the item at this index. */
  index: number;
  /** `x`: cards sit side by side (indicator drawn as a vertical bar); `y`: a single column (horizontal bar). */
  axis: 'x' | 'y';
}

/** Groups boxes (in list order) into visual rows: a box starts a new row when it is below the row's top half. */
function rowsOf(boxes: readonly Box[]): { start: number; end: number; top: number; bottom: number }[] {
  const rows: { start: number; end: number; top: number; bottom: number }[] = [];
  boxes.forEach((box, i) => {
    const row = rows[rows.length - 1];
    if (row && box.top < row.top + (row.bottom - row.top) / 2) {
      row.end = i;
      row.bottom = Math.max(row.bottom, box.top + box.height);
    } else {
      rows.push({ start: i, end: i, top: box.top, bottom: box.top + box.height });
    }
  });
  return rows;
}

/**
 * Where a drop at (`x`, `y`) lands in a wrapping grid of `boxes` (in list order). The row is the one the
 * pointer is in (or the nearest one, in a gap or outside the grid); inside it the drop goes before the first
 * card whose horizontal middle is right of the pointer, else after the row's last card. When every row holds
 * one card (single-column layout) the vertical middles decide instead. Null when there are no boxes.
 */
export function dropPositionAt(boxes: readonly Box[], x: number, y: number): DropPosition | null {
  if (boxes.length === 0) return null;
  const rows = rowsOf(boxes);

  if (rows.every((row) => row.start === row.end)) {
    const index = boxes.findIndex((box) => y < box.top + box.height / 2);
    return { index: index === -1 ? boxes.length : index, axis: 'y' };
  }

  let row = rows[0]!;
  let best = Number.POSITIVE_INFINITY;
  for (const candidate of rows) {
    const distance = y < candidate.top ? candidate.top - y : y > candidate.bottom ? y - candidate.bottom : 0;
    if (distance < best) {
      best = distance;
      row = candidate;
    }
  }
  for (let i = row.start; i <= row.end; i++) {
    const box = boxes[i]!;
    if (x < box.left + box.width / 2) return { index: i, axis: 'x' };
  }
  return { index: row.end + 1, axis: 'x' };
}
