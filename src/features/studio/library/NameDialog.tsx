// One-field dialog for "New doc", "New set" (asks for a title or name) and "Rename" (asks for a file name).
import { useEffect, useId, useState, type FormEvent } from 'react';
import { Button, Input, Modal } from '../../../ui';

interface NameDialogProps {
  open: boolean;
  title: string;
  label: string;
  submitLabel: string;
  /** Shown when the field is empty on submit. */
  requiredMessage: string;
  /** Formats an error thrown by onSubmit. */
  failedMessage: (error: string) => string;
  initialValue?: string;
  placeholder?: string;
  /** Hint under the field for the current value, e.g. the resulting file name. */
  hint?: (value: string) => string | undefined;
  onSubmit: (value: string) => Promise<void>;
  onClose: () => void;
}

export function NameDialog(props: NameDialogProps) {
  const { open, title, label, submitLabel, requiredMessage, failedMessage, initialValue = '', placeholder, hint, onSubmit, onClose } = props;
  const formId = useId();
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setValue(initialValue);
      setError('');
    }
  }, [open, initialValue]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) {
      setError(requiredMessage);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(value.trim());
    } catch (err) {
      setError(failedMessage(err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <Button type="submit" form={formId} variant="primary" loading={busy}>
          {submitLabel}
        </Button>
      }
    >
      <form id={formId} onSubmit={submit} noValidate>
        <Input
          label={label}
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            setValue(e.target.value);
            setError('');
          }}
          error={error || undefined}
          hint={hint?.(value)}
          autoComplete="off"
        />
      </form>
    </Modal>
  );
}
