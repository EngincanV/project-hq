// A small two-field dialog (palette colour, font role, image label and note), with optional validation of each
// field and a live preview of the values.
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Input, Modal } from '../../../ui';
import styles from './Sets.module.css';

export interface PairField {
  label: string;
  placeholder?: string;
  hint?: string;
  maxLength?: number;
  /** Returns an error message, or undefined when the value is fine. */
  validate?: (value: string) => string | undefined;
  mono?: boolean;
}

interface PairDialogProps {
  open: boolean;
  title: string;
  first: PairField;
  second: PairField;
  initial: [string, string];
  submitLabel: string;
  cancelLabel: string;
  /** Shown under the fields, updated while typing. */
  preview?: (first: string, second: string) => ReactNode;
  onClose: () => void;
  /** Receives trimmed values; resolves false when saving failed (the dialog stays open). */
  onSave: (first: string, second: string) => Promise<boolean>;
}

export function PairDialog({ open, title, first, second, initial, submitLabel, cancelLabel, preview, onClose, onSave }: PairDialogProps) {
  const formId = useId();
  const [values, setValues] = useState<[string, string]>(initial);
  const [errors, setErrors] = useState<[string | undefined, string | undefined]>([undefined, undefined]);
  const [busy, setBusy] = useState(false);
  const [a, b] = initial;

  useEffect(() => {
    if (!open) return;
    setValues([a, b]);
    setErrors([undefined, undefined]);
  }, [open, a, b]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: [string | undefined, string | undefined] = [first.validate?.(values[0]), second.validate?.(values[1])];
    setErrors(next);
    if (next[0] || next[1]) return;
    setBusy(true);
    const ok = await onSave(values[0].trim(), values[1].trim());
    setBusy(false);
    if (ok) onClose();
  }

  const field = (spec: PairField, i: 0 | 1) => (
    <Input
      label={spec.label}
      placeholder={spec.placeholder}
      hint={spec.hint}
      value={values[i]}
      maxLength={spec.maxLength}
      className={spec.mono ? styles.mono : undefined}
      onChange={(e) => {
        const value = e.target.value;
        setValues((v) => (i === 0 ? [value, v[1]] : [v[0], value]));
        setErrors((er) => (i === 0 ? [undefined, er[1]] : [er[0], undefined]));
      }}
      error={errors[i]}
      autoComplete="off"
      spellCheck={spec.mono ? false : undefined}
      autoCapitalize={spec.mono ? 'off' : undefined}
    />
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={busy}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.form} onSubmit={submit} noValidate>
        {field(first, 0)}
        {field(second, 1)}
        {preview?.(values[0].trim(), values[1].trim())}
      </form>
    </Modal>
  );
}
