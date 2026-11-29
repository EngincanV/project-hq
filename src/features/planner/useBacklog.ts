// The backlog: every non-archived project with the cards of its roadmap.md (open ones to plan, done ones only to
// look up the milestone of a plan item that names them).
//
// A plan item is linked to a roadmap card purely by the same project and the same title (the card's title without
// its `@milestone` tag); there are no ids. `plannedKey` is that link.
import { useMemo } from 'react';
import { projectPath, useStorageQuery, type Milestone, type Project } from '../../data';
import { milestoneIds, splitMilestone } from '../project-shared/milestones';
import { columnCards, parseRoadmap } from '../roadmap/model';

export interface BacklogCard {
  /** Card title without its `@milestone` tag. */
  title: string;
  /** Milestone id from the tag, or null. */
  milestone: string | null;
}

export interface BacklogProject {
  project: Project;
  /** The open roadmap cards, in board order. */
  cards: BacklogCard[];
  /** The done roadmap cards, in board order. */
  doneCards: BacklogCard[];
}

/** Every card of a roadmap.md text with its state. A trailing tag of one of `milestones` (ids) is split off the title. */
export function roadmapCards(markdown: string, milestones: ReadonlySet<string> = new Set()): (BacklogCard & { done: boolean })[] {
  return parseRoadmap(markdown)
    .columns.flatMap(columnCards)
    .map((card) => ({ ...splitMilestone(card.title, milestones), done: card.done }))
    .filter((card) => card.title !== '');
}

/** The open cards of a roadmap.md text (see `roadmapCards`). */
export function openCards(markdown: string, milestones: ReadonlySet<string> = new Set()): BacklogCard[] {
  return roadmapCards(markdown, milestones)
    .filter((card) => !card.done)
    .map(({ title, milestone }) => ({ title, milestone }));
}

/**
 * The backlog of `projects` (archived ones left out), or only of the slugs in `only` when given (an empty set reads
 * nothing). The query holds just the raw roadmap texts; cards and milestones are derived from the current `projects`,
 * so a changed `project.json` (new, renamed or deleted milestone) shows at once even though the texts are unchanged.
 */
export function useBacklog(projects: readonly Project[], only?: ReadonlySet<string>) {
  const active = projects.filter((p) => p.meta.status !== 'archived' && (!only || only.has(p.slug)));
  const slugs = active.map((p) => p.slug);
  const key = slugs.join(',');
  const query = useStorageQuery(`planner-backlog:${key}`, async (storage) => {
    const texts = await Promise.all(slugs.map((slug) => storage.readText(projectPath(slug, 'roadmap.md'))));
    return new Map(slugs.map((slug, i) => [slug, texts[i] ?? '']));
  });
  const texts = query.data;
  const backlog = useMemo(
    () =>
      texts
        ? active.filter((p) => texts.has(p.slug)).map((project): BacklogProject => {
            const all = roadmapCards(texts.get(project.slug) ?? '', milestoneIds(project.meta.milestones));
            const strip = ({ title, milestone }: BacklogCard): BacklogCard => ({ title, milestone });
            return { project, cards: all.filter((c) => !c.done).map(strip), doneCards: all.filter((c) => c.done).map(strip) };
          })
        : [],
    // `active` is rebuilt every render; it only matters when the projects (or the slugs asked for) change.
    [texts, projects, key], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return { backlog, loading: query.loading };
}

/** Key for "is this card already planned" / "which card is this plan item": same project and title. */
export function plannedKey(project: string | null, title: string): string {
  return `${project ?? ''}\n${title.trim()}`;
}

/** A milestone of `project` by id. */
export function findMilestone(project: Project, id: string | null): Milestone | undefined {
  return id ? project.meta.milestones?.find((m) => m.id === id) : undefined;
}

/**
 * The milestone of the roadmap card each plan item stands for, by `plannedKey` (open cards first, then done ones;
 * the first card with a title wins). Cards without a milestone are left out.
 */
export function cardMilestones(backlog: readonly BacklogProject[]): ReadonlyMap<string, Milestone> {
  const out = new Map<string, Milestone>();
  // An earlier card without a milestone claims its title too, so a later duplicate does not decide.
  const seen = new Set<string>();
  for (const { project, cards, doneCards } of backlog) {
    for (const card of [...cards, ...doneCards]) {
      const key = plannedKey(project.slug, card.title);
      if (seen.has(key)) continue;
      seen.add(key);
      const milestone = findMilestone(project, card.milestone);
      if (milestone) out.set(key, milestone);
    }
  }
  return out;
}
