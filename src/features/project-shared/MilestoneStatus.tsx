// A milestone's state in one short line: released (with date), overdue, due date or "no due date".
import { CalendarDays, CircleAlert, CircleCheck } from 'lucide-react';
import type { Milestone } from '../../data';
import { useLang, useMessages } from '../../i18n';
import { cx } from '../../ui';
import { sharedMessages } from './messages';
import { formatDay, isOverdue, todayDate } from './milestones';
import styles from './MilestoneStatus.module.css';

export interface MilestoneStatusProps {
  milestone: Milestone;
  /** `YYYY-MM-DD`; defaults to the local date. */
  today?: string;
  className?: string;
}

export function MilestoneStatus({ milestone, today = todayDate(), className }: MilestoneStatusProps) {
  const t = useMessages(sharedMessages);
  const [lang] = useLang();
  if (milestone.released) {
    return (
      <span className={cx(styles.status, styles.released, className)}>
        <CircleCheck size={14} aria-hidden="true" />
        {t.milestoneReleased(formatDay(milestone.released, lang))}
      </span>
    );
  }
  if (!milestone.due) return <span className={cx(styles.status, className)}>{t.milestoneNoDue}</span>;
  const overdue = isOverdue(milestone, today);
  const date = formatDay(milestone.due, lang);
  return (
    <span className={cx(styles.status, overdue && styles.overdue, className)}>
      {overdue ? <CircleAlert size={14} aria-hidden="true" /> : <CalendarDays size={14} aria-hidden="true" />}
      {overdue ? t.milestoneOverdue(date) : t.milestoneDue(date)}
    </span>
  );
}
