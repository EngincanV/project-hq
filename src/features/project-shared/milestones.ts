// Milestones (versions) of a project: pure helpers, no React.
//
// A roadmap card belongs to a milestone through a trailing `@<id>` tag on its first line
// (`- [ ] Daily challenge mode @v1.5`). Only the id of a milestone the project defines counts as a tag; any
// other `@word` stays part of the title, like the planner's `#project-slug`. Progress is counted with a light
// line scanner (as in roadmapProgress.ts), so the dashboard does not depend on the roadmap feature.
import type { Milestone } from '../../data';
import { roadmapTaskLines, type RoadmapProgress } from './roadmapProgress';

const TRAILING_TAG = /(?:^|[ \t]+)@([a-z0-9][a-z0-9._-]*)$/;

/** The ids of `milestones`, for splitTag / joinTag. */
export function milestoneIds(milestones: readonly Milestone[] | undefined): ReadonlySet<string> {
  return new Set((milestones ?? []).map((m) => m.id));
}

/**
 * Splits `Daily challenge @v1.5` into the title without the tag and the milestone id. Only a known id counts;
 * otherwise the whole text is the title and `milestone` is null.
 */
export function splitMilestone(text: string, ids: ReadonlySet<string>): { title: string; milestone: string | null } {
  const m = TRAILING_TAG.exec(text);
  if (m && ids.has(m[1])) return { title: text.slice(0, m.index).trim(), milestone: m[1] };
  return { title: text, milestone: null };
}

/** The card text for a title and milestone: `title @id`, just `@id`, or the plain title. */
export function joinMilestone(title: string, milestone: string | null): string {
  const clean = title.trim();
  return milestone ? `${clean} @${milestone}`.trim() : clean;
}

/** Card title without its milestone tag (other `@words` stay). */
export function stripMilestone(text: string, ids: ReadonlySet<string>): string {
  return splitMilestone(text, ids).title;
}

/**
 * A new milestone id from its name: lower-case, accents dropped, dots kept, anything else becomes `-`.
 * Unique among `existing` (`-2`, `-3`… appended). "v1.5" → `v1.5`, "Public beta" → `public-beta`.
 */
export function milestoneIdFromName(name: string, existing: Iterable<string>): string {
  const base =
    name
      .replace(/ı/g, 'i')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^[^a-z0-9]+/, '')
      .replace(/[-._]+$/, '') || 'milestone';
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** `{ done, total }` per milestone id (every milestone present, 0/0 when it has no cards). */
export type MilestoneProgress = Record<string, RoadmapProgress>;

/** Counts cards (`{ title, done }`, title with its tag) per milestone. */
export function countByMilestone(
  cards: Iterable<{ title: string; done: boolean }>,
  milestones: readonly Milestone[],
): MilestoneProgress {
  const ids = milestoneIds(milestones);
  const out: MilestoneProgress = {};
  for (const m of milestones) out[m.id] = { done: 0, total: 0 };
  for (const card of cards) {
    const { milestone } = splitMilestone(card.title, ids);
    if (!milestone) continue;
    out[milestone].total += 1;
    if (card.done) out[milestone].done += 1;
  }
  return out;
}

/**
 * Per-milestone progress straight from roadmap.md text: the same task lines countRoadmapTasks counts (under `## `
 * headings, fenced code ignored).
 */
export function milestoneProgress(markdown: string, milestones: readonly Milestone[]): MilestoneProgress {
  return countByMilestone(
    roadmapTaskLines(markdown).map(({ text, done }) => ({ title: text, done })),
    milestones,
  );
}

/**
 * The milestone being worked on: among those not released, the one with the earliest `due` (no due date sorts
 * last); ties keep list order. Null when every milestone is released (or there are none).
 */
export function activeMilestone(milestones: readonly Milestone[] | undefined): Milestone | null {
  let best: Milestone | null = null;
  for (const m of milestones ?? []) {
    if (m.released) continue;
    if (!best) best = m;
    else if (m.due && (!best.due || m.due < best.due)) best = m;
  }
  return best;
}

/** Today's local calendar date as `YYYY-MM-DD`. */
export function todayDate(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Open, with a due date before `today`. */
export function isOverdue(milestone: Milestone, today: string = todayDate()): boolean {
  return !milestone.released && !!milestone.due && milestone.due < today;
}

/** `2026-12-15` as a short localized date ("15 Dec 2026" / "15 Ara 2026"). Unparsable input is returned as is. */
export function formatDay(date: string, locale: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const value = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(value);
}
