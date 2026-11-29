// When a card is planned: a small calendar chip linking to that day in the planner. "Today", "Tomorrow" or a
// short date, "+N" for more planned days, and an overdue look when every open plan item is on an earlier day.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { useLang, useMessages } from '../../i18n';
import { cx } from '../../ui';
import { addDays, dateForFormat, type DateKey } from '../planner/dates';
import type { CardSchedule } from '../planner/schedule';
import { calendarLocale } from '../planner/useCalendar';
import { roadmapMessages } from './messages';
import styles from './Board.module.css';

interface PlannedChipProps {
  schedule: CardSchedule;
  today: DateKey;
}

export function PlannedChip({ schedule, today }: PlannedChipProps) {
  const t = useMessages(roadmapMessages);
  const [lang] = useLang();
  const format = useMemo(() => new Intl.DateTimeFormat(calendarLocale(lang), { day: 'numeric', month: 'short' }), [lang]);
  const { date, more, overdue } = schedule;
  const day =
    date === today ? t.plannedToday : date === addDays(today, 1) ? t.plannedTomorrow : format.format(dateForFormat(date));
  const label = t.plannedLabel(day, more, overdue);
  return (
    <Link
      to={`/plan/${date}`}
      className={cx(styles.planChip, overdue && styles.planChipOverdue, date === today && styles.planChipToday)}
      aria-label={label}
      title={label}
      draggable={false}
    >
      <CalendarDays size={12} aria-hidden="true" />
      <span>{day}</span>
      {more > 0 && <span className={styles.planChipMore}>+{more}</span>}
    </Link>
  );
}
