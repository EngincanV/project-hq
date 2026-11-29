// "Existing tasks" offered while typing a plan item: the open roadmap cards of the backlog. Pure, no React.
import type { Milestone } from '../../data';
import { findMilestone, plannedKey, type BacklogProject } from './useBacklog';

/** What the task pickers suggest from. */
export interface TaskSource {
  backlog: readonly BacklogProject[];
  /** `plannedKey`s of open plan items in the loaded months (as in the backlog panel). */
  planned: ReadonlySet<string>;
}

export interface TaskOption {
  /** Unique among the options. */
  id: string;
  project: string;
  /** Project emoji and name; the option's group when every project is offered. */
  projectName: string;
  title: string;
  milestone?: Milestone;
  /** Already planned in the loaded months. */
  planned: boolean;
}

/** Project emoji + name in one string. */
export function projectDisplayName(project: BacklogProject['project']): string {
  return `${project.meta.emoji ? `${project.meta.emoji} ` : ''}${project.meta.name}`;
}

/**
 * The open cards to offer: those of `project` when one is chosen, otherwise every backlog project's (in backlog
 * order, so they come out grouped by project).
 */
export function taskOptions(source: TaskSource, project: string | null): TaskOption[] {
  const entries = project ? source.backlog.filter((b) => b.project.slug === project) : source.backlog;
  return entries.flatMap((entry) =>
    entry.cards.map((card, i) => ({
      id: `${entry.project.slug}/${i}`,
      project: entry.project.slug,
      projectName: projectDisplayName(entry.project),
      title: card.title,
      milestone: findMilestone(entry.project, card.milestone),
      planned: source.planned.has(plannedKey(entry.project.slug, card.title)),
    })),
  );
}
