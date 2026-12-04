// Links of the production (published post, reference material...): a list plus a small add form.
import { useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Button, IconButton, Input } from '../../../ui';
import { ExternalLink } from '../../project-shared/ExternalLink';
import { isHttpUrl } from '../../project-shared/url';
import { updateProductionFields, type Production } from '../model';
import { productionMessages } from '../productionMessages';
import type { ProductionOp } from '../useProduction';
import styles from './Production.module.css';

interface LinksPanelProps {
  production: Production;
  apply: (op: ProductionOp) => Promise<boolean>;
}

export function LinksPanel({ production, apply }: LinksPanelProps) {
  const t = useMessages(productionMessages);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const links = production.links ?? [];

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!isHttpUrl(url.trim())) {
      setError(t.urlInvalid);
      return;
    }
    const ok = await apply((p, ctx) =>
      updateProductionFields(p, { links: [...(p.links ?? []), { label: label.trim(), url: url.trim() }] }, ctx),
    );
    if (ok) {
      setLabel('');
      setUrl('');
    }
  };

  const remove = (index: number) =>
    void apply((p, ctx) => updateProductionFields(p, { links: (p.links ?? []).filter((_, i) => i !== index) }, ctx));

  return (
    <section className={styles.sidePanel} aria-labelledby="production-links">
      <h3 id="production-links" className={styles.panelTitle}>
        {t.links}
      </h3>
      {links.length === 0 ? (
        <p className={styles.muted}>{t.noLinks}</p>
      ) : (
        <ul className={styles.plainList}>
          {links.map((link, i) => (
            <li key={`${i}-${link.url}`} className={styles.linkRow}>
              <ExternalLink href={link.url} className={styles.assetLabel}>
                {link.label || link.url}
              </ExternalLink>
              <IconButton size="sm" label={t.removeLink(link.label || link.url)} icon={<X size={14} />} onClick={() => remove(i)} />
            </li>
          ))}
        </ul>
      )}
      <form className={styles.inlineForm} onSubmit={add} noValidate aria-label={t.addLink}>
        <Input label={t.linkLabel} value={label} autoComplete="off" onChange={(e) => setLabel(e.target.value)} />
        <Input
          label={t.linkUrl}
          type="url"
          value={url}
          placeholder="https://"
          autoComplete="off"
          error={error || undefined}
          onChange={(e) => {
            setUrl(e.target.value);
            setError('');
          }}
        />
        <Button type="submit" size="sm" variant="secondary" icon={<Plus size={14} />}>
          {t.addLink}
        </Button>
      </form>
    </section>
  );
}
