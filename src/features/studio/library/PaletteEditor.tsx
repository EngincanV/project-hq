// Palette rows of a visual set: name + CSS colour with a swatch; add, edit (with a live swatch) and remove.
import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Button, IconButton } from '../../../ui';
import { PairDialog } from './PairDialog';
import { setsMessages } from './setsMessages';
import { isCssColor, type PaletteColor } from '../model';
import styles from './Sets.module.css';

interface PaletteEditorProps {
  palette: PaletteColor[];
  disabled?: boolean;
  onAdd: (color: PaletteColor) => Promise<boolean>;
  onUpdate: (index: number, color: PaletteColor) => Promise<boolean>;
  onRemove: (index: number) => void;
}

/** A swatch of `value`; an invalid colour shows an empty, crossed swatch instead of being applied. */
export function Swatch({ value, large }: { value: string; large?: boolean }) {
  const valid = isCssColor(value);
  return (
    <span
      className={large ? `${styles.swatch} ${styles.swatchLarge}` : styles.swatch}
      data-invalid={valid ? undefined : 'true'}
      style={valid ? { background: value.trim() } : undefined}
      aria-hidden="true"
    />
  );
}

export function PaletteEditor({ palette, disabled, onAdd, onUpdate, onRemove }: PaletteEditorProps) {
  const t = useMessages(setsMessages);
  const [editing, setEditing] = useState<{ index: number; color: PaletteColor } | 'new' | null>(null);
  const current = editing && editing !== 'new' ? editing.color : undefined;

  return (
    <>
      {palette.length === 0 ? (
        <p className={styles.none}>{t.noColors}</p>
      ) : (
        <ul className={styles.rows}>
          {palette.map((color, i) => (
            <li key={i} className={styles.row}>
              <Swatch value={color.value} />
              <span className={styles.rowMain}>{color.name}</span>
              <span className={styles.rowValue}>{color.value}</span>
              <span className={styles.rowActions}>
                <IconButton size="sm" label={t.editColor(color.name)} icon={<Pencil size={14} />} disabled={disabled} onClick={() => setEditing({ index: i, color })} />
                <IconButton size="sm" label={t.removeColor(color.name)} icon={<Trash2 size={14} />} disabled={disabled} onClick={() => onRemove(i)} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <div>
        <Button size="sm" icon={<Plus size={14} />} disabled={disabled} onClick={() => setEditing('new')}>
          {t.addColor}
        </Button>
      </div>
      <PairDialog
        open={editing !== null}
        title={current ? t.colorTitleEdit : t.colorTitleNew}
        first={{ label: t.colorName, placeholder: t.colorNamePlaceholder, maxLength: 40, validate: (v) => (v.trim() ? undefined : t.required) }}
        second={{
          label: t.colorValue,
          placeholder: t.colorValuePlaceholder,
          maxLength: 120,
          mono: true,
          validate: (v) => (isCssColor(v) ? undefined : t.colorInvalid),
        }}
        initial={[current?.name ?? '', current?.value ?? '']}
        submitLabel={current ? t.save : t.add}
        cancelLabel={t.cancel}
        preview={(name, value) => (
          <div className={styles.preview} aria-label={t.preview} role="group">
            <Swatch value={value} large />
            <span className={styles.rowMain}>{name || t.colorName}</span>
            <span className={styles.rowValue}>{value}</span>
          </div>
        )}
        onClose={() => setEditing(null)}
        onSave={(name, value) =>
          editing && editing !== 'new' ? onUpdate(editing.index, { name, value }) : onAdd({ name, value })
        }
      />
    </>
  );
}
