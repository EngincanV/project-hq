// Roadmap tab: projects/<slug>/roadmap.md as a board (with the milestone strip and the days cards are planned
// on), or as the raw Markdown file.
import { useMemo, useState } from 'react';
import { Flag, Map as MapIcon } from 'lucide-react';
import { useCurrentProject } from '../../app/ProjectLayout';
import { MarkdownDoc } from '../../components/markdown/MarkdownDoc';
import { dataMessages, flushAll, projectPath } from '../../data';
import { useMessages } from '../../i18n';
import { Button, EmptyState, Spinner, Tabs, useToast } from '../../ui';
import { useCardSchedules } from '../planner/useCardSchedules';
import { useToday } from '../planner/useCalendar';
import { activeMilestone, countByMilestone } from '../project-shared/milestones';
import { Board } from './Board';
import { MilestonesDialog } from './MilestonesDialog';
import { MilestoneStrip } from './MilestoneStrip';
import { columnCards, countCards, starterRoadmap } from './model';
import { roadmapMessages } from './messages';
import { useMilestoneActions } from './useMilestoneActions';
import { useHideDone } from './useHideDone';
import { useRoadmap } from './useRoadmap';
import styles from './Board.module.css';

type View = 'board' | 'markdown';

const NO_MILESTONES: never[] = [];

export function RoadmapTab() {
  const { slug, meta } = useCurrentProject();
  const milestones = meta.milestones ?? NO_MILESTONES;
  const path = projectPath(slug, 'roadmap.md');
  const t = useMessages(roadmapMessages);
  const starter = useMessages(dataMessages).starter;
  const toast = useToast();
  const roadmap = useRoadmap(path);
  const [view, setView] = useState<View>('board');
  const [hideDone, setHideDone] = useHideDone(slug);
  const [filterId, setFilterId] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const milestoneActions = useMilestoneActions(slug, roadmap, milestones);
  const today = useToday();
  const schedules = useCardSchedules(slug, today);
  // A filter on a milestone that was deleted (here or in the file) falls back to "all cards".
  const filter = milestones.some((m) => m.id === filterId) ? filterId : null;

  const changeView = async (next: View) => {
    // Pending Markdown edits must reach storage first, so the board parses the latest text.
    if (next === 'board') await flushAll();
    setView(next);
  };

  const createStarter = () => {
    roadmap.write(starterRoadmap(starter)).catch(() => toast.show(t.saveError, 'error'));
  };

  const allCards = useMemo(() => roadmap.doc.columns.flatMap(columnCards), [roadmap.doc]);
  const { done, total } = countCards(allCards);
  const progress = useMemo(() => countByMilestone(allCards, milestones), [allCards, milestones]);
  const percent = total ? Math.round((done / total) * 100) : 0;
  const empty = roadmap.missing || roadmap.text.trim() === '';

  return (
    <div className={styles.tab}>
      <div className={styles.toolbar}>
        <Tabs<View>
          idPrefix="roadmap-view"
          label={t.views}
          value={view}
          onChange={(v) => void changeView(v)}
          items={[
            { id: 'board', label: t.board },
            { id: 'markdown', label: t.markdown },
          ]}
        />
        {view === 'board' && !empty && (
          <div className={styles.toolbarEnd}>
            <div className={styles.progress}>
              <span>{t.progress(done, total)}</span>
              <div
                className={styles.progressBar}
                role="progressbar"
                aria-label={t.progressLabel}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <div className={styles.progressFill} style={{ width: `${percent}%` }} />
              </div>
            </div>
            <label className={styles.toggle}>
              <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
              {t.hideDone}
            </label>
            {milestones.length === 0 && (
              <Button size="sm" variant="ghost" icon={<Flag size={14} />} onClick={() => setManaging(true)}>
                {t.addMilestone}
              </Button>
            )}
          </div>
        )}
      </div>

      {view === 'board' && !empty && !roadmap.loading && milestones.length > 0 && (
        <MilestoneStrip
          milestones={milestones}
          progress={progress}
          activeId={activeMilestone(milestones)?.id ?? null}
          filter={filter}
          onFilter={setFilterId}
          onManage={() => setManaging(true)}
        />
      )}

      <div role="tabpanel" id={`roadmap-view-panel-${view}`} aria-labelledby={`roadmap-view-tab-${view}`}>
        {view === 'markdown' ? (
          <MarkdownDoc path={path} />
        ) : roadmap.loading ? (
          <Spinner center />
        ) : roadmap.error ? (
          <EmptyState title={t.loadError} description={roadmap.error.message} />
        ) : empty ? (
          <EmptyState
            icon={<MapIcon size={32} />}
            title={t.emptyTitle}
            description={t.emptyText}
            action={
              <Button variant="primary" onClick={createStarter}>
                {t.createStarter}
              </Button>
            }
          />
        ) : (
          <Board
            roadmap={roadmap}
            hideDone={hideDone}
            milestones={milestones}
            filter={filter}
            schedules={schedules}
            today={today}
          />
        )}
      </div>

      {managing && (
        <MilestonesDialog
          milestones={milestones}
          progress={progress}
          actions={milestoneActions}
          onClose={() => setManaging(false)}
        />
      )}
    </div>
  );
}
