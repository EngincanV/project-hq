// The pipeline: every stage of the format in order, the one the next step is about highlighted.
import { useMessages } from '../../../i18n';
import { nextAction, type Production, type StudioFormat, type StudioStage } from '../model';
import { productionMessages } from '../productionMessages';
import type { ProductionOp } from '../useProduction';
import { StageItem } from './StageItem';
import styles from './Production.module.css';

interface StageListProps {
  slug: string;
  production: Production;
  format: StudioFormat | undefined;
  apply: (op: ProductionOp) => Promise<boolean>;
  onApprove: (stage: StudioStage) => void;
}

export function StageList({ slug, production, format, apply, onApprove }: StageListProps) {
  const t = useMessages(productionMessages);
  const stages = format?.stages ?? [];
  if (stages.length === 0) return null;
  const next = nextAction(production, format);
  const focusId = next.kind === 'done' ? undefined : next.stage?.id;
  return (
    <section className={styles.panel} aria-labelledby="production-pipeline">
      <h3 id="production-pipeline" className={styles.panelTitle}>
        {t.pipeline}
      </h3>
      <ol className={styles.stages}>
        {stages.map((stage, index) => (
          <StageItem
            key={stage.id}
            slug={slug}
            production={production}
            format={format!}
            stage={stage}
            index={index}
            highlighted={stage.id === focusId}
            current={stage.id === production.stage}
            apply={apply}
            onApprove={() => onApprove(stage)}
          />
        ))}
      </ol>
    </section>
  );
}
