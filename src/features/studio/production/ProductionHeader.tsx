// The production's header: inline-editable title, its format, summary, status, target and publish dates, and the
// delete action.
import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Button, IconButton, Input, Select } from '../../../ui';
import { CommitInput } from '../../project-shared/CommitInput';
import { CommitTextarea } from '../CommitTextarea';
import { studioMessages } from '../messages';
import { PRODUCTION_STATUSES, updateProductionFields, type Production, type ProductionFieldsPatch, type StudioFormat } from '../model';
import { productionMessages } from '../productionMessages';
import type { ProductionOp } from '../useProduction';
import styles from './Production.module.css';

interface ProductionHeaderProps {
  production: Production;
  format: StudioFormat | undefined;
  apply: (op: ProductionOp) => Promise<boolean>;
  onDelete: () => void;
}

export function ProductionHeader({ production, format, apply, onDelete }: ProductionHeaderProps) {
  const t = useMessages(productionMessages);
  const s = useMessages(studioMessages);
  const [editing, setEditing] = useState(false);
  const patch = (fields: ProductionFieldsPatch) => apply((p, ctx) => updateProductionFields(p, fields, ctx));

  return (
    <section className={styles.header} aria-labelledby="production-title">
      <div className={styles.titleRow}>
        {editing ? (
          <div className={styles.titleEdit}>
            <CommitInput
              label={t.titleLabel}
              hideLabel
              autoFocus
              value={production.title}
              validate={(v) => (v.trim() ? undefined : t.titleRequired)}
              onCommit={(title) => patch({ title })}
              onBlur={() => setEditing(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' || e.key === 'Enter') setEditing(false);
              }}
            />
            <h2 id="production-title" className="visually-hidden">
              {production.title}
            </h2>
          </div>
        ) : (
          <>
            <h2 id="production-title" className={styles.title}>
              {production.title}
            </h2>
            <IconButton label={t.editTitle} icon={<Pencil size={16} />} onClick={() => setEditing(true)} />
          </>
        )}
      </div>
      <p className={styles.formatLine}>
        {t.formatLabel}: {format ? format.name : t.unknownFormat(production.format)}
      </p>
      <CommitTextarea
        label={t.summary}
        rows={2}
        value={production.summary ?? ''}
        placeholder={t.summaryPlaceholder}
        onCommit={(summary) => patch({ summary: summary.trim() || null })}
      />
      <div className={styles.fieldsRow}>
        <Select
          label={t.status}
          value={production.status}
          options={PRODUCTION_STATUSES.map((value) => ({ value, label: s.statuses[value] }))}
          onChange={(status) => void patch({ status })}
        />
        <Input
          label={t.dueDate}
          type="date"
          value={production.due ?? ''}
          onChange={(e) => void patch({ due: e.target.value || null })}
        />
        <Input
          label={t.published}
          type="date"
          value={production.published ?? ''}
          onChange={(e) => void patch({ published: e.target.value || null })}
        />
      </div>
      <div className={styles.headerActions}>
        <Button variant="ghost" size="sm" icon={<Trash2 size={14} />} className={styles.dangerText} onClick={onDelete}>
          {t.deleteProduction}
        </Button>
      </div>
    </section>
  );
}
