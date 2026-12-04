// "Set up Studio": what Studio is, the starter kits as selectable cards (loaded on demand, see kit.ts), and a button
// that writes the chosen kit into projects/<slug>/studio/ (files that already exist are never overwritten).
import { useEffect, useState } from 'react';
import { Clapperboard } from 'lucide-react';
import { useLang, useMessages } from '../../i18n';
import { useStorage } from '../../storage';
import { Button, cx, Spinner, useToast } from '../../ui';
import { errorText } from './errors';
import { installKit, listStarterKits } from './kit';
import { studioMessages } from './messages';
import type { StarterKitInfo } from './model';
import styles from './Studio.module.css';

export function StudioFirstRun({ slug }: { slug: string }) {
  const t = useMessages(studioMessages);
  const [lang] = useLang();
  const storage = useStorage();
  const toast = useToast();
  const [kits, setKits] = useState<StarterKitInfo[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [choice, setKit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kit = choice ?? kits?.[0]?.id ?? 'blank';

  useEffect(() => {
    let current = true;
    listStarterKits(lang).then(
      (list) => current && setKits(list),
      (err: unknown) => current && setLoadError(errorText(err)),
    );
    return () => {
      current = false;
    };
  }, [lang]);

  const setUp = async () => {
    setBusy(true);
    try {
      const result = await installKit(storage, slug, kit, lang);
      toast.show(t.setupDone(result.written.length, result.skipped.length), 'success');
    } catch (err) {
      toast.show(t.setupFailed(errorText(err)), 'error');
      setBusy(false);
    }
    // On success this view unmounts as soon as studio.json is read back.
  };

  return (
    <section className={styles.firstRun} aria-labelledby="studio-setup-title">
      <div className={styles.firstRunIntro}>
        <span className={styles.firstRunIcon} aria-hidden="true">
          <Clapperboard size={28} />
        </span>
        <h2 id="studio-setup-title" className={styles.firstRunTitle}>
          {t.setupTitle}
        </h2>
        {t.setupText.map((p) => (
          <p key={p} className={styles.firstRunText}>
            {p}
          </p>
        ))}
      </div>
      {loadError && <p role="alert">{t.setupFailed(loadError)}</p>}
      {!kits && !loadError && <Spinner />}
      <fieldset className={styles.kits} hidden={!kits}>
        <legend className={styles.kitsLegend}>{t.kitsLabel}</legend>
        {(kits ?? []).map((k) => (
          <label key={k.id} className={cx(styles.kit, kit === k.id && styles.kitSelected)}>
            <input type="radio" name="studio-kit" value={k.id} checked={kit === k.id} onChange={() => setKit(k.id)} />
            <span className={styles.kitText}>
              <span className={styles.kitName}>{k.name}</span>
              <span className={styles.kitDescription}>{k.description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div>
        <Button variant="primary" loading={busy} disabled={!kits} onClick={() => void setUp()}>
          {t.setupButton}
        </Button>
      </div>
    </section>
  );
}
