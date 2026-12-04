// The production's activity log, newest first, with a field to add a note (logged as the user).
import { useState, type FormEvent } from 'react';
import { useLang, useMessages } from '../../../i18n';
import { Badge, Button, Input } from '../../../ui';
import { calendarLocale } from '../../planner/useCalendar';
import { addLog, type Production } from '../model';
import { productionMessages } from '../productionMessages';
import type { ProductionOp } from '../useProduction';
import styles from './Production.module.css';

interface ActivityLogProps {
  production: Production;
  apply: (op: ProductionOp) => Promise<boolean>;
}

export function ActivityLog({ production, apply }: ActivityLogProps) {
  const t = useMessages(productionMessages);
  const [lang] = useLang();
  const [text, setText] = useState('');
  const entries = [...(production.log ?? [])].reverse();
  const format = new Intl.DateTimeFormat(calendarLocale(lang), { dateStyle: 'medium', timeStyle: 'short' });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const ok = await apply((p, ctx) => addLog(p, { by: ctx.by, text, now: ctx.now, today: ctx.today }));
    if (ok) setText('');
  };

  const when = (iso: string) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? iso : format.format(date);
  };

  return (
    <section className={styles.sidePanel} aria-labelledby="production-activity">
      <h3 id="production-activity" className={styles.panelTitle}>
        {t.activity}
      </h3>
      <form className={styles.logForm} onSubmit={submit} noValidate>
        <Input
          label={t.addNoteLabel}
          hideLabel
          value={text}
          placeholder={t.addNotePlaceholder}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" size="sm" variant="secondary" disabled={!text.trim()}>
          {t.addNote}
        </Button>
      </form>
      {entries.length === 0 ? (
        <p className={styles.muted}>{t.noActivity}</p>
      ) : (
        <ol className={styles.log} aria-label={t.activity}>
          {entries.map((entry, i) => (
            <li key={`${entry.at}-${i}`} className={styles.logEntry}>
              <div className={styles.logMeta}>
                <Badge tone={entry.by === 'agent' ? 'accent' : 'neutral'}>{entry.by === 'agent' ? t.byAgent : t.byUser}</Badge>
                <time dateTime={entry.at}>{when(entry.at)}</time>
              </div>
              <p className={styles.logText}>{entry.text}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
