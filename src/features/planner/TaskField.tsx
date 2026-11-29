// The title field of a plan item with the open roadmap cards as suggestions (see tasks.ts): a project's cards
// when one is chosen, otherwise every active project's, grouped by project. Free text stays allowed.
import type { KeyboardEvent } from 'react';
import { useMessages } from '../../i18n';
import { Combobox, type ComboboxOption } from '../../ui';
import { MilestoneChip } from '../project-shared/MilestoneChip';
import { plannerMessages } from './messages';
import { taskOptions, type TaskOption, type TaskSource } from './tasks';
import styles from './Planner.module.css';

interface TaskFieldProps {
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  /** Project the suggestions come from; null = every active project. */
  project: string | null;
  /** Undefined = no suggestions (a plain text field). */
  tasks?: TaskSource;
  onPick: (task: { project: string; title: string }) => void;
  openOnFocus?: boolean;
  enterKeyHint?: 'enter' | 'done';
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
}

type Option = ComboboxOption & { task: TaskOption };

export function TaskField({ tasks, project, onPick, ...props }: TaskFieldProps) {
  const t = useMessages(plannerMessages);
  const options: Option[] = tasks
    ? taskOptions(tasks, project).map((task) => ({
        id: task.id,
        label: task.title,
        group: project ? undefined : task.projectName,
        task,
        content: (
          <>
            <span className={styles.taskTitle}>{task.title}</span>
            {task.milestone && (
              <>
                {' '}
                <MilestoneChip milestone={task.milestone} />
              </>
            )}
            {task.planned && (
              <>
                {' '}
                <span className={styles.taskPlanned}>· {t.planned}</span>
              </>
            )}
          </>
        ),
      }))
    : [];
  return (
    <Combobox
      {...props}
      options={options}
      onPick={({ task }) => onPick({ project: task.project, title: task.title })}
    />
  );
}
