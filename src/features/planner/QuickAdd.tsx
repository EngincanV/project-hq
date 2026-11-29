// Quick add for one day: text (a trailing `#project-slug` works too) with the open roadmap cards as suggestions,
// and an optional project picker. Picking a suggestion adds that card's title and project right away; Enter
// without an active suggestion adds the typed text. Either way the field clears and keeps focus for the next
// entry. Esc closes the suggestions first, then clears.
import { useState, type FormEvent } from 'react';
import type { Project } from '../../data';
import { useMessages } from '../../i18n';
import { cx, Select } from '../../ui';
import { splitTag } from './model';
import { plannerMessages } from './messages';
import { TaskField } from './TaskField';
import type { TaskSource } from './tasks';
import styles from './Planner.module.css';

interface QuickAddProps {
  /** Day name for labels. */
  dayLabel: string;
  projects: readonly Project[];
  /** Suggestions (open roadmap cards); none when undefined. */
  tasks?: TaskSource;
  onAdd: (title: string, project: string | null) => void;
  /** Show the project picker all the time (otherwise only once something is typed). */
  showPicker?: boolean;
  className?: string;
}

export function QuickAdd({ dayLabel, projects, tasks, onAdd, showPicker = false, className }: QuickAddProps) {
  const t = useMessages(plannerMessages);
  const [value, setValue] = useState('');
  const [project, setProject] = useState('');
  const slugs = new Set(projects.map((p) => p.slug));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    const typed = splitTag(value.trim(), slugs);
    onAdd(typed.title, typed.project ?? (project || null));
    setValue('');
  };

  const options = [
    { value: '', label: t.noProject },
    ...projects.map((p) => ({ value: p.slug, label: `${p.meta.emoji ? `${p.meta.emoji} ` : ''}${p.meta.name}` })),
  ];

  return (
    <form className={cx(styles.quickAdd, className)} onSubmit={submit}>
      <TaskField
        label={t.quickAdd(dayLabel)}
        hideLabel
        placeholder={tasks ? t.quickAddPickPlaceholder : t.quickAddPlaceholder}
        value={value}
        enterKeyHint="enter"
        onChange={setValue}
        project={project || null}
        tasks={tasks}
        onPick={(task) => {
          onAdd(task.title, task.project);
          setValue('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.preventDefault();
            e.stopPropagation();
            setValue('');
          }
        }}
      />
      {(showPicker || value !== '') && projects.length > 0 && (
        <Select label={t.quickAddProject(dayLabel)} hideLabel value={project} options={options} onChange={setProject} />
      )}
    </form>
  );
}
