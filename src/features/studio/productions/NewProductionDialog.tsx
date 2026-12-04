// "New production": title, format, optional target date and summary. The id (folder name) is derived from the
// title and shown as a hint; the files come from the format's starter artefacts and templates.
import { useEffect, useState, type FormEvent } from 'react';
import { useMessages } from '../../../i18n';
import { Button, Input, Modal, Select, Textarea } from '../../../ui';
import { studioMessages } from '../messages';
import type { StudioFormat } from '../model';
import { productionMessages } from '../productionMessages';
import { newProductionId, ProductionRefusedError, type NewProductionRequest } from '../useProductions';
import { studioErrorText } from '../errors';
import styles from './Productions.module.css';

interface NewProductionDialogProps {
  open: boolean;
  formats: readonly StudioFormat[];
  initialFormat: string;
  /** Production ids in use (for the folder hint). */
  taken: readonly string[];
  onCreate: (request: NewProductionRequest) => Promise<void>;
  onClose: () => void;
}

export function NewProductionDialog({ open, formats, initialFormat, taken, onCreate, onClose }: NewProductionDialogProps) {
  const t = useMessages(productionMessages);
  const s = useMessages(studioMessages);
  const [title, setTitle] = useState('');
  const [formatId, setFormatId] = useState(initialFormat);
  const [due, setDue] = useState('');
  const [summary, setSummary] = useState('');
  const [titleError, setTitleError] = useState('');
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setFormatId(initialFormat);
    setDue('');
    setSummary('');
    setTitleError('');
    setFailure('');
  }, [open, initialFormat]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError(t.titleRequired);
      return;
    }
    setBusy(true);
    setFailure('');
    try {
      await onCreate({ title: title.trim(), formatId, due: due || undefined, summary: summary.trim() || undefined });
    } catch (err) {
      const message = err instanceof ProductionRefusedError ? s.refusals[err.refusal.code] : studioErrorText(err, s);
      setFailure(t.createFailed(message));
    } finally {
      setBusy(false);
    }
  };

  const formId = 'studio-new-production';
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.dialogTitle}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t.cancel}
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={busy}>
            {t.create}
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.form} onSubmit={submit} noValidate>
        <Input
          label={t.title}
          value={title}
          placeholder={t.titlePlaceholder}
          autoComplete="off"
          error={titleError || undefined}
          hint={title.trim() ? t.folderHint(newProductionId(title, taken)) : undefined}
          onChange={(e) => {
            setTitle(e.target.value);
            setTitleError('');
          }}
        />
        {formats.length > 1 && (
          <Select
            label={t.format}
            value={formatId}
            options={formats.map((f) => ({ value: f.id, label: f.name }))}
            onChange={setFormatId}
          />
        )}
        <Input label={t.dueDate} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <Textarea label={t.summary} hint={t.summaryHint} rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} />
        {failure && (
          <p role="alert" className={styles.formError}>
            {failure}
          </p>
        )}
      </form>
    </Modal>
  );
}
