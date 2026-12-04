// External sources of a character set: links or paths to files kept outside the repo (photos, voice samples...).
import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Badge, Button, IconButton, Input, Modal } from '../../../ui';
import { CopyButton } from '../../project-shared/CopyButton';
import { ExternalLink } from '../../project-shared/ExternalLink';
import { isHttpUrl } from '../../project-shared/url';
import { setsMessages } from './setsMessages';
import type { AssetInput, AssetRef } from '../model';
import styles from './Sets.module.css';

interface ExternalAssetsProps {
  assets: AssetRef[];
  disabled?: boolean;
  /** Resolves false when it was refused or failed (the dialog stays open). */
  onSave: (input: AssetInput) => Promise<boolean>;
  onRemove: (id: string) => void;
}

export function ExternalAssets({ assets, disabled, onSave, onRemove }: ExternalAssetsProps) {
  const t = useMessages(setsMessages);
  const [editing, setEditing] = useState<{ asset?: AssetRef } | null>(null);

  return (
    <>
      {assets.length === 0 ? (
        <p className={styles.none}>{t.noExternal}</p>
      ) : (
        <ul className={styles.rows}>
          {assets.map((asset) => (
            <li key={asset.id} className={styles.row}>
              <Link2 size={16} className={styles.rowIcon} aria-hidden="true" />
              <span className={styles.assetText}>
                <span className={styles.assetHead}>
                  {isHttpUrl(asset.uri) ? (
                    <ExternalLink href={asset.uri} className={styles.assetLabel}>
                      {asset.label}
                    </ExternalLink>
                  ) : (
                    <span className={styles.assetLabel}>{asset.label}</span>
                  )}
                  <Badge>{asset.kind}</Badge>
                  {asset.size && <span className={styles.assetMeta}>{asset.size}</span>}
                </span>
                <span className={styles.rowValue}>{asset.uri}</span>
                {asset.note && <span className={styles.assetMeta}>{asset.note}</span>}
              </span>
              <span className={styles.rowActions}>
                {!isHttpUrl(asset.uri) && <CopyButton value={asset.uri} what={t.copyPath(asset.label)} />}
                <IconButton size="sm" label={t.editExternal(asset.label)} icon={<Pencil size={14} />} disabled={disabled} onClick={() => setEditing({ asset })} />
                <IconButton size="sm" label={t.removeExternal(asset.label)} icon={<Trash2 size={14} />} disabled={disabled} onClick={() => onRemove(asset.id)} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <div>
        <Button size="sm" icon={<Plus size={14} />} disabled={disabled} onClick={() => setEditing({})}>
          {t.addExternal}
        </Button>
      </div>
      <AssetDialog open={editing !== null} asset={editing?.asset} onClose={() => setEditing(null)} onSave={onSave} />
    </>
  );
}

interface AssetDialogProps {
  open: boolean;
  asset?: AssetRef;
  onClose: () => void;
  onSave: (input: AssetInput) => Promise<boolean>;
}

const EMPTY = { label: '', uri: '', kind: '', size: '', note: '' };

function AssetDialog({ open, asset, onClose, onSave }: AssetDialogProps) {
  const t = useMessages(setsMessages);
  const formId = useId();
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValues(asset ? { label: asset.label, uri: asset.uri, kind: asset.kind, size: asset.size ?? '', note: asset.note ?? '' } : EMPTY);
    setError(undefined);
  }, [open, asset]);

  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => {
    const value = e.target.value;
    setValues((v) => ({ ...v, [key]: value }));
    if (key === 'uri') setError(undefined);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!values.uri.trim()) {
      setError(t.required);
      return;
    }
    setBusy(true);
    const ok = await onSave({ ...(asset ? { id: asset.id } : {}), ...values });
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={asset ? t.externalTitleEdit : t.externalTitleNew}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t.cancel}
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={busy}>
            {asset ? t.save : t.add}
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.form} onSubmit={submit} noValidate>
        <Input label={t.assetLabel} placeholder={t.assetLabelPlaceholder} value={values.label} onChange={set('label')} maxLength={80} autoComplete="off" />
        <Input
          label={t.assetUri}
          hint={t.assetUriHint}
          value={values.uri}
          onChange={set('uri')}
          error={error}
          required
          maxLength={2048}
          className={styles.mono}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        <div className={styles.formRow}>
          <Input label={t.assetKind} placeholder={t.assetKindPlaceholder} value={values.kind} onChange={set('kind')} maxLength={40} autoComplete="off" />
          <Input label={t.assetSize} placeholder={t.assetSizePlaceholder} value={values.size} onChange={set('size')} maxLength={20} autoComplete="off" />
        </div>
        <Input label={t.assetNote} value={values.note} onChange={set('note')} maxLength={300} autoComplete="off" />
      </form>
    </Modal>
  );
}
