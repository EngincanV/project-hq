// Font roles of a visual set: role + family rows (the family name is previewed in that font when installed).
import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Button, IconButton } from '../../../ui';
import { PairDialog } from './PairDialog';
import { setsMessages } from './setsMessages';
import { fontFamilyStack, type FontRole } from '../model';
import styles from './Sets.module.css';

interface FontsEditorProps {
  fonts: FontRole[];
  disabled?: boolean;
  onAdd: (font: FontRole) => Promise<boolean>;
  onUpdate: (index: number, font: FontRole) => Promise<boolean>;
  onRemove: (index: number) => void;
}

/** The family as a CSS font-family list with a generic fallback; only a sanitised value reaches the style. */
function familyStyle(family: string) {
  const stack = fontFamilyStack(family, 'var(--font-sans)');
  return stack ? { fontFamily: stack } : undefined;
}

export function FontsEditor({ fonts, disabled, onAdd, onUpdate, onRemove }: FontsEditorProps) {
  const t = useMessages(setsMessages);
  const [editing, setEditing] = useState<{ index: number; font: FontRole } | 'new' | null>(null);
  const current = editing && editing !== 'new' ? editing.font : undefined;
  const required = (v: string) => (v.trim() ? undefined : t.required);

  return (
    <>
      {fonts.length === 0 ? (
        <p className={styles.none}>{t.noFonts}</p>
      ) : (
        <ul className={styles.rows}>
          {fonts.map((font, i) => (
            <li key={i} className={styles.row}>
              <span className={styles.rowLabel}>{font.role}</span>
              <span className={styles.rowMain} style={familyStyle(font.family)}>
                {font.family}
              </span>
              <span className={styles.rowActions}>
                <IconButton size="sm" label={t.editFont(font.role)} icon={<Pencil size={14} />} disabled={disabled} onClick={() => setEditing({ index: i, font })} />
                <IconButton size="sm" label={t.removeFont(font.role)} icon={<Trash2 size={14} />} disabled={disabled} onClick={() => onRemove(i)} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <div>
        <Button size="sm" icon={<Plus size={14} />} disabled={disabled} onClick={() => setEditing('new')}>
          {t.addFont}
        </Button>
      </div>
      <PairDialog
        open={editing !== null}
        title={current ? t.fontTitleEdit : t.fontTitleNew}
        first={{ label: t.fontRole, placeholder: t.fontRolePlaceholder, maxLength: 40, validate: required }}
        second={{ label: t.fontFamily, placeholder: t.fontFamilyPlaceholder, maxLength: 80, validate: required }}
        initial={[current?.role ?? '', current?.family ?? '']}
        submitLabel={current ? t.save : t.add}
        cancelLabel={t.cancel}
        preview={(_role, family) =>
          family ? (
            <p className={styles.fontPreview} style={familyStyle(family)} aria-label={t.preview}>
              {family}
            </p>
          ) : null
        }
        onClose={() => setEditing(null)}
        onSave={(role, family) => (editing && editing !== 'new' ? onUpdate(editing.index, { role, family }) : onAdd({ role, family }))}
      />
    </>
  );
}
