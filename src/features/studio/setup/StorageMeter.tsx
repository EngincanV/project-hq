// How much of its budget the studio folder uses. Sizes are measured here only (reading every file once), when the
// page opens and on request, never on every storage change.
import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLang, useMessages } from '../../../i18n';
import { useStorage } from '../../../storage';
import { Button, cx } from '../../../ui';
import { calendarLocale } from '../../planner/useCalendar';
import { formatBytes, measureStudio } from '../budget';
import type { StudioUsage } from '../model';
import { setupMessages } from '../setupMessages';
import styles from './Setup.module.css';

export function StorageMeter({ slug }: { slug: string }) {
  const t = useMessages(setupMessages);
  const [lang] = useLang();
  const locale = calendarLocale(lang);
  const storage = useStorage();
  const [usage, setUsage] = useState<StudioUsage | null>(null);
  const [busy, setBusy] = useState(false);

  const measure = useCallback(async () => {
    setBusy(true);
    try {
      setUsage(await measureStudio(storage, slug, { fresh: true }));
    } finally {
      setBusy(false);
    }
  }, [storage, slug]);

  useEffect(() => {
    void measure();
  }, [measure]);

  const percent = usage ? Math.round(usage.ratio * 100) : 0;
  return (
    <section className={styles.card} aria-labelledby="setup-storage">
      <div className={styles.cardHead}>
        <h2 id="setup-storage" className={styles.cardTitle}>
          {t.storage}
        </h2>
        <Button size="sm" variant="ghost" icon={<RefreshCw size={14} />} loading={busy} onClick={() => void measure()}>
          {busy ? t.storageMeasuring : t.storageMeasure}
        </Button>
      </div>
      <p className={styles.muted}>{t.storageRule}</p>
      {usage && (
        <div className={cx(styles.meter, usage.level === 'warn' && styles.meterWarn, usage.level === 'over' && styles.meterOver)}>
          <div className={styles.meterText}>
            <span>{t.storageUsage(formatBytes(usage.bytes, locale), formatBytes(usage.budget, locale), percent)}</span>
            <span className={styles.muted}>{t.storageFiles(usage.files)}</span>
          </div>
          <div
            className={styles.meterBar}
            role="meter"
            aria-label={t.storageLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(percent, 100)}
            aria-valuetext={t.storageUsage(formatBytes(usage.bytes, locale), formatBytes(usage.budget, locale), percent)}
          >
            <div className={styles.meterFill} style={{ width: `${Math.min(percent, 100)}%` }} />
          </div>
          {usage.level === 'warn' && <p className={styles.meterNote}>{t.storageWarn}</p>}
          {usage.level === 'over' && <p className={styles.meterNote}>{t.storageOver}</p>}
        </div>
      )}
    </section>
  );
}
