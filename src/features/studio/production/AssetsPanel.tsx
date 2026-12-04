// External files of the production (renders, audio, footage...): only a link or path is stored, never the file.
import { useState } from 'react';
import { Link2, Pencil, X } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Badge, Button, IconButton } from '../../../ui';
import { CopyButton } from '../../project-shared/CopyButton';
import { ExternalLink } from '../../project-shared/ExternalLink';
import { isHttpUrl } from '../../project-shared/url';
import { attachAsset, removeAsset, type AssetRef, type Production } from '../model';
import { productionMessages } from '../productionMessages';
import type { ProductionOp } from '../useProduction';
import { AssetDialog } from './AssetDialog';
import styles from './Production.module.css';

interface AssetsPanelProps {
  production: Production;
  apply: (op: ProductionOp) => Promise<boolean>;
}

export function AssetsPanel({ production, apply }: AssetsPanelProps) {
  const t = useMessages(productionMessages);
  const [editing, setEditing] = useState<AssetRef | 'new' | null>(null);
  const assets = production.assets ?? [];

  return (
    <section className={styles.sidePanel} aria-labelledby="production-assets">
      <div className={styles.panelHead}>
        <h3 id="production-assets" className={styles.panelTitle}>
          {t.assets}
        </h3>
        <Button size="sm" variant="secondary" icon={<Link2 size={14} />} onClick={() => setEditing('new')}>
          {t.addAsset}
        </Button>
      </div>
      <p className={styles.hint}>{t.assetsHint}</p>
      {assets.length === 0 ? (
        <p className={styles.muted}>{t.noAssets}</p>
      ) : (
        <ul className={styles.plainList}>
          {assets.map((asset) => (
            <li key={asset.id} className={styles.asset}>
              <div className={styles.assetMain}>
                <div className={styles.assetTitle}>
                  {asset.kind && <Badge>{asset.kind}</Badge>}
                  {isHttpUrl(asset.uri) ? (
                    <ExternalLink href={asset.uri} className={styles.assetLabel}>
                      {asset.label || asset.uri}
                    </ExternalLink>
                  ) : (
                    <span className={styles.assetLabel}>{asset.label || asset.uri}</span>
                  )}
                  {asset.size && <span className={styles.stageMeta}>{asset.size}</span>}
                </div>
                {!isHttpUrl(asset.uri) && <code className={styles.assetUri}>{asset.uri}</code>}
                {asset.note && <p className={styles.assetNote}>{asset.note}</p>}
              </div>
              <div className={styles.rowActions}>
                {!isHttpUrl(asset.uri) && <CopyButton value={asset.uri} what={t.copyLocator(asset.label || asset.uri)} />}
                <IconButton size="sm" label={t.editAsset(asset.label || asset.uri)} icon={<Pencil size={14} />} onClick={() => setEditing(asset)} />
                <IconButton
                  size="sm"
                  label={t.removeAsset(asset.label || asset.uri)}
                  icon={<X size={14} />}
                  onClick={() => void apply((p, ctx) => removeAsset(p, asset.id, ctx))}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <AssetDialog
        open={editing !== null}
        asset={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onSave={async (input) => {
          // the form sends every field; an emptied size or note is "" and clears the stored value
          const ok = await apply((p, ctx) => attachAsset(p, input, ctx));
          if (ok) setEditing(null);
        }}
      />
    </section>
  );
}
