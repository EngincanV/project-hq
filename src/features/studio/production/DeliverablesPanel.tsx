// The format's deliverables for this production: ready or not, where it went (URL) and a note.
import { useMessages } from '../../../i18n';
import { CommitInput } from '../../project-shared/CommitInput';
import { ExternalLink } from '../../project-shared/ExternalLink';
import { isHttpUrl, isValidOptionalUrl } from '../../project-shared/url';
import { setDeliverable, type DeliverablePatch, type Production, type StudioFormat } from '../model';
import { productionMessages } from '../productionMessages';
import type { ProductionOp } from '../useProduction';
import styles from './Production.module.css';

interface DeliverablesPanelProps {
  production: Production;
  format: StudioFormat | undefined;
  apply: (op: ProductionOp) => Promise<boolean>;
}

export function DeliverablesPanel({ production, format, apply }: DeliverablesPanelProps) {
  const t = useMessages(productionMessages);
  const specs = format?.deliverables ?? [];
  const patch = (id: string, value: DeliverablePatch) => apply((p, ctx) => setDeliverable(p, ctx.format, id, value, ctx));

  return (
    <section className={styles.sidePanel} aria-labelledby="production-deliverables">
      <h3 id="production-deliverables" className={styles.panelTitle}>
        {t.deliverables}
      </h3>
      {specs.length === 0 ? (
        <p className={styles.muted}>{t.noDeliverables}</p>
      ) : (
        <ul className={styles.plainList}>
          {specs.map((spec) => {
            const progress = production.deliverables?.[spec.id] ?? {};
            return (
              <li key={spec.id} className={styles.deliverable}>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={progress.done === true}
                    aria-label={t.deliverableDone(spec.name)}
                    onChange={(e) => void patch(spec.id, { done: e.target.checked })}
                  />
                  <span className={styles.deliverableName}>
                    {spec.name}
                    {spec.spec && <span className={styles.stageMeta}>{spec.spec}</span>}
                  </span>
                </label>
                <CommitInput
                  label={`${t.url} (${spec.name})`}
                  hideLabel
                  placeholder={t.url}
                  type="url"
                  value={progress.url ?? ''}
                  validate={(v) => (isValidOptionalUrl(v) ? undefined : t.urlInvalid)}
                  onCommit={(url) => patch(spec.id, { url: url || null })}
                />
                {isHttpUrl(progress.url) && (
                  <ExternalLink href={progress.url} className={styles.assetLabel}>
                    {t.openUrl(spec.name)}
                  </ExternalLink>
                )}
                <CommitInput
                  label={`${t.noteLabel} (${spec.name})`}
                  hideLabel
                  placeholder={t.noteLabel}
                  value={progress.note ?? ''}
                  onCommit={(note) => patch(spec.id, { note: note || null })}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
