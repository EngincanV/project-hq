// `/p/:slug/studio`: the productions board. A format picker (when there is more than one format), a status filter,
// "New production", and one column per stage of the selected format plus "Other".
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Clapperboard, Plus } from 'lucide-react';
import { useCurrentProject } from '../../../app/ProjectLayout';
import { useMessages } from '../../../i18n';
import { Button, cx, EmptyState, Select, Spinner } from '../../../ui';
import { countByFormat, DEFAULT_STATUSES, groupBoard } from '../board';
import { studioMessages } from '../messages';
import { PRODUCTION_STATUSES, type ProductionStatus } from '../model';
import { productionMessages } from '../productionMessages';
import { studioPath } from '../routes';
import { useProductions } from '../useProductions';
import { useStudioConfig } from '../useStudioConfig';
import { NewProductionDialog } from './NewProductionDialog';
import { ProductionBoard } from './ProductionBoard';
import styles from './Productions.module.css';

export function ProductionsView() {
  const { slug } = useCurrentProject();
  const t = useMessages(productionMessages);
  const s = useMessages(studioMessages);
  const navigate = useNavigate();
  const { config, loading: configLoading } = useStudioConfig(slug);
  const { productions, loading, error, create } = useProductions(slug);
  const [params, setParams] = useSearchParams();
  const [statuses, setStatuses] = useState<ReadonlySet<ProductionStatus>>(() => new Set(DEFAULT_STATUSES));
  const [creating, setCreating] = useState(false);

  const formats = config?.formats ?? [];
  const asked = params.get('format');
  const formatId = formats.some((f) => f.id === asked) ? (asked as string) : (formats[0]?.id ?? '');
  const board = useMemo(
    () => (config ? groupBoard(productions, config, formatId, statuses) : null),
    [productions, config, formatId, statuses],
  );
  const counts = useMemo(() => countByFormat(productions, statuses), [productions, statuses]);

  if (loading || configLoading) return <Spinner center />;
  if (error) return <EmptyState title={s.loadError} description={error.message} />;
  if (!config || !board) return null;

  if (formats.length === 0) {
    return (
      <EmptyState
        icon={<Clapperboard size={32} />}
        title={t.noFormatsTitle}
        description={t.noFormatsText}
        action={
          <Link className={styles.actionLink} to={studioPath(slug, 'setup')}>
            {t.openSetup}
          </Link>
        }
      />
    );
  }

  const toggleStatus = (status: ProductionStatus) =>
    setStatuses((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });

  const dialog = (
    <NewProductionDialog
      open={creating}
      formats={formats}
      initialFormat={formatId}
      taken={productions.map((p) => p.id)}
      onClose={() => setCreating(false)}
      onCreate={async (request) => {
        const id = await create(config, request);
        setCreating(false);
        navigate(studioPath(slug, 'productions', id));
      }}
    />
  );

  if (productions.length === 0) {
    return (
      <>
        <EmptyState
          icon={<Clapperboard size={32} />}
          title={t.emptyTitle}
          description={t.emptyText}
          action={
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreating(true)}>
              {t.firstProduction}
            </Button>
          }
        />
        {dialog}
      </>
    );
  }

  return (
    <div className={styles.view}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarStart}>
          {formats.length > 1 && (
            <div className={styles.formatPicker}>
              <Select
                label={t.format}
                value={formatId}
                options={formats.map((f) => ({ value: f.id, label: `${f.name} (${counts.get(f.id) ?? 0})` }))}
                onChange={(value) => setParams((prev) => {
                  const next = new URLSearchParams(prev);
                  next.set('format', value);
                  return next;
                }, { replace: true })}
              />
            </div>
          )}
          <div className={styles.filter} role="group" aria-label={t.statusFilter}>
            {PRODUCTION_STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={statuses.has(status)}
                className={cx(styles.filterChip, statuses.has(status) && styles.filterOn)}
                onClick={() => toggleStatus(status)}
              >
                {s.statuses[status]}
              </button>
            ))}
          </div>
        </div>
        <Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreating(true)}>
          {t.newProduction}
        </Button>
      </div>
      <ProductionBoard slug={slug} board={board} config={config} />
      {dialog}
    </div>
  );
}
