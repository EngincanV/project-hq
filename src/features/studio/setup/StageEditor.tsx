// One stage in the formats editor: a summary row (name, approval, checks, order, remove) that expands to its
// fields. It opens by itself when one of its fields has a problem.
import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ShieldCheck, X } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Badge, cx, IconButton, Input, Select, Textarea } from '../../../ui';
import { CommitTextarea } from '../CommitTextarea';
import type { StudioFormat, StudioStage } from '../model';
import { Switch } from '../../project-shared/Switch';
import { setupMessages } from '../setupMessages';
import { linesToList } from './configEdit';
import { docOptions } from './FormatEditor';
import type { ProblemAt } from './FormatsEditor';
import styles from './Setup.module.css';

interface StageEditorProps {
  format: StudioFormat;
  stage: StudioStage;
  index: number;
  /** Problem path of the stage, e.g. "formats[0].stages[2]". */
  path: string;
  playbooks: readonly string[];
  problemAt: ProblemAt;
  /** undefined values clear a field. */
  onPatch: (fields: Partial<StudioStage>) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}

export function StageEditor({ format, stage, index, path, playbooks, problemAt, onPatch, onMove, onRemove }: StageEditorProps) {
  const t = useMessages(setupMessages);
  const [open, setOpen] = useState(false);
  const fieldProblems = [`${path}.name`, `${path}.playbook`, `${path}.id`].map(problemAt).filter(Boolean);
  const expanded = open || fieldProblems.length > 0;
  const name = stage.name || stage.id;
  const bodyId = `setup-stage-${format.id}-${stage.id}`;
  const checks = stage.checklist?.length ?? 0;

  return (
    <li className={styles.stage}>
      <div className={styles.stageHead}>
        <span className={styles.stageIndex} aria-hidden="true">
          {index + 1}
        </span>
        <div className={styles.stageSummary}>
          <span className={styles.stageName}>{name}</span>
          <code className={styles.id} title={t.idHint}>
            {t.idLabel(stage.id)}
          </code>
          {stage.gate && (
            <Badge tone="warning">
              <ShieldCheck size={12} aria-hidden="true" />
              {t.needsApproval}
            </Badge>
          )}
          {checks > 0 && <span className={styles.meta}>{t.checklistCount(checks)}</span>}
          {stage.playbook && <span className={styles.meta}>{stage.playbook}</span>}
        </div>
        <div className={styles.rowActions}>
          <IconButton size="sm" label={t.moveUp(name)} icon={<ArrowUp size={14} />} disabled={index === 0} onClick={() => onMove(-1)} />
          <IconButton
            size="sm"
            label={t.moveDown(name)}
            icon={<ArrowDown size={14} />}
            disabled={index === format.stages.length - 1}
            onClick={() => onMove(1)}
          />
          <IconButton size="sm" label={t.remove(name)} icon={<X size={14} />} onClick={onRemove} />
          <IconButton
            size="sm"
            label={expanded ? t.hideStage(name) : t.showStage(name)}
            icon={<ChevronDown size={16} className={cx(styles.chevron, expanded && styles.chevronOpen)} />}
            aria-expanded={expanded}
            aria-controls={bodyId}
            onClick={() => setOpen(!expanded)}
          />
        </div>
      </div>
      {problemAt(`${path}.id`) && <p className={styles.problem}>{problemAt(`${path}.id`)}</p>}
      {expanded && (
        <div id={bodyId} className={styles.stageBody}>
          <Input label={t.stageName} value={stage.name} error={problemAt(`${path}.name`)} onChange={(e) => onPatch({ name: e.target.value })} />
          <Textarea
            label={t.description}
            rows={2}
            value={stage.description ?? ''}
            onChange={(e) => onPatch({ description: e.target.value || undefined })}
          />
          <Switch
            label={t.needsApproval}
            description={t.needsApprovalHint}
            checked={stage.gate === true}
            onChange={(gate) => onPatch({ gate: gate || undefined })}
          />
          <Select
            label={t.playbook}
            value={stage.playbook ?? ''}
            error={problemAt(`${path}.playbook`)}
            options={docOptions(playbooks, stage.playbook, t.none, t.missingDoc)}
            onChange={(playbook) => onPatch({ playbook: playbook || undefined })}
          />
          <CommitTextarea
            label={t.checklist}
            hint={t.checklistHint}
            rows={Math.max(3, checks + 1)}
            value={(stage.checklist ?? []).join('\n')}
            onCommit={(text) => {
              const list = linesToList(text);
              onPatch({ checklist: list.length ? list : undefined });
            }}
          />
        </div>
      )}
    </li>
  );
}
