// HTML5 drag and drop for the dashboard's project grid: which card is dragged and where it would land.
import { useRef, useState, type DragEvent, type MouseEvent } from 'react';
import { dropPositionAt, targetIndex, type DropPosition } from './reorder';

/** Clicks this soon after a drag ended are swallowed, so a drop never opens a project by accident. */
const CLICK_GUARD_MS = 400;

/** Boxes of the sortable items (marked with `data-sort-index`), in list order. */
function itemBoxes(list: HTMLElement) {
  return [...list.querySelectorAll<HTMLElement>('[data-sort-index]')].map((el) => el.getBoundingClientRect());
}

/**
 * `onMove(slug, to)` is called on a drop that changes the order. The payload lives in a ref because a quick
 * drag can reach `dragover` before React re-renders (same as the planner's useDragDrop).
 */
export function useCardDrag(onMove: (slug: string, to: number) => void) {
  const current = useRef<{ slug: string; from: number } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<DropPosition | null>(null);
  const endedAt = useRef(0);

  const end = () => {
    if (current.current) endedAt.current = Date.now();
    current.current = null;
    setDragging(null);
    setDrop(null);
  };

  /** Drop position for the pointer, or null when dropping there would not change anything. */
  const positionFor = (e: DragEvent<HTMLElement>): DropPosition | null => {
    const drag = current.current;
    const position = drag && dropPositionAt(itemBoxes(e.currentTarget), e.clientX, e.clientY);
    if (!drag || !position) return null;
    return targetIndex(drag.from, position.index) === drag.from ? null : position;
  };

  /** Accepts the drop and updates the indicator; only while a card of this list is dragged (never a file etc.). */
  const accept = (e: DragEvent<HTMLElement>) => {
    if (!current.current) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const next = positionFor(e);
    setDrop((prev) => (prev?.index === next?.index && prev?.axis === next?.axis ? prev : next));
  };

  /** Props for the `<ul>` that holds the items. */
  const listProps = {
    // dragenter too: when the element under the pointer changes, Blink takes drop acceptance from that
    // dragenter alone, so a release before the next dragover would otherwise be rejected.
    onDragEnter: accept,
    onDragOver: accept,
    onDragLeave: (e: DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrop(null);
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      const drag = current.current;
      if (!drag) return;
      e.preventDefault();
      const position = positionFor(e);
      if (position) onMove(drag.slug, targetIndex(drag.from, position.index));
      end();
    },
  };

  /** Props for one item (`<li>`); `label` is the text a drop outside the app would carry. */
  const itemProps = (slug: string, index: number, label: string) => ({
    draggable: true,
    'data-sort-index': index,
    onDragStart: (e: DragEvent<HTMLElement>) => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', label);
      current.current = { slug, from: index };
      setDragging(slug);
    },
    onDragEnd: end,
    onClickCapture: (e: MouseEvent<HTMLElement>) => {
      if (Date.now() - endedAt.current < CLICK_GUARD_MS) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
  });

  return { dragging, drop, listProps, itemProps };
}
