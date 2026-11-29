// When the roadmap cards of a project are planned. Pure, no React.
//
// A plan item stands for a roadmap card when it has the card's project and the card's title (without the
// `@milestone` tag); see `plannedKey`. Only open plan items count: a task can span several days, and ticking a
// plan item never ticks the card (nor the other way round).
import type { DateKey } from './dates';
import type { PlanItem } from './model';

export interface CardSchedule {
  /** The nearest day from today on with an open plan item; the latest earlier one when there is none. */
  date: DateKey;
  /** How many other days have open plan items for the card. */
  more: number;
  /** Every open plan item is before today. */
  overdue: boolean;
}

/** Card title (trimmed, without its milestone tag) → when it is planned, for the open plan items of `project`. */
export function cardSchedules(items: readonly PlanItem[], project: string, today: DateKey): Map<string, CardSchedule> {
  const days = new Map<string, Set<DateKey>>();
  for (const item of items) {
    const title = item.title.trim();
    if (item.done || item.project !== project || !title) continue;
    const set = days.get(title) ?? new Set<DateKey>();
    set.add(item.date);
    days.set(title, set);
  }
  const out = new Map<string, CardSchedule>();
  for (const [title, set] of days) {
    const sorted = [...set].sort();
    const upcoming = sorted.find((d) => d >= today);
    out.set(title, {
      date: upcoming ?? sorted[sorted.length - 1],
      more: sorted.length - 1,
      overdue: upcoming === undefined,
    });
  }
  return out;
}
