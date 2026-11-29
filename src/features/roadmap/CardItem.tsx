// One card on the board: done checkbox, title (without its milestone tag), move button, and under them a meta row
// with the milestone chip and the day the card is planned on (a link to the planner). The title keeps the full
// width; the meta row is left out when there is nothing to show.
import type { DragEvent } from 'react';
import { AlignLeft, ArrowLeftRight, Flag } from 'lucide-react';
import type { Milestone } from '../../data';
import { useMessages } from '../../i18n';
import { cx, IconButton } from '../../ui';
import type { DateKey } from '../planner/dates';
import type { CardSchedule } from '../planner/schedule';
import { detailsToText, type RoadmapCard } from './model';
import { roadmapMessages } from './messages';
import { PlannedChip } from './PlannedChip';
import styles from './Board.module.css';

interface CardItemProps {
  card: RoadmapCard;
  /** The title to show: `card.title` without its milestone tag. */
  title: string;
  /** The card's milestone, when it has one. */
  milestone?: Milestone;
  /** When the card is planned (open plan items), if it is. */
  schedule?: CardSchedule;
  today: DateKey;
  /** Position among all cards of the column (hidden ones included). */
  index: number;
  dragging: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onMove: () => void;
  onDragStart: (e: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}

export function CardItem(props: CardItemProps) {
  const { card, milestone, index, dragging, onToggle, onOpen, onMove, onDragStart, onDragEnd } = props;
  const t = useMessages(roadmapMessages);
  const title = props.title || t.untitled;
  const hasDetails = detailsToText(card.details).trim() !== '';
  return (
    <li
      className={cx(styles.card, card.done && styles.cardDone, dragging && styles.dragging)}
      data-card-index={index}
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <label className={styles.check}>
        <input type="checkbox" checked={card.done} onChange={onToggle} aria-label={t.markDone(title)} />
      </label>
      <button type="button" className={styles.cardTitle} onClick={onOpen} title={t.openCard(title)}>
        <span>{title}</span>
        {/* The milestone stays part of the button's name; the visible chip sits in the meta row below. */}
        {milestone && <span className="visually-hidden">{t.milestoneChip(milestone.name)}</span>}
        {hasDetails && (
          <span className={styles.detailsIcon} title={t.hasDetails}>
            <AlignLeft size={14} aria-hidden="true" />
            <span className="visually-hidden">{t.hasDetails}</span>
          </span>
        )}
      </button>
      <IconButton size="sm" label={t.moveCard(title)} icon={<ArrowLeftRight size={14} />} onClick={onMove} />
      {(milestone || props.schedule) && (
        <div className={styles.metaRow}>
          {milestone && (
            <span
              className={cx(styles.chip, milestone.released && styles.chipReleased)}
              title={t.milestoneChip(milestone.name)}
              aria-hidden="true"
            >
              <Flag size={12} aria-hidden="true" />
              <span className={styles.chipName}>{milestone.name}</span>
            </span>
          )}
          {props.schedule && <PlannedChip schedule={props.schedule} today={props.today} />}
        </div>
      )}
    </li>
  );
}
