// Add or edit one lesson: the rule, an optional area (suggested from the areas in use) and the source production.
import { useEffect, useId, useState, type FormEvent } from 'react';
import { useMessages } from '../../../i18n';
import { Button, Input, Modal, Textarea } from '../../../ui';
import { lessonsMessages } from './lessonsMessages';
import type { Lesson } from '../model';
import styles from './Lessons.module.css';

export interface LessonValues {
  text: string;
  area: string;
  source: string;
}

interface LessonDialogProps {
  open: boolean;
  /** The lesson being edited; undefined for a new one. */
  lesson?: Lesson;
  areas: string[];
  onClose: () => void;
  /** Resolves false when saving failed (the dialog stays open). */
  onSave: (values: LessonValues) => Promise<boolean>;
}

export function LessonDialog({ open, lesson, areas, onClose, onSave }: LessonDialogProps) {
  const t = useMessages(lessonsMessages);
  const formId = useId();
  const listId = useId();
  const [values, setValues] = useState<LessonValues>({ text: '', area: '', source: '' });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValues({ text: lesson?.text ?? '', area: lesson?.area ?? '', source: lesson?.source ?? '' });
    setError(undefined);
  }, [open, lesson]);

  const set = (key: keyof LessonValues, value: string) => setValues((v) => ({ ...v, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!values.text.trim()) {
      setError(t.required);
      return;
    }
    setBusy(true);
    const ok = await onSave(values);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={lesson ? t.editTitle : t.newTitle}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t.cancel}
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={busy}>
            {lesson ? t.save : t.add}
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.form} onSubmit={submit} noValidate>
        <Textarea
          label={t.text}
          hint={t.textHint}
          placeholder={t.textPlaceholder}
          value={values.text}
          onChange={(e) => {
            set('text', e.target.value);
            setError(undefined);
          }}
          error={error}
          rows={3}
          required
        />
        <Input
          label={t.area}
          hint={t.areaHint}
          value={values.area}
          onChange={(e) => set('area', e.target.value)}
          list={listId}
          maxLength={40}
          autoComplete="off"
        />
        <datalist id={listId}>
          {areas.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
        <Input
          label={t.source}
          hint={t.sourceHint}
          value={values.source}
          onChange={(e) => set('source', e.target.value)}
          maxLength={60}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </form>
    </Modal>
  );
}
