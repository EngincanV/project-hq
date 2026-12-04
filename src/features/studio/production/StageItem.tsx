// One stage of the pipeline: number, name, gate and state badges, the actions valid in its state, and (expanded)
// its description, playbook link, checklist and note. Start is held back while an earlier gate waits for approval.
import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronDown, ShieldCheck } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Badge, Button, cx, IconButton, type BadgeTone } from '../../../ui';
import { useCalendar } from '../../planner/useCalendar';
import { formatDay } from '../../project-shared/milestones';
import { CommitTextarea } from '../CommitTextarea';
import { studioMessages } from '../messages';
import {
  checkedIndexes,
  pendingGateBefore,
  setStageNote,
  setStageState,
  stageState,
  toggleCheck,
  type Production,
  type StageState,
  type StudioFormat,
  type StudioStage,
} from '../model';
import { productionMessages } from '../productionMessages';
import { studioPath } from '../routes';
import type { ProductionOp } from '../useProduction';
import { stageActions } from './stageActions';
import styles from './Production.module.css';

const STATE_TONE: Record<StageState, BadgeTone> = {
  todo: 'neutral',
  doing: 'accent',
  review: 'warning',
  approved: 'success',
  done: 'success',
  skipped: 'neutral',
};

interface StageItemProps {
  slug: string;
  production: Production;
  format: StudioFormat;
  stage: StudioStage;
  index: number;
  /** The stage the next step is about. */
  highlighted: boolean;
  /** production.stage points at it. */
  current: boolean;
  apply: (op: ProductionOp) => Promise<boolean>;
  onApprove: () => void;
}

/** Id of a stage's heading (it takes focus after a stage action or an approval). */
export function stageHeadingId(stageId: string): string {
  return `stage-title-${stageId}`;
}

export function StageItem({ slug, production, format, stage, index, highlighted, current, apply, onApprove }: StageItemProps) {
  const t = useMessages(productionMessages);
  const s = useMessages(studioMessages);
  const { locale } = useCalendar();
  const [open, setOpen] = useState(highlighted);
  const state = stageState(production, stage.id);
  const progress = production.stages?.[stage.id];
  const ticked = new Set(checkedIndexes(production, stage));
  const gate = pendingGateBefore(production, format, stage.id);
  const bodyId = `stage-body-${stage.id}`;
  const actions = stageActions(state, stage.gate === true);
  // Entering any state but todo (approving included) is refused while an earlier gate waits (the shared gate rule).
  const isBlocked = (target: StageState | null) => !!gate && target !== 'todo';
  const checklist = stage.checklist ?? [];

  const heading = useRef<HTMLHeadingElement>(null);
  const [announcement, setAnnouncement] = useState('');
  const waitingId = useId();

  // The clicked button usually disappears with the new state: focus goes to the stage's heading, and the new state
  // is announced (a polite live region), so keyboard and screen reader users keep their place.
  const setState = async (next: StageState) => {
    const ok = await apply((p, ctx) => setStageState(p, ctx.format, stage.id, next, ctx));
    if (!ok) return;
    setAnnouncement(t.stageNow(stage.name, s.stageStates[next]));
    heading.current?.focus();
  };

  return (
    <li className={cx(styles.stage, highlighted && styles.stageNext)} data-state={state}>
      <div className={styles.stageHead}>
        <span className={styles.stageIndex} aria-hidden="true">
          {index + 1}
        </span>
        <div className={styles.stageTitleBlock}>
          <h4 className={styles.stageName} id={stageHeadingId(stage.id)} ref={heading} tabIndex={-1}>
            <span className="visually-hidden">{t.stageNumber(index + 1, format.stages.length)}: </span>
            {stage.name}
          </h4>
          <div className={styles.stageBadges}>
            <Badge tone={STATE_TONE[state]}>{s.stageStates[state]}</Badge>
            {stage.gate && (
              <Badge tone="warning">
                <ShieldCheck size={12} aria-hidden="true" />
                {t.needsApproval}
              </Badge>
            )}
            {current && <span className={styles.currentMark}>{t.current}</span>}
            {state === 'approved' && progress?.approvedAt && (
              <span className={styles.stageMeta}>{t.approvedAt(formatDay(progress.approvedAt.slice(0, 10), locale))}</span>
            )}
            {checklist.length > 0 && (
              <span className={styles.stageMeta}>
                <span aria-hidden="true">
                  {ticked.size}/{checklist.length}
                </span>
                <span className="visually-hidden">{t.checksDone(ticked.size, checklist.length)}</span>
              </span>
            )}
          </div>
        </div>
        <IconButton
          label={open ? t.hideStage(stage.name) : t.showStage(stage.name)}
          icon={<ChevronDown size={18} className={cx(styles.chevron, open && styles.chevronOpen)} />}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((v) => !v)}
        />
      </div>

      {actions.some((a) => isBlocked(a.state)) && gate && (
        <p id={waitingId} className={styles.waiting}>
          {t.waitingFor(gate.name)}
        </p>
      )}

      <div className={styles.stageActions} role="group" aria-label={t.stageActions(stage.name)}>
        {actions.map((action) => {
          const blocked = isBlocked(action.state);
          return (
            <Button
              key={action.id}
              size="sm"
              variant={action.id === 'approve' || (highlighted && action.id !== 'skip' && action.id !== 'backToWork') ? 'primary' : 'secondary'}
              // aria-disabled keeps the button focusable, so its reason (the line above) can be heard
              aria-disabled={blocked || undefined}
              aria-describedby={blocked ? waitingId : undefined}
              aria-label={`${t.actions[action.id]} (${stage.name})`}
              onClick={() => {
                if (blocked) return;
                if (action.state) void setState(action.state);
                else onApprove();
              }}
            >
              {t.actions[action.id]}
            </Button>
          );
        })}
      </div>
      <span className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </span>

      {open && (
        <div id={bodyId} className={styles.stageBody}>
          {stage.description && <p className={styles.stageDescription}>{stage.description}</p>}
          {stage.playbook && (
            <Link to={studioPath(slug, 'playbooks', stage.playbook)} className={styles.playbookLink}>
              <BookOpen size={14} aria-hidden="true" />
              {t.playbook(stage.playbook)}
            </Link>
          )}
          {checklist.length > 0 && (
            <fieldset className={styles.checklist}>
              <legend className={styles.subTitle}>{t.checklist}</legend>
              {checklist.map((text, i) => (
                <label key={i} className={styles.check}>
                  <input
                    type="checkbox"
                    checked={ticked.has(i)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      void apply((p, ctx) => toggleCheck(p, ctx.format, stage.id, i, checked, ctx));
                    }}
                  />
                  <span>{t.checkLabel(text)}</span>
                </label>
              ))}
            </fieldset>
          )}
          <CommitTextarea
            label={t.note}
            rows={2}
            placeholder={t.notePlaceholder}
            value={progress?.note ?? ''}
            onCommit={(note) => apply((p, ctx) => setStageNote(p, ctx.format, stage.id, note, ctx))}
          />
        </div>
      )}
    </li>
  );
}
