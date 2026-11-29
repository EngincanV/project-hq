// Roadmap progress for a project card: the active milestone's cards when there is one, otherwise the whole roadmap.
import { projectPath, useProject, useTextFile, type Milestone } from '../../data';
import { useMessages } from '../../i18n';
import { cx } from '../../ui';
import { sharedMessages } from './messages';
import { activeMilestone, milestoneProgress } from './milestones';
import { countRoadmapTasks, progressPercent } from './roadmapProgress';
import styles from './RoadmapProgressBar.module.css';

export interface RoadmapProgressBarProps {
  slug: string;
  className?: string;
  /**
   * The project's milestones. When left out they are read from the project's project.json. Pass `[]` to always
   * show the roadmap-wide count.
   */
  milestones?: readonly Milestone[];
}

/** "v1.5: 5/8 done · 63%" (active milestone) or "Roadmap: 3/8 done" with a thin bar, read from roadmap.md. */
export function RoadmapProgressBar({ slug, className, milestones }: RoadmapProgressBarProps) {
  const t = useMessages(sharedMessages);
  const file = useTextFile(projectPath(slug, 'roadmap.md'));
  const loaded = useProject(milestones ? undefined : slug);
  if (file.loading || (!milestones && loaded.loading)) return null;

  const active = activeMilestone(milestones ?? loaded.project?.meta.milestones);
  const progress = active ? milestoneProgress(file.text, [active])[active.id] : countRoadmapTasks(file.text);
  if (progress.total === 0) {
    return <p className={cx(styles.label, className)}>{active ? t.milestoneNoCards(active.name) : t.roadmapEmpty}</p>;
  }
  const percent = progressPercent(progress);
  const label = active
    ? t.milestoneProgress(active.name, progress.done, progress.total, percent)
    : t.roadmapProgress(progress.done, progress.total);
  return (
    <div className={cx(styles.wrap, className)}>
      <span className={styles.label} title={label}>
        {label}
      </span>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className={styles.fill} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
