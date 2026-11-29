// "Milestones" dialog: add (name + optional due date), edit, mark released / reopen, delete with confirmation.
import { useState, type FormEvent } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { isDateString, type Milestone } from '../../data';
import { useMessages } from '../../i18n';
import { Button, ConfirmDialog, IconButton, Input, Modal } from '../../ui';
import { MilestoneStatus } from '../project-shared/MilestoneStatus';
import type { MilestoneProgress } from '../project-shared/milestones';
import { roadmapMessages } from './messages';
import type { MilestoneActions, MilestoneFields } from './useMilestoneActions';
import styles from './Milestones.module.css';

interface MilestonesDialogProps {
  milestones: readonly Milestone[];
  progress: MilestoneProgress;
  actions: MilestoneActions;
  onClose: () => void;
}

export function MilestonesDialog({ milestones, progress, actions, onClose }: MilestonesDialogProps) {
  const t = useMessages(roadmapMessages);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toDelete = milestones.find((m) => m.id === deleting);

  if (toDelete) {
    return (
      <ConfirmDialog
        open
        title={t.deleteMilestoneTitle}
        message={t.deleteMilestoneText(toDelete.name, progress[toDelete.id]?.total ?? 0)}
        confirmLabel={t.delete}
        danger
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          setBusy(true);
          await actions.remove(toDelete.id);
          setBusy(false);
          setDeleting(null);
        }}
      />
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t.milestones}
      size="lg"
      footer={
        <Button variant="primary" onClick={onClose}>
          {t.done}
        </Button>
      }
    >
      <div className={styles.dialog}>
        {milestones.length === 0 ? (
          <p className={styles.muted}>{t.noMilestones}</p>
        ) : (
          <ul className={styles.rows}>
            {milestones.map((m) =>
              editing === m.id ? (
                <li key={m.id} className={styles.row}>
                  <MilestoneForm
                    initial={{ name: m.name, due: m.due ?? '' }}
                    submitLabel={t.save}
                    onSubmit={async (fields) => {
                      const ok = await actions.edit(m.id, fields);
                      if (ok) setEditing(null);
                      return ok;
                    }}
                    onCancel={() => setEditing(null)}
                  />
                </li>
              ) : (
                <li key={m.id} className={styles.row}>
                  <div className={styles.rowText}>
                    <span className={styles.rowName}>{m.name}</span>
                    <code className={styles.tag}>@{m.id}</code>
                    <MilestoneStatus milestone={m} />
                  </div>
                  <div className={styles.rowActions}>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={m.released ? t.reopenLabel(m.name) : t.markReleasedLabel(m.name)}
                      onClick={() => void actions.setReleased(m.id, !m.released)}
                    >
                      {m.released ? t.reopen : t.markReleased}
                    </Button>
                    <IconButton size="sm" label={t.editMilestone(m.name)} icon={<Pencil size={14} />} onClick={() => setEditing(m.id)} />
                    <IconButton size="sm" label={t.deleteMilestone(m.name)} icon={<Trash2 size={14} />} onClick={() => setDeleting(m.id)} />
                  </div>
                </li>
              ),
            )}
          </ul>
        )}

        <section className={styles.addSection} aria-labelledby="milestone-add-title">
          <h3 id="milestone-add-title" className={styles.label}>
            {t.newMilestone}
          </h3>
          <MilestoneForm
            initial={{ name: '', due: '' }}
            submitLabel={t.add}
            resetOnSubmit
            onSubmit={actions.add}
          />
          <p className={styles.hint}>{t.milestoneTagHint}</p>
        </section>
      </div>
    </Modal>
  );
}

interface MilestoneFormProps {
  initial: MilestoneFields;
  submitLabel: string;
  resetOnSubmit?: boolean;
  /** Resolves true when saved. */
  onSubmit: (fields: MilestoneFields) => Promise<boolean>;
  /** Shown as a Cancel button (edit mode); the name field is focused then. */
  onCancel?: () => void;
}

function MilestoneForm({ initial, submitLabel, resetOnSubmit, onSubmit, onCancel }: MilestoneFormProps) {
  const t = useMessages(roadmapMessages);
  const [name, setName] = useState(initial.name);
  const [due, setDue] = useState(initial.due);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t.nameRequired);
      return;
    }
    setSaving(true);
    const ok = await onSubmit({ name: name.trim(), due: isDateString(due) ? due : '' });
    setSaving(false);
    if (ok && resetOnSubmit) {
      setName('');
      setDue('');
    }
  };

  return (
    <form className={styles.form} onSubmit={(e) => void submit(e)} noValidate>
      <div className={styles.formName}>
        <Input
          label={t.milestoneName}
          placeholder={t.milestoneNamePlaceholder}
          autoFocus={!!onCancel}
          value={name}
          error={error || undefined}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
        />
      </div>
      <div className={styles.formDue}>
        <Input label={t.milestoneDue} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </div>
      <div className={styles.formActions}>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {t.cancel}
          </Button>
        )}
        <Button variant={onCancel ? 'primary' : 'secondary'} type="submit" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
