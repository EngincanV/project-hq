// Grip handle on a sortable dashboard card: arrow keys move the card; a click or tap opens move buttons.
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, GripVertical } from 'lucide-react';
import { useMessages } from '../../i18n';
import { dashboardMessages } from './messages';
import styles from './ReorderHandle.module.css';

interface ReorderHandleProps {
  name: string;
  /** The card's position (0-based) among `count` sortable cards. */
  index: number;
  count: number;
  /** Moves the card to position `to`. */
  onMove: (to: number) => void;
}

export function ReorderHandle({ name, index, count, onMove }: ReorderHandleProps) {
  const t = useMessages(dashboardMessages);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  // The control that moved the card. Its <li> is moved in the DOM, which can drop focus: give it back.
  const restore = useRef<HTMLButtonElement | null>(null);
  const menuId = useId();
  const hintId = useId();

  useLayoutEffect(() => {
    const el = restore.current;
    restore.current = null;
    if (!el?.isConnected) return;
    const target = el.disabled ? handleRef.current : el;
    if (target && document.activeElement !== target) target.focus();
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const move = (to: number, from: HTMLButtonElement) => {
    if (to < 0 || to >= count || to === index) return;
    restore.current = from;
    onMove(to);
  };

  const onHandleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const to =
      e.key === 'ArrowUp' || e.key === 'ArrowLeft'
        ? index - 1
        : e.key === 'ArrowDown' || e.key === 'ArrowRight'
          ? index + 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? count - 1
              : null;
    if (to === null) return;
    e.preventDefault();
    move(to, e.currentTarget);
  };

  const onWrapKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
      handleRef.current?.focus();
    }
  };

  const options = [
    { label: t.moveFirst, icon: <ChevronFirst size={16} />, to: 0, disabled: index === 0 },
    { label: t.moveEarlier, icon: <ChevronLeft size={16} />, to: index - 1, disabled: index === 0 },
    { label: t.moveLater, icon: <ChevronRight size={16} />, to: index + 1, disabled: index === count - 1 },
    { label: t.moveLast, icon: <ChevronLast size={16} />, to: count - 1, disabled: index === count - 1 },
  ];

  return (
    <div ref={wrapRef} className={styles.wrap} onKeyDown={onWrapKeyDown}>
      <button
        ref={handleRef}
        type="button"
        className={styles.handle}
        aria-label={t.reorderHandle(name)}
        aria-describedby={hintId}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        // Dragging from the grip moves the card as a whole (the <li> is the draggable element).
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onHandleKeyDown}
      >
        <GripVertical size={16} aria-hidden="true" />
      </button>
      <span id={hintId} className="visually-hidden">
        {t.reorderHint}
      </span>
      {open && (
        <div id={menuId} role="group" aria-label={t.reorderOptions(name)} className={styles.menu}>
          {options.map((option) => (
            <button
              key={option.label}
              type="button"
              className={styles.option}
              disabled={option.disabled}
              onClick={(e) => move(option.to, e.currentTarget)}
            >
              <span className={styles.optionIcon} aria-hidden="true">
                {option.icon}
              </span>
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
