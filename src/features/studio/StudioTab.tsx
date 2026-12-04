// `/p/:slug/studio/*`: the Studio shell. Shows "Set up Studio" while studio.json is missing, an error state when it
// cannot be parsed (the Setup page still opens, to fix the file as text), otherwise the section navigation and the
// active section.
import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { FileWarning } from 'lucide-react';
import { useCurrentProject } from '../../app/ProjectLayout';
import { useMessages } from '../../i18n';
import { EmptyState, Spinner } from '../../ui';
import { studioMessages } from './messages';
import { studioPath, type StudioSection } from './routes';
import { StudioFirstRun } from './StudioFirstRun';
import { StudioNav } from './StudioNav';
import { useStudioConfig } from './useStudioConfig';
import styles from './Studio.module.css';

/** The section a path inside the Studio tab belongs to (`/p/x/studio/context/a` -> context). */
export function sectionOf(pathname: string): StudioSection {
  const rest = pathname.split('/studio')[1] ?? '';
  const first = rest.split('/').filter(Boolean)[0];
  switch (first) {
    case 'instructions':
    case 'context':
    case 'playbooks':
    case 'templates':
    case 'lessons':
    case 'characters':
    case 'visuals':
    case 'setup':
      return first;
    default:
      return 'productions';
  }
}

export function StudioTab() {
  const { slug } = useCurrentProject();
  const t = useMessages(studioMessages);
  const studio = useStudioConfig(slug);
  const section = sectionOf(useLocation().pathname);

  if (studio.loading) return <Spinner center />;
  if (studio.error) return <EmptyState title={t.loadError} description={studio.error.message} />;
  if (studio.missing) return <StudioFirstRun slug={slug} />;

  return (
    <div className={styles.studio}>
      <StudioNav slug={slug} current={section} />
      {studio.invalid && section !== 'setup' ? (
        <EmptyState
          icon={<FileWarning size={32} />}
          title={t.invalidTitle}
          description={t.invalidText}
          action={
            <Link className={styles.actionLink} to={studioPath(slug, 'setup')}>
              {t.invalidAction}
            </Link>
          }
        />
      ) : (
        <Suspense fallback={<Spinner center />}>
          <Outlet />
        </Suspense>
      )}
    </div>
  );
}
