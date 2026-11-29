// A milestone as a small inline chip (flag + name), e.g. next to a plan item or a backlog card. Screen readers
// hear "Milestone: v1.5"; the name truncates in narrow places, the full name is in the tooltip.
import { Flag } from 'lucide-react';
import type { Milestone } from '../../data';
import { useMessages } from '../../i18n';
import { cx } from '../../ui';
import { sharedMessages } from './messages';
import styles from './MilestoneChip.module.css';

export interface MilestoneChipProps {
  milestone: Milestone;
  className?: string;
}

export function MilestoneChip({ milestone, className }: MilestoneChipProps) {
  const t = useMessages(sharedMessages);
  return (
    <span className={cx(styles.chip, milestone.released && styles.released, className)} title={t.milestoneChip(milestone.name)}>
      <Flag size={11} aria-hidden="true" />
      <span className="visually-hidden">{t.milestone}:</span>{' '}
      <span className={styles.name}>{milestone.name}</span>
    </span>
  );
}
