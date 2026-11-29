import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, FolderPlus, Plus } from 'lucide-react';
import { useProjects } from '../../data';
import { useMessages } from '../../i18n';
import { TodayBlock } from '../planner/TodayBlock';
import { Button, cx, EmptyState, Spinner } from '../../ui';
import { dashboardMessages } from './messages';
import { NewProjectDialog } from './NewProjectDialog';
import { ProjectCard } from './ProjectCard';
import { ReorderHandle } from './ReorderHandle';
import { useCardDrag } from './useCardDrag';
import { useProjectOrder } from './useProjectOrder';
import styles from './DashboardPage.module.css';

/**
 * `/`: every project as a card (sorted by `order`, then name); archived ones behind a toggle. With two or
 * more active projects their cards can be reordered: drag and drop, or the grip handle (keys / move menu).
 */
export function DashboardPage() {
  const t = useMessages(dashboardMessages);
  const { projects, loading, error } = useProjects();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const navigate = useNavigate();

  const { ordered: active, move } = useProjectOrder(projects);
  const archived = projects.filter((p) => p.meta.status === 'archived');
  const openDialog = () => setDialogOpen(true);
  const sortable = active.length > 1;
  const [announcement, setAnnouncement] = useState('');

  const moveCard = (slug: string, to: number) => {
    const project = active.find((p) => p.slug === slug);
    if (project && move(slug, to)) setAnnouncement(t.moved(project.meta.name, to + 1, active.length));
  };
  const drag = useCardDrag(moveCard);

  const dropClass = (index: number) => {
    const { drop } = drag;
    if (!drop) return undefined;
    if (drop.index === index) return drop.axis === 'x' ? styles.dropBeforeX : styles.dropBeforeY;
    if (drop.index === active.length && index === active.length - 1) {
      return drop.axis === 'x' ? styles.dropAfterX : styles.dropAfterY;
    }
    return undefined;
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{t.title}</h1>
          {projects.length > 0 && <p className={styles.count}>{t.projectCount(projects.length)}</p>}
        </div>
        {projects.length > 0 && (
          <Button variant="primary" icon={<Plus size={16} />} onClick={openDialog}>
            {t.newProject}
          </Button>
        )}
      </div>

      {loading && <Spinner center />}
      {error && <EmptyState title={t.loadError} description={error.message} />}
      {!loading && !error && projects.length === 0 && <FirstRun onCreate={openDialog} />}

      {projects.length > 0 && (
        <div className={styles.body}>
          <div className={styles.todayColumn}>
            <TodayBlock projects={projects} />
          </div>

          <div className={styles.projectsColumn}>
            {active.length > 0 && (
              <ul className={styles.grid} {...(sortable ? drag.listProps : {})}>
                {active.map((project, index) => (
                  <li
                    key={project.slug}
                    className={cx(
                      sortable && styles.sortable,
                      drag.dragging === project.slug && styles.dragging,
                      dropClass(index),
                    )}
                    {...(sortable ? drag.itemProps(project.slug, index, project.meta.name) : {})}
                  >
                    <ProjectCard
                      project={project}
                      handle={
                        sortable ? (
                          <ReorderHandle
                            name={project.meta.name}
                            index={index}
                            count={active.length}
                            onMove={(to) => moveCard(project.slug, to)}
                          />
                        ) : undefined
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
            <p className="visually-hidden" aria-live="polite" aria-atomic="true">
              {announcement}
            </p>

            {archived.length > 0 && (
              <section className={styles.archived}>
                <Button
                  variant="ghost"
                  icon={showArchived ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  aria-expanded={showArchived}
                  aria-controls="dashboard-archived"
                  onClick={() => setShowArchived((v) => !v)}
                >
                  {showArchived ? t.hideArchived(archived.length) : t.showArchived(archived.length)}
                </Button>
                {showArchived && (
                  <ul id="dashboard-archived" className={styles.grid}>
                    {archived.map((project) => (
                      <li key={project.slug}>
                        <ProjectCard project={project} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        </div>
      )}

      <NewProjectDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={(slug) => {
          setDialogOpen(false);
          navigate(`/p/${slug}`);
        }}
      />
    </div>
  );
}

function FirstRun({ onCreate }: { onCreate: () => void }) {
  const t = useMessages(dashboardMessages);
  return (
    <section className={styles.firstRun} aria-labelledby="first-run-title">
      <span className={styles.firstRunIcon} aria-hidden="true">
        <FolderPlus size={32} />
      </span>
      <h2 id="first-run-title" className={styles.firstRunTitle}>
        {t.emptyTitle}
      </h2>
      <p className={styles.firstRunText}>{t.emptyText}</p>
      <ul className={styles.points}>
        {t.emptyPoints.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <Button variant="primary" icon={<Plus size={16} />} onClick={onCreate}>
        {t.createFirst}
      </Button>
    </section>
  );
}
