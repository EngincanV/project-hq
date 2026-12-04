// One production on the board: title (a link to its page), summary, due date, stage progress and badges for
// "awaiting approval", a paused / done / archived status, or why it sits in "Other".
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Badge, cx } from '../../../ui';
import { useCalendar, useToday } from '../../planner/useCalendar';
import { formatDay } from '../../project-shared/milestones';
import type { BoardItem } from '../board';
import { studioMessages } from '../messages';
import { findFormat, isStudioName, nextAction, productionProgress, type StudioConfig } from '../model';
import { productionMessages } from '../productionMessages';
import { studioPath } from '../routes';
import styles from './Productions.module.css';

interface ProductionCardProps {
  slug: string;
  item: BoardItem;
  config: StudioConfig;
}

export function ProductionCard({ slug, item, config }: ProductionCardProps) {
  const t = useMessages(productionMessages);
  const s = useMessages(studioMessages);
  const { locale } = useCalendar();
  const today = useToday();
  const { production, entry, reason } = item;
  const title = production?.title || entry.id;
  const format = production ? findFormat(config, production.format) : undefined;
  const progress = production ? productionProgress(production, format) : null;
  const next = production ? nextAction(production, format) : null;
  const percent = progress && progress.total ? Math.round(progress.ratio * 100) : 0;
  const open = production && production.status !== 'done' && production.status !== 'archived';
  const overdue = !!production?.due && open && production.due < today;
  const invalidName = !isStudioName(entry.id);

  return (
    <li className={styles.card}>
      <Link to={studioPath(slug, 'productions', entry.id)} className={styles.cardTitle}>
        {title}
      </Link>
      {production?.summary && <p className={styles.cardSummary}>{production.summary}</p>}
      {(reason || invalidName || (production && production.status !== 'active') || next?.kind === 'await_approval') && (
        <div className={styles.badges}>
          {invalidName && (
            <Badge tone="warning" title={t.invalidNameHint(entry.id)}>
              {t.invalidName}
            </Badge>
          )}
          {reason && <Badge tone="danger">{t.otherReasons[reason]}</Badge>}
          {next?.kind === 'await_approval' && <Badge tone="warning">{t.awaitingApproval}</Badge>}
          {production && production.status !== 'active' && (
            <Badge tone={production.status === 'done' ? 'success' : 'neutral'}>{s.statuses[production.status]}</Badge>
          )}
        </div>
      )}
      {(production?.due || (progress && progress.total > 0)) && (
        <div className={styles.cardMeta}>
          {production?.due && (
            <span className={cx(styles.due, overdue && styles.overdue)}>
              <CalendarDays size={12} aria-hidden="true" />
              {overdue ? t.overdue(formatDay(production.due, locale)) : t.due(formatDay(production.due, locale))}
            </span>
          )}
          {progress && progress.total > 0 && (
            <span className={styles.progress}>
              <span
                className={styles.progressBar}
                role="progressbar"
                aria-label={t.progressLabel}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-valuetext={t.progress(progress.passed, progress.total)}
              >
                <span className={styles.progressFill} style={{ width: `${percent}%` }} />
              </span>
              <span>{t.progress(progress.passed, progress.total)}</span>
            </span>
          )}
        </div>
      )}
    </li>
  );
}
