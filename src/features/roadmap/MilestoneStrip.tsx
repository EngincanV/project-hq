// The milestone strip above the board: one tile per milestone (name, state, done/total, bar). A tile toggles
// the board filter; the end buttons clear the filter and open the manage dialog.
import { Settings2, X } from 'lucide-react';
import type { Milestone } from '../../data';
import { useMessages } from '../../i18n';
import { Button, cx } from '../../ui';
import { sharedMessages } from '../project-shared/messages';
import { MilestoneStatus } from '../project-shared/MilestoneStatus';
import type { MilestoneProgress } from '../project-shared/milestones';
import { progressPercent } from '../project-shared/roadmapProgress';
import { roadmapMessages } from './messages';
import styles from './Milestones.module.css';

interface MilestoneStripProps {
  milestones: readonly Milestone[];
  progress: MilestoneProgress;
  /** The active milestone (highlighted), if any. */
  activeId: string | null;
  filter: string | null;
  onFilter: (id: string | null) => void;
  onManage: () => void;
}

export function MilestoneStrip({ milestones, progress, activeId, filter, onFilter, onManage }: MilestoneStripProps) {
  const t = useMessages(roadmapMessages);
  const shared = useMessages(sharedMessages);
  const filtered = milestones.find((m) => m.id === filter);

  return (
    <section className={styles.strip} aria-label={t.milestones}>
      <ul className={styles.tiles}>
        {milestones.map((m) => {
          const counts = progress[m.id] ?? { done: 0, total: 0 };
          const percent = progressPercent(counts);
          const count = shared.milestoneCount(counts.done, counts.total, percent);
          const pressed = filter === m.id;
          return (
            <li
              key={m.id}
              className={cx(
                styles.tile,
                pressed && styles.tilePressed,
                m.released && styles.tileReleased,
                m.id === activeId && styles.tileActive,
              )}
            >
              <button
                type="button"
                className={styles.tileButton}
                aria-pressed={pressed}
                title={t.filterHint}
                onClick={() => onFilter(pressed ? null : m.id)}
              >
                <span className={styles.tileName}>{m.name}</span>
                <MilestoneStatus milestone={m} />
                <span className={styles.tileCount}>{count}</span>
              </button>
              <div
                className={styles.track}
                role="progressbar"
                aria-label={shared.milestoneProgressLabel(m.name)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-valuetext={count}
              >
                <div className={styles.fill} style={{ width: `${percent}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <div className={styles.stripActions}>
        {filtered && (
          <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={() => onFilter(null)}>
            {t.showAll}
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          icon={<Settings2 size={14} />}
          aria-label={t.manageMilestonesLabel}
          onClick={onManage}
        >
          {t.manageMilestones}
        </Button>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {filtered ? t.filtering(filtered.name) : ''}
      </p>
    </section>
  );
}
