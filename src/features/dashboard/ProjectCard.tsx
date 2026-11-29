import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ProjectAvatar } from '../../app/ProjectAvatar';
import { STATUS_TONE } from '../../app/projectStatus';
import { dataMessages, type Project } from '../../data';
import { useMessages } from '../../i18n';
import { Badge } from '../../ui';
import { RoadmapProgressBar } from '../project-shared/RoadmapProgressBar';
import { StoreChips } from '../project-shared/StoreChips';
import { dashboardMessages } from './messages';
import styles from './ProjectCard.module.css';

interface ProjectCardProps {
  project: Project;
  /** Reorder grip shown at the card's top right (sortable cards only); it sits above the stretched link. */
  handle?: ReactNode;
}

/**
 * One dashboard card. The name is a link stretched over the card; shortcut links sit above it. With a
 * `handle` the card is sortable: its links are not natively draggable, so dragging moves the card instead.
 */
export function ProjectCard({ project, handle }: ProjectCardProps) {
  const { slug, meta } = project;
  const t = useMessages(dashboardMessages);
  const labels = useMessages(dataMessages);
  const base = `/p/${slug}`;
  const draggable = handle ? false : undefined;

  return (
    <article className={styles.card}>
      <div className={styles.header}>
        <ProjectAvatar meta={meta} size={36} />
        <h2 className={styles.name}>
          <Link to={base} className={styles.mainLink} draggable={draggable}>
            {meta.name}
          </Link>
        </h2>
        {handle && <div className={styles.handleSlot}>{handle}</div>}
      </div>
      {meta.tagline && <p className={styles.tagline}>{meta.tagline}</p>}
      <div className={styles.badges}>
        <Badge tone={STATUS_TONE[meta.status]}>{labels.projectStatus[meta.status]}</Badge>
        <Badge>{labels.projectType[meta.type]}</Badge>
      </div>
      <StoreChips meta={meta} />
      <div className={styles.bottom}>
        <RoadmapProgressBar slug={slug} milestones={meta.milestones ?? []} />
        <nav aria-label={`${t.shortcuts}: ${meta.name}`} className={styles.shortcuts}>
          <Link to={`${base}/notes`} draggable={draggable}>
            {t.notes}
          </Link>
          <Link to={`${base}/roadmap`} draggable={draggable}>
            {t.roadmap}
          </Link>
          <Link to={`${base}/links`} draggable={draggable}>
            {t.links}
          </Link>
        </nav>
      </div>
    </article>
  );
}
