// Read-only "Milestones" card of the overview: every milestone with its state and progress. Hidden when none.
import { Link } from 'react-router-dom';
import { projectPath, useTextFile, type Project } from '../../data';
import { useMessages } from '../../i18n';
import { sharedMessages } from '../project-shared/messages';
import { MilestoneStatus } from '../project-shared/MilestoneStatus';
import { milestoneProgress } from '../project-shared/milestones';
import { progressPercent } from '../project-shared/roadmapProgress';
import { overviewMessages } from './messages';
import styles from './OverviewTab.module.css';

export function OverviewMilestones({ project }: { project: Project }) {
  const { slug, meta } = project;
  const t = useMessages(overviewMessages);
  const shared = useMessages(sharedMessages);
  const file = useTextFile(projectPath(slug, 'roadmap.md'));
  const milestones = meta.milestones ?? [];
  if (milestones.length === 0 || file.loading) return null;
  const progress = milestoneProgress(file.text, milestones);

  return (
    <section className={styles.card} aria-labelledby="overview-milestones">
      <h2 id="overview-milestones" className={styles.sectionTitle}>
        {t.milestones}
      </h2>
      <ul className={styles.milestones}>
        {milestones.map((m) => {
          const { done, total } = progress[m.id];
          const percent = progressPercent({ done, total });
          return (
            <li key={m.id} className={styles.milestone}>
              <div className={styles.milestoneHead}>
                <span className={styles.milestoneName}>{m.name}</span>
                <MilestoneStatus milestone={m} />
              </div>
              <div className={styles.milestoneMeter}>
                <div
                  className={styles.milestoneTrack}
                  role="progressbar"
                  aria-label={shared.milestoneProgressLabel(m.name)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                  aria-valuetext={shared.milestoneCount(done, total, percent)}
                >
                  <div className={styles.milestoneFill} style={{ width: `${percent}%` }} />
                </div>
                <span className={styles.milestoneCount}>{shared.milestoneCount(done, total, percent)}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <Link to={`/p/${slug}/roadmap`} className={styles.moreLink}>
        {t.milestonesOnRoadmap}
      </Link>
    </section>
  );
}
