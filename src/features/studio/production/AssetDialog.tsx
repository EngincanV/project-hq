// Add or edit an external file link: kind, name, link or path, size and note.
import { useEffect, useState, type FormEvent } from 'react';
import { useMessages } from '../../../i18n';
import { Button, Input, Modal } from '../../../ui';
import type { AssetInput, AssetRef } from '../model';
import { productionMessages } from '../productionMessages';
import styles from './Production.module.css';

interface AssetDialogProps {
  open: boolean;
  /** The asset to edit; null adds a new one. */
  asset: AssetRef | null;
  onSave: (input: AssetInput) => Promise<void>;
  onClose: () => void;
}

const EMPTY = { kind: '', label: '', uri: '', size: '', note: '' };

export function AssetDialog({ open, asset, onSave, onClose }: AssetDialogProps) {
  const t = useMessages(productionMessages);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(asset ? { kind: asset.kind, label: asset.label, uri: asset.uri, size: asset.size ?? '', note: asset.note ?? '' } : EMPTY);
    setError('');
  }, [open, asset]);

  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    if (key === 'uri') setError('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.uri.trim()) {
      setError(t.uriRequired);
      return;
    }
    setBusy(true);
    try {
      await onSave({
        ...(asset ? { id: asset.id } : {}),
        // every field is sent: an emptied one is "" and clears (or resets) the stored value
        kind: form.kind.trim(),
        label: form.label.trim(),
        uri: form.uri.trim(),
        size: form.size.trim(),
        note: form.note.trim(),
      });
    } finally {
      setBusy(false);
    }
  };

  const formId = 'studio-asset-form';
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={asset ? t.editAsset(asset.label || asset.uri) : t.addAsset}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t.cancel}
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={busy}>
            {t.save}
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.form} onSubmit={submit} noValidate>
        <p className={styles.hint}>{t.assetsHint}</p>
        <Input
          label={t.assetUri}
          value={form.uri}
          hint={t.assetUriHint}
          error={error || undefined}
          spellCheck={false}
          autoComplete="off"
          onChange={set('uri')}
        />
        <Input label={t.assetLabel} value={form.label} autoComplete="off" onChange={set('label')} />
        <div className={styles.formRow}>
          <Input label={t.assetKind} value={form.kind} placeholder={t.assetKindPlaceholder} autoComplete="off" onChange={set('kind')} />
          <Input label={t.assetSize} value={form.size} placeholder={t.assetSizePlaceholder} autoComplete="off" onChange={set('size')} />
        </div>
        <Input label={t.assetNote} value={form.note} autoComplete="off" onChange={set('note')} />
      </form>
    </Modal>
  );
}
