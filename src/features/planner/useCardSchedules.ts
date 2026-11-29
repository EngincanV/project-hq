// When the roadmap cards of one project are planned (see schedule.ts), from the plan of the previous, the
// current and the next month (read with the planner's own loading code).
import { useMemo } from 'react';
import { addMonths, monthOf, type DateKey } from './dates';
import { cardSchedules, type CardSchedule } from './schedule';
import { usePlan } from './usePlan';

/** `today` is the local date (`useToday`), passed in so the caller shows the same day. */
export function useCardSchedules(slug: string, today: DateKey): ReadonlyMap<string, CardSchedule> {
  const month = monthOf(today);
  const months = useMemo(() => [addMonths(month, -1), month, addMonths(month, 1)], [month]);
  // Only this project's tag has to be recognised: items of other projects never match its cards.
  const slugs = useMemo(() => new Set([slug]), [slug]);
  const plan = usePlan(months, slugs);
  return useMemo(() => cardSchedules(plan.items, slug, today), [plan.items, slug, today]);
}
