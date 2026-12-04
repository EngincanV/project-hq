// `/p/:slug/studio/lessons`: proposed, active and retired lessons (lessons.json), filtered by area. A lesson the
// user adds is active at once; proposals (usually from the AI collaborator) wait for Accept or Reject.
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, GraduationCap, Plus } from 'lucide-react';
import { useCurrentProject } from '../../../app/ProjectLayout';
import { useLang, useMessages } from '../../../i18n';
import { Button, ConfirmDialog, EmptyState, Select, Spinner, useToast } from '../../../ui';
import { LessonDialog, type LessonValues } from './LessonDialog';
import { LessonItem, type LessonAction } from './LessonItem';
import { lessonsMessages } from './lessonsMessages';
import { localToday } from '../clock';
import { studioErrorText } from '../errors';
import { studioMessages } from '../messages';
import { UnreadableFileError } from '../queue';
import { acceptLesson, proposeLesson, removeLesson, retireLesson, updateLesson, type Lesson, type LessonStatus } from '../model';
import { LessonRefusedError, useLessons, type LessonOp } from './useLessons';
import styles from './Lessons.module.css';

const ALL = '';

export function LessonsSection() {
  const t = useMessages(lessonsMessages);
  const s = useMessages(studioMessages);
  const [lang] = useLang();
  const { slug } = useCurrentProject();
  const toast = useToast();
  const { file, unreadable, loading, error, apply } = useLessons(slug);
  const [areaChoice, setArea] = useState(ALL);
  const [showRetired, setShowRetired] = useState(false);
  const [editing, setEditing] = useState<{ lesson?: Lesson } | null>(null);
  const [deleting, setDeleting] = useState<Lesson | null>(null);

  const lessons = useMemo(() => file?.lessons ?? [], [file]);
  const areas = useMemo(() => {
    const collator = new Intl.Collator(lang, { sensitivity: 'base' });
    const seen = new Map<string, string>();
    for (const l of lessons) if (l.area) seen.set(l.area.toLocaleLowerCase(lang), seen.get(l.area.toLocaleLowerCase(lang)) ?? l.area);
    return [...seen.values()].sort(collator.compare);
  }, [lessons, lang]);

  // A chosen area that no lesson uses any more (edited or removed) falls back to all areas.
  const area = areas.includes(areaChoice) ? areaChoice : ALL;

  if (loading) return <Spinner center />;
  if (error) return <EmptyState title={t.failed(error.message)} />;
  if (unreadable) return <EmptyState title={t.unreadableTitle} description={t.unreadableText} />;

  /** Runs `op`; shows `done` on success and a translated message on failure. Resolves true on success. */
  const run = async (op: LessonOp, done: string) => {
    try {
      await apply(op);
      toast.show(done, 'success', 2000);
      return true;
    } catch (err) {
      const message =
        err instanceof LessonRefusedError
          ? (t.refusals[err.refusal.code] ?? err.message)
          : err instanceof UnreadableFileError
            ? t.unreadableTitle
            : studioErrorText(err, s);
      toast.show(message, 'error');
      return false;
    }
  };

  const onAction = (lesson: Lesson, action: LessonAction) => {
    switch (action) {
      case 'accept': {
        const old = lesson.supersedes ? lessons.find((l) => l.id === lesson.supersedes && l.status === 'active') : undefined;
        void run((f) => acceptLesson(f, lesson.id), old ? t.acceptedRetired(old.id) : t.accepted);
        break;
      }
      case 'reject':
        void run((f) => removeLesson(f, lesson.id), t.rejected);
        break;
      case 'retire':
        void run((f) => retireLesson(f, lesson.id), t.retiredDone);
        break;
      case 'reactivate':
        void run((f) => acceptLesson(f, lesson.id), t.reactivated);
        break;
      case 'edit':
        setEditing({ lesson });
        break;
      case 'delete':
        setDeleting(lesson);
        break;
    }
  };

  const save = (values: LessonValues) => {
    const lesson = editing?.lesson;
    if (lesson) {
      return run((f) => updateLesson(f, lesson.id, { text: values.text, area: values.area, source: values.source }), t.saved);
    }
    return run((f) => {
      const proposed = proposeLesson(f, { text: values.text, area: values.area, source: values.source, today: localToday() });
      return proposed.ok ? acceptLesson(proposed.file, proposed.lesson.id) : proposed;
    }, t.added);
  };

  const inArea = (l: Lesson) => !area || (l.area ?? '').toLocaleLowerCase(lang) === area.toLocaleLowerCase(lang);
  const byStatus = (status: LessonStatus) => lessons.filter((l) => l.status === status && inArea(l));
  const proposed = byStatus('proposed');
  const active = byStatus('active');
  const retired = byStatus('retired');

  const list = (items: Lesson[]) => (
    <ul className={styles.lessons}>
      {items.map((lesson) => (
        <LessonItem
          key={lesson.id}
          lesson={lesson}
          replaces={lesson.supersedes ? lessons.find((l) => l.id === lesson.supersedes) : undefined}
          slug={slug}
          onAction={(action) => onAction(lesson, action)}
        />
      ))}
    </ul>
  );

  const addButton = (label: string) => (
    <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing({})}>
      {label}
    </Button>
  );

  const dialogs = (
    <>
      <LessonDialog
        open={editing !== null}
        lesson={editing?.lesson}
        areas={areas}
        onClose={() => setEditing(null)}
        onSave={save}
      />
      <ConfirmDialog
        open={deleting !== null}
        danger
        title={t.deleteTitle}
        message={deleting ? t.deleteText(deleting.text) : ''}
        confirmLabel={t.delete}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const id = deleting?.id;
          setDeleting(null);
          if (id) void run((f) => removeLesson(f, id), t.deleted);
        }}
      />
    </>
  );

  if (lessons.length === 0) {
    return (
      <div className={styles.section}>
        <p className={styles.intro}>{t.intro}</p>
        <EmptyState icon={<GraduationCap size={32} />} title={t.emptyTitle} description={t.emptyText} action={addButton(t.firstLesson)} />
        {dialogs}
      </div>
    );
  }

  const filtered = !!area;
  return (
    <div className={styles.section}>
      <div className={styles.header}>
        <p className={styles.intro}>{t.intro}</p>
        <div className={styles.toolbar}>
          {areas.length > 0 && (
            <Select
              label={t.areaFilter}
              hideLabel
              value={area}
              onChange={setArea}
              options={[{ value: ALL, label: t.allAreas }, ...areas.map((a) => ({ value: a, label: a }))]}
              className={styles.areaSelect}
            />
          )}
          {addButton(t.addLesson)}
        </div>
      </div>

      {proposed.length > 0 && (
        <section className={styles.group} aria-labelledby="lessons-proposed">
          <div className={styles.groupHead}>
            <h2 id="lessons-proposed" className={styles.groupTitle}>
              {t.proposed} <span className={styles.count}>{proposed.length}</span>
            </h2>
            <p className={styles.groupHint}>{t.proposedHint}</p>
          </div>
          {list(proposed)}
        </section>
      )}

      <section className={styles.group} aria-labelledby="lessons-active">
        <div className={styles.groupHead}>
          <h2 id="lessons-active" className={styles.groupTitle}>
            {t.active} <span className={styles.count}>{active.length}</span>
          </h2>
        </div>
        {active.length > 0 ? list(active) : <p className={styles.none}>{filtered ? t.noneInArea : t.noneActive}</p>}
      </section>

      {retired.length > 0 && (
        <section className={styles.group} aria-label={t.retired}>
          <button
            type="button"
            className={styles.disclosure}
            aria-expanded={showRetired}
            onClick={() => setShowRetired((v) => !v)}
          >
            {showRetired ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
            {showRetired ? t.hideRetired : t.showRetired(retired.length)}
          </button>
          {showRetired && list(retired)}
        </section>
      )}
      {dialogs}
    </div>
  );
}
