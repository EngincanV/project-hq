// The Studio section navigation: one row of links that scrolls sideways on phones. The current section is marked
// with aria-current="page" (items inside a section, e.g. one production, keep their section marked).
import { Link } from 'react-router-dom';
import { BookOpen, Clapperboard, FileText, GraduationCap, Images, LayoutTemplate, ListChecks, Settings2, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useMessages } from '../../i18n';
import { cx } from '../../ui';
import { studioMessages } from './messages';
import { STUDIO_SECTIONS, studioPath, type StudioSection } from './routes';
import styles from './Studio.module.css';

const ICONS: Record<StudioSection, ReactNode> = {
  productions: <Clapperboard size={16} aria-hidden="true" />,
  instructions: <ListChecks size={16} aria-hidden="true" />,
  context: <BookOpen size={16} aria-hidden="true" />,
  playbooks: <FileText size={16} aria-hidden="true" />,
  templates: <LayoutTemplate size={16} aria-hidden="true" />,
  lessons: <GraduationCap size={16} aria-hidden="true" />,
  characters: <Users size={16} aria-hidden="true" />,
  visuals: <Images size={16} aria-hidden="true" />,
  setup: <Settings2 size={16} aria-hidden="true" />,
};

interface StudioNavProps {
  slug: string;
  current: StudioSection;
}

export function StudioNav({ slug, current }: StudioNavProps) {
  const t = useMessages(studioMessages);
  return (
    <nav aria-label={t.sectionsLabel} className={styles.nav}>
      <ul className={styles.navList}>
        {STUDIO_SECTIONS.map((section) => (
          <li key={section}>
            <Link
              to={studioPath(slug, section)}
              aria-current={section === current ? 'page' : undefined}
              className={cx(styles.navLink, section === current && styles.navActive)}
            >
              {ICONS[section]}
              {t.sections[section]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
