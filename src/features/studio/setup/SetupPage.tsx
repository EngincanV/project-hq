// `/p/:slug/studio/setup`: the formats editor, the storage meter of the studio folder and the studio.json text
// editor. When studio.json cannot be parsed, only the text editor is shown, so the file can be fixed by hand.
import { useCurrentProject } from '../../../app/ProjectLayout';
import { useMessages } from '../../../i18n';
import { EmptyState, Spinner } from '../../../ui';
import { studioMessages } from '../messages';
import { setupMessages } from '../setupMessages';
import { useProductions } from '../useProductions';
import { useStudioConfig } from '../useStudioConfig';
import { FormatsEditor } from './FormatsEditor';
import { GuidanceCard } from './GuidanceCard';
import { RawConfigEditor } from './RawConfigEditor';
import { StorageMeter } from './StorageMeter';
import { useDocNames } from './useDocNames';
import styles from './Setup.module.css';

export function SetupPage() {
  const { slug } = useCurrentProject();
  const t = useMessages(setupMessages);
  const s = useMessages(studioMessages);
  const studio = useStudioConfig(slug);
  const { productions } = useProductions(slug);
  const docs = useDocNames(slug);

  if (studio.loading) return <Spinner center />;
  if (studio.error) return <EmptyState title={s.loadError} description={studio.error.message} />;

  if (studio.invalid || !studio.config) {
    return (
      <div className={styles.page}>
        <section className={styles.card} aria-labelledby="setup-invalid">
          <h2 id="setup-invalid" className={styles.cardTitle}>
            {t.invalidTitle}
          </h2>
          <p className={styles.muted}>{t.invalidText}</p>
          <RawConfigEditor slug={slug} text={studio.text} alwaysOpen />
        </section>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <FormatsEditor config={studio.config} update={studio.update} productions={productions} docs={docs} />
      <GuidanceCard config={studio.config} update={studio.update} />
      <StorageMeter slug={slug} />
      <section className={styles.card} aria-labelledby="setup-raw">
        <h2 id="setup-raw" className={styles.cardTitle}>
          {t.rawTitle}
        </h2>
        <RawConfigEditor slug={slug} text={studio.text} />
      </section>
    </div>
  );
}
