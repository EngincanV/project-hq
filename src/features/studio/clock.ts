// The clock Studio passes to the shared model: the local calendar date (YYYY-MM-DD) and the ISO time, both from the
// same moment. The one place in src/features/studio that reads the current time.
import { todayKey } from '../planner/dates';

export interface StudioClock {
  /** ISO time. */
  now: string;
  /** Local date, YYYY-MM-DD. */
  today: string;
}

export function studioClock(at: Date = new Date()): StudioClock {
  return { now: at.toISOString(), today: todayKey(at) };
}

/** Local calendar date, YYYY-MM-DD. */
export function localToday(at: Date = new Date()): string {
  return todayKey(at);
}
