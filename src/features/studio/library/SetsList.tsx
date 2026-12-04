// `/p/:slug/studio/<characters|visuals>`: the sets of one kind as cards (name, description, first image as a lazily
// loaded thumbnail), with "new set".
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Palette, Plus, UserRound } from 'lucide-react';
import { useCurrentProject } from '../../../app/ProjectLayout';
import { useMessages } from '../../../i18n';
import { Badge, Button, EmptyState, Spinner } from '../../../ui';
import { isCssColor } from '../model';
import { NameDialog } from './NameDialog';
import type { AnySet, SetSpec } from './sets';
import { setsMessages } from './setsMessages';
import { StoredImage } from './StoredImage';
import { useSetList } from './useSets';
import styles from './Sets.module.css';

export function SetsList<S extends AnySet>({ spec }: { spec: SetSpec<S> }) {
  const t = useMessages(setsMessages);
  const k = t.kinds[spec.kind];
  const { slug } = useCurrentProject();
  const navigate = useNavigate();
  const { sets, loading, error, create } = useSetList(spec, slug);
  const [creating, setCreating] = useState(false);
  const base = `/p/${slug}/studio/${spec.route}`;
  const Icon = spec.kind === 'character' ? UserRound : Palette;

  if (loading) return <Spinner center />;
  if (error) return <EmptyState title={t.failed(error.message)} />;

  const newButton = (label: string) => (
    <Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreating(true)}>
      {label}
    </Button>
  );

  return (
    <div className={styles.section}>
      <div className={styles.header}>
        <p className={styles.intro}>{k.intro}</p>
        {sets.length > 0 && newButton(k.newSet)}
      </div>
      {sets.length === 0 ? (
        <EmptyState icon={<Icon size={32} />} title={k.emptyTitle} description={k.emptyText} action={newButton(k.firstSet)} />
      ) : (
        <ul className={styles.cards} aria-label={k.listLabel}>
          {sets.map(({ id, set, invalidName }) => {
            const name = set?.name || id;
            const first = set?.images?.[0];
            const palette = set && 'palette' in set ? (set.palette ?? []) : [];
            return (
              <li key={id} className={styles.card}>
                <span className={styles.thumb}>
                  {first ? (
                    <StoredImage
                      lazy
                      path={spec.dir(slug, id, first.file)}
                      alt={first.label || first.file}
                      missingLabel={t.imageMissing(first.file)}
                    />
                  ) : palette.length > 0 ? (
                    <span className={styles.paletteThumb} aria-hidden="true">
                      {palette.slice(0, 6).map((c, i) => (
                        // only a validated colour reaches the style (a url() here would load a remote resource)
                        <span key={i} data-invalid={isCssColor(c.value) ? undefined : 'true'} style={isCssColor(c.value) ? { background: c.value.trim() } : undefined} />
                      ))}
                    </span>
                  ) : (
                    <span className={styles.thumbIcon} aria-hidden="true">
                      <Icon size={28} />
                    </span>
                  )}
                </span>
                <span className={styles.cardBody}>
                  <Link to={`${base}/${encodeURIComponent(id)}`} className={styles.cardLink}>
                    {name}
                  </Link>
                  {set?.description && <span className={styles.cardText}>{set.description}</span>}
                  <span className={styles.cardMeta}>
                    {invalidName && (
                      <Badge tone="warning" title={t.invalidNameHint(id)}>
                        {t.invalidName}
                      </Badge>
                    )}
                    {set ? (
                      <>
                        <span>{t.imageCount(set.images?.length ?? 0)}</span>
                        {palette.length > 0 && <span>{t.colorCount(palette.length)}</span>}
                      </>
                    ) : (
                      <Badge tone="danger">{t.unreadable}</Badge>
                    )}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <NameDialog
        open={creating}
        title={k.newSet}
        label={t.name}
        placeholder={k.namePlaceholder}
        submitLabel={t.create}
        requiredMessage={t.nameRequired}
        failedMessage={t.failed}
        onClose={() => setCreating(false)}
        onSubmit={async (name) => {
          const id = await create(name);
          setCreating(false);
          navigate(`${base}/${id}`);
        }}
      />
    </div>
  );
}
