// One board column: header, its (visible) cards with drag and drop, and the quick-add input.
import { Fragment, type DragEvent } from 'react';
import type { Milestone } from '../../data';
import { splitMilestone } from '../project-shared/milestones';
import { useMessages } from '../../i18n';
import { cx } from '../../ui';
import type { DateKey } from '../planner/dates';
import type { CardSchedule } from '../planner/schedule';
import { CardItem } from './CardItem';
import { ColumnHeader } from './ColumnHeader';
import { columnCards, countCards, type RoadmapCard, type RoadmapColumn } from './model';
import { roadmapMessages } from './messages';
import { QuickInput } from './QuickInput';
import styles from './Board.module.css';

export interface DragInfo {
  cardId: string;
  columnId: string;
  index: number;
}

interface BoardColumnProps {
  column: RoadmapColumn;
  hideDone: boolean;
  /** The project's milestones by id. */
  milestones: ReadonlyMap<string, Milestone>;
  /** Only cards of this milestone are shown (and counted); null shows every card. */
  filter: string | null;
  /** When cards are planned, by title without the milestone tag. */
  schedules: ReadonlyMap<string, CardSchedule>;
  today: DateKey;
  isFirst: boolean;
  isLast: boolean;
  drag: DragInfo | null;
  /** Card index the drop indicator is shown before, when this column is the drop target. */
  dropIndex: number | null;
  onDragStart: (info: DragInfo) => void;
  onDragEnd: () => void;
  onDragOverIndex: (index: number | null) => void;
  onDrop: (index: number) => void;
  onAddCard: (title: string) => void;
  onToggle: (card: RoadmapCard) => void;
  onOpen: (card: RoadmapCard) => void;
  onMoveMenu: (card: RoadmapCard) => void;
  onRename: (title: string) => void;
  onMoveColumn: (delta: -1 | 1) => void;
  onDeleteColumn: () => void;
}

/** Card index a drop at `clientY` lands on: before the first visible card whose middle is below the pointer. */
function dropIndexAt(list: HTMLElement, clientY: number, total: number): number {
  const items = [...list.querySelectorAll<HTMLElement>('[data-card-index]')];
  for (const item of items) {
    const rect = item.getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) return Number(item.dataset.cardIndex);
  }
  const last = items[items.length - 1];
  return last ? Number(last.dataset.cardIndex) + 1 : total;
}

export function BoardColumn(props: BoardColumnProps) {
  const { column, hideDone, milestones, filter, drag, dropIndex } = props;
  const t = useMessages(roadmapMessages);
  const ids = new Set(milestones.keys());
  const cards = columnCards(column).map((card, index) => ({ card, index, ...splitMilestone(card.title, ids) }));
  const inFilter = cards.filter((c) => filter === null || c.milestone === filter);
  const { done, total } = countCards(inFilter.map((c) => c.card));
  const visible = inFilter.filter(({ card }) => !hideDone || !card.done);
  const name = column.title || t.untitled;
  const indicatorAtEnd = dropIndex !== null && !visible.some(({ index }) => index === dropIndex);

  const onDragOver = (e: DragEvent<HTMLElement>) => {
    if (!drag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    props.onDragOverIndex(dropIndexAt(e.currentTarget, e.clientY, cards.length));
  };

  const onDragLeave = (e: DragEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) props.onDragOverIndex(null);
  };

  const onDrop = (e: DragEvent<HTMLElement>) => {
    if (!drag) return;
    e.preventDefault();
    props.onDrop(dropIndexAt(e.currentTarget, e.clientY, cards.length));
  };

  const indicator = <li className={styles.dropIndicator} aria-hidden="true" />;

  return (
    <section className={styles.column} aria-label={name}>
      <ColumnHeader
        column={column}
        done={done}
        total={total}
        isFirst={props.isFirst}
        isLast={props.isLast}
        onRename={props.onRename}
        onMove={props.onMoveColumn}
        onDelete={props.onDeleteColumn}
      />
      <ul
        className={cx(styles.cards, dropIndex !== null && styles.dropTarget)}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {visible.map(({ card, index, title, milestone }) => (
          <Fragment key={card.id}>
            {dropIndex === index && indicator}
            <CardItem
              card={card}
              title={title}
              milestone={milestone ? milestones.get(milestone) : undefined}
              schedule={props.schedules.get(title.trim())}
              today={props.today}
              index={index}
              dragging={drag?.cardId === card.id}
              onToggle={() => props.onToggle(card)}
              onOpen={() => props.onOpen(card)}
              onMove={() => props.onMoveMenu(card)}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', title);
                props.onDragStart({ cardId: card.id, columnId: column.id, index });
              }}
              onDragEnd={props.onDragEnd}
            />
          </Fragment>
        ))}
        {indicatorAtEnd && indicator}
      </ul>
      <QuickInput
        label={t.quickAdd(name)}
        placeholder={t.quickAddPlaceholder}
        onSubmit={props.onAddCard}
      />
    </section>
  );
}
