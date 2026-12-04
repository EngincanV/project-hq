// One lesson: the rule, its date, area, source production and what it replaces, with the actions of its status.
import { Link } from 'react-router-dom';
import { Archive, Check, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import { useLang, useMessages } from '../../../i18n';
import { Badge, Button } from '../../../ui';
import { formatDay } from '../../project-shared/milestones';
import { lessonsMessages } from './lessonsMessages';
import { isStudioName, type Lesson } from '../model';
import styles from './Lessons.module.css';

export type LessonAction = 'accept' | 'reject' | 'edit' | 'retire' | 'reactivate' | 'delete';

interface LessonItemProps {
  lesson: Lesson;
  /** The lesson it supersedes, when that one exists. */
  replaces?: Lesson;
  slug: string;
  onAction: (action: LessonAction) => void;
}

export function LessonItem({ lesson, replaces, slug, onAction }: LessonItemProps) {
  const t = useMessages(lessonsMessages);
  const [lang] = useLang();
  const { status } = lesson;

  // The quoted rule ends the sentence, so its own final full stop is dropped ("...answers").
  const quoted = replaces?.text.replace(/[.!?]+$/, '') ?? '';
  let supersedes: string | null = null;
  if (lesson.supersedes) {
    if (!replaces) supersedes = t.supersedesMissing(lesson.supersedes);
    else if (status === 'proposed' && replaces.status === 'active') supersedes = t.supersedes(replaces.id, quoted);
    else supersedes = t.supersedesInactive(replaces.id, quoted);
  }

  const button = (action: LessonAction, label: string, Icon: typeof Check, variant: 'secondary' | 'ghost' | 'primary' = 'ghost') => (
    <Button size="sm" variant={variant} icon={<Icon size={14} />} onClick={() => onAction(action)}>
      {label}
    </Button>
  );

  return (
    <li className={styles.lesson}>
      <p className={styles.lessonText}>{lesson.text}</p>
      <div className={styles.meta}>
        <span className={styles.metaId}>{lesson.id}</span>
        {lesson.date && <time dateTime={lesson.date}>{formatDay(lesson.date, lang)}</time>}
        {lesson.area && <Badge>{lesson.area}</Badge>}
        {lesson.source && (
          <span>
            {t.from}{' '}
            {isStudioName(lesson.source) ? (
              <Link to={`/p/${slug}/studio/productions/${lesson.source}`} className={styles.source}>
                {lesson.source}
              </Link>
            ) : (
              <span className={styles.source}>{lesson.source}</span>
            )}
          </span>
        )}
      </div>
      {supersedes && <p className={styles.supersedes}>{supersedes}</p>}
      <div className={styles.actions} role="group" aria-label={t.actionsFor(lesson.text)}>
        {status === 'proposed' && (
          <>
            {button('accept', t.accept, Check, 'secondary')}
            {button('edit', t.edit, Pencil)}
            {button('reject', t.reject, X)}
          </>
        )}
        {status === 'active' && (
          <>
            {button('edit', t.edit, Pencil)}
            {button('retire', t.retire, Archive)}
          </>
        )}
        {status === 'retired' && (
          <>
            {button('reactivate', t.reactivate, RotateCcw)}
            {button('delete', t.delete, Trash2)}
          </>
        )}
      </div>
    </li>
  );
}
