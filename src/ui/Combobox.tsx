// Labelled text input with a list of suggestions (WAI-ARIA combobox with a listbox popup).
//
// Free text is always allowed: the list only suggests. Typing filters the options (case-insensitive substring),
// ArrowDown / ArrowUp move the active option (opening the list first), Enter picks the active option (with none
// active Enter does what it does in a plain input, e.g. submit the form), Escape closes the list first and only
// then reaches the caller's `onKeyDown`, a click or tap picks. Focus never leaves the input (aria-activedescendant).
//
// The list is portalled to <body> with fixed positioning, so scrolling containers, narrow parents and dialogs
// cannot clip it; it follows the input on scroll / resize, opens upwards when there is more room above and
// limits its height to the visible viewport (the on-screen keyboard included, through visualViewport).
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '../i18n';
import { cx } from './cx';
import { describedBy, Field, fieldControlClass } from './Field';
import styles from './Combobox.module.css';

export interface ComboboxOption {
  /** Unique among the options. */
  id: string;
  /** Matched against the typed text; shown unless `content` is given. */
  label: string;
  /** Group heading; consecutive options with the same group are shown under one heading. */
  group?: string;
  /** What the option shows (and its accessible name); defaults to `label`. */
  content?: ReactNode;
}

export interface ComboboxProps<T extends ComboboxOption = ComboboxOption>
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'role' | 'onSelect' | 'list'> {
  /** Visible label (required for accessibility; use `hideLabel` to hide it visually). */
  label: string;
  hint?: string;
  error?: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  /** Every suggestion; the component filters them by the typed text. */
  options: readonly T[];
  /** An option was picked (Enter on the active option, click or tap). The input keeps focus. */
  onPick: (option: T) => void;
  /** Also open the list when the input gets focus (otherwise on click, typing or ArrowDown / ArrowUp). */
  openOnFocus?: boolean;
  /** Locale for case-insensitive matching; defaults to the UI language. */
  locale?: string;
}

/** Lower-case for matching. The Turkish dotted/dotless i pairs match each other whatever the locale. */
export function foldText(text: string, locale?: string): string {
  return text.toLocaleLowerCase(locale).replace(/i\u0307/g, 'i').replace(/\u0131/g, 'i');
}

/** Options whose label contains `query` (case-insensitive); all of them for an empty query. */
export function filterOptions<T extends Pick<ComboboxOption, 'label'>>(options: readonly T[], query: string, locale?: string): T[] {
  const q = foldText(query.trim(), locale);
  return q ? options.filter((o) => foldText(o.label, locale).includes(q)) : [...options];
}

const GAP = 4;
const MARGIN = 8;
const MAX_HEIGHT = 320;
const MIN_WIDTH = 260;
/** Below this much room under the input the list opens upwards, when there is more room above. */
const FLIP_BELOW = 200;

/** Where the list goes for an input at `rect`, in fixed (layout viewport) coordinates. */
function listPosition(rect: DOMRect): CSSProperties {
  const vv = window.visualViewport;
  const top = vv ? vv.offsetTop : 0;
  const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  const left = vv ? vv.offsetLeft : 0;
  const right = vv ? vv.offsetLeft + vv.width : window.innerWidth;
  const below = bottom - rect.bottom - GAP - MARGIN;
  const above = rect.top - top - GAP - MARGIN;
  const up = below < Math.min(MAX_HEIGHT, FLIP_BELOW) && above > below;
  const width = Math.min(Math.max(rect.width, MIN_WIDTH), right - left - 2 * MARGIN);
  const x = Math.min(Math.max(rect.left, left + MARGIN), right - MARGIN - width);
  return {
    left: x,
    width,
    maxHeight: Math.max(Math.min(MAX_HEIGHT, up ? above : below), 96),
    ...(up ? { bottom: window.innerHeight - rect.top + GAP } : { top: rect.bottom + GAP }),
  };
}

function samePosition(a: CSSProperties, b: CSSProperties): boolean {
  const keys = ['left', 'width', 'maxHeight', 'top', 'bottom'] as const;
  return keys.every((k) => a[k] === b[k]);
}

export function Combobox<T extends ComboboxOption = ComboboxOption>({
  label,
  hint,
  error,
  hideLabel,
  value,
  onChange,
  options,
  onPick,
  openOnFocus = false,
  locale,
  id,
  className,
  onKeyDown,
  onBlur,
  onFocus,
  onClick,
  ...rest
}: ComboboxProps<T>) {
  const [lang] = useLang();
  const autoId = useId();
  const inputId = id ?? autoId;
  const listId = `${inputId}-list`;
  const optionId = (index: number) => `${inputId}-option-${index}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState<CSSProperties | null>(null);

  const shown = filterOptions(options, value, locale ?? lang);
  const expanded = open && shown.length > 0;
  const activeIndex = expanded && active < shown.length ? active : -1;

  const close = () => {
    setOpen(false);
    setActive(-1);
  };

  const pick = (option: T) => {
    close();
    onPick(option);
  };

  const place = useCallback(() => {
    if (!inputRef.current) return;
    const next = listPosition(inputRef.current.getBoundingClientRect());
    setPosition((prev) => (prev && samePosition(prev, next) ? prev : next));
  }, []);

  // The input can move without a scroll or resize (the layout around it changes): follow it after every render.
  useLayoutEffect(() => {
    if (expanded) place();
  });

  useLayoutEffect(() => {
    if (!expanded) {
      setPosition(null);
      return;
    }
    place();
    const onScroll = (e: Event) => {
      if (e.target !== listRef.current) place();
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', place);
    // A dialog that slides in moves the input once its animation ends.
    window.addEventListener('animationend', place, true);
    window.addEventListener('transitionend', place, true);
    window.visualViewport?.addEventListener('resize', place);
    window.visualViewport?.addEventListener('scroll', place);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('animationend', place, true);
      window.removeEventListener('transitionend', place, true);
      window.visualViewport?.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('scroll', place);
    };
  }, [expanded, place]);

  // Keep the active option in view while moving through a long list.
  useEffect(() => {
    if (activeIndex < 0) return;
    document.getElementById(`${inputId}-option-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, inputId]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!e.nativeEvent.isComposing) {
      const count = shown.length;
      switch (e.key) {
        case 'ArrowDown':
          if (count === 0) break;
          e.preventDefault();
          if (!expanded) {
            setOpen(true);
            setActive(e.altKey ? -1 : 0);
          } else setActive((a) => (a + 1 >= count ? 0 : a + 1));
          return;
        case 'ArrowUp':
          if (count === 0) break;
          e.preventDefault();
          if (!expanded) {
            setOpen(true);
            setActive(count - 1);
          } else setActive((a) => (a <= 0 ? count - 1 : a - 1));
          return;
        case 'Enter':
          if (activeIndex >= 0) {
            e.preventDefault();
            pick(shown[activeIndex]);
            return;
          }
          break;
        case 'Escape':
          if (expanded) {
            e.preventDefault();
            e.stopPropagation();
            close();
            return;
          }
          break;
        case 'Tab':
          close();
          break;
      }
    }
    onKeyDown?.(e);
  };

  // Consecutive options with the same group share a heading.
  const sections: { group?: string; items: { option: T; index: number }[] }[] = [];
  shown.forEach((option, index) => {
    const last = sections[sections.length - 1];
    if (last && last.group === option.group) last.items.push({ option, index });
    else sections.push({ group: option.group, items: [{ option, index }] });
  });

  const renderOption = ({ option, index }: { option: T; index: number }) => (
    <div
      key={option.id}
      id={optionId(index)}
      role="option"
      aria-selected={index === activeIndex}
      className={cx(styles.option, index === activeIndex && styles.active)}
      onMouseMove={() => index !== activeIndex && setActive(index)}
      onClick={() => pick(option)}
    >
      {option.content ?? option.label}
    </div>
  );

  return (
    <Field id={inputId} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      <input
        ref={inputRef}
        id={inputId}
        className={cx(fieldControlClass, className)}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
        autoComplete="off"
        {...describedBy(inputId, hint, error)}
        {...rest}
        value={value}
        onChange={(e) => {
          setOpen(true);
          setActive(-1);
          onChange(e.target.value);
        }}
        onKeyDown={handleKeyDown}
        onClick={(e) => {
          setOpen(true);
          onClick?.(e);
        }}
        onFocus={(e) => {
          if (openOnFocus) setOpen(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          close();
          onBlur?.(e);
        }}
      />
      {expanded &&
        createPortal(
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={label}
            className={styles.list}
            style={position ?? { visibility: 'hidden' }}
            // Keep focus (and the on-screen keyboard) on the input while an option is clicked or tapped.
            onMouseDown={(e) => e.preventDefault()}
          >
            {sections.map((section, i) =>
              section.group === undefined ? (
                section.items.map(renderOption)
              ) : (
                <div key={`${i}:${section.group}`} role="group" aria-labelledby={`${inputId}-group-${i}`} className={styles.group}>
                  <div id={`${inputId}-group-${i}`} role="presentation" className={styles.groupLabel}>
                    {section.group}
                  </div>
                  {section.items.map(renderOption)}
                </div>
              ),
            )}
          </div>,
          document.body,
        )}
    </Field>
  );
}
