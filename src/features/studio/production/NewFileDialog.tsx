// "Add file" in a production: a text file name checked against the studio's text-file rules.
import { useEffect, useState, type FormEvent } from 'react';
import { useMessages } from '../../../i18n';
import { Button, Input, Modal } from '../../../ui';
import { productionMessages } from '../productionMessages';
import { fileNameProblem, newFileText } from '../productionFiles';
import { errorText } from '../errors';

interface NewFileDialogProps {
  open: boolean;
  /** Paths in the production folder. */
  existing: readonly string[];
  onCreate: (file: string, text: string) => Promise<void>;
  onClose: () => void;
}

export function NewFileDialog({ open, existing, onCreate, onClose }: NewFileDialogProps) {
  const t = useMessages(productionMessages);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setError('');
    }
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = fileNameProblem(name, existing);
    if (problem) {
      setError(t.fileProblems[problem]);
      return;
    }
    setBusy(true);
    try {
      await onCreate(name.trim(), newFileText(name.trim()));
    } catch (err) {
      setError(t.createFailed(errorText(err)));
    } finally {
      setBusy(false);
    }
  };

  const formId = 'studio-new-file';
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.addFile}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t.cancel}
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={busy}>
            {t.addFile}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate>
        <Input
          label={t.fileName}
          value={name}
          placeholder="notes.md"
          autoComplete="off"
          spellCheck={false}
          hint={t.fileNameHint}
          error={error || undefined}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
        />
      </form>
    </Modal>
  );
}
