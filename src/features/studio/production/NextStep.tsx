// "Next step": what should happen now, worded from the shared `nextAction`, with the one action that does it.
// When an earlier gated stage blocks the pipeline it says which one is waiting for approval.
import { ArrowRight } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Button } from '../../../ui';
import { advance, nextAction, setStageState, type Production, type StudioFormat, type StudioStage } from '../model';
import { productionMessages } from '../productionMessages';
import type { ProductionOp } from '../useProduction';
import styles from './Production.module.css';

interface NextStepProps {
  production: Production;
  format: StudioFormat | undefined;
  apply: (op: ProductionOp) => Promise<boolean>;
  onApprove: (stage: StudioStage) => void;
}

export function NextStep({ production, format, apply, onApprove }: NextStepProps) {
  const t = useMessages(productionMessages);
  const next = nextAction(production, format);
  const stage = next.stage ? format?.stages.find((st) => st.id === next.stage?.id) : undefined;
  const name = next.stage?.name ?? '';

  const setState = (stageId: string, state: 'doing' | 'review' | 'done') =>
    void apply((p, ctx) => setStageState(p, ctx.format, stageId, state, ctx));

  let text: string;
  let action: { label: string; run: () => void } | null = null;
  switch (next.kind) {
    case 'start':
      text = next.blockedByGate ? t.next.blocked(name) : t.next.start(name);
      if (stage) action = { label: t.startNext(name), run: () => setState(stage.id, 'doing') };
      break;
    case 'continue':
      text = next.blockedByGate ? t.next.blocked(name) : t.next.continue(name);
      // When blocked, `stage` is the gate itself: finishing its work (request approval) is the way forward.
      if (stage) {
        action = stage.gate
          ? { label: t.actions.requestApproval, run: () => setState(stage.id, 'review') }
          : { label: t.actions.finish, run: () => setState(stage.id, 'done') };
      }
      break;
    case 'await_approval':
      text = next.blockedByGate ? t.next.blocked(name) : t.next.awaitApproval(name);
      if (stage) action = { label: t.approveConfirm(name), run: () => onApprove(stage) };
      break;
    case 'advance':
      text = t.next.advance(name, next.next?.name ?? '');
      if (next.next) {
        const following = next.next;
        action = { label: t.startNext(following.name), run: () => setState(following.id, 'doing') };
      }
      break;
    case 'finish':
      text = t.next.finish(name);
      action = { label: t.markProductionDone, run: () => void apply((p, ctx) => advance(p, ctx.format, ctx)) };
      break;
    case 'done':
      text = t.next.done;
      break;
    case 'paused':
      text = t.next.paused;
      break;
    default:
      text = t.next.noStages;
  }
  const blocked = next.blockedByGate && next.kind !== 'await_approval';

  return (
    <section className={styles.nextStep} data-waiting={next.waitingForHuman || blocked || undefined} aria-labelledby="production-next">
      <div className={styles.nextText}>
        <h3 id="production-next" className={styles.nextLabel}>
          {t.nextLabel}
        </h3>
        <p>{text}</p>
        {next.uncheckedChecks.length > 0 && (
          <p className={styles.nextMeta}>{t.uncheckedCount(next.uncheckedChecks.length)}</p>
        )}
      </div>
      {action && (
        <Button variant="primary" icon={<ArrowRight size={16} />} onClick={action.run}>
          {action.label}
        </Button>
      )}
    </section>
  );
}
