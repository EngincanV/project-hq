// Searchable list of one doc kind, linking to `/p/:slug/studio/<kind>/<name>`. Pinned context docs carry a pin mark.
import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Pin, Plus, Search } from 'lucide-react';
import { useLang, useMessages } from '../../../i18n';
import { Badge, Button, cx } from '../../../ui';
import { filterNotes } from '../../notes/notes';
import type { FolderDocKind, StudioDoc } from './docs';
import { libraryMessages } from './messages';
import styles from './Docs.module.css';

interface DocsListProps {
  kind: FolderDocKind;
  docs: StudioDoc[];
  /** Route base, `/p/<slug>/studio/<kind>`. */
  base: string;
  /** Names of pinned docs (context only). */
  pinned?: readonly string[];
  onNew: () => void;
  /** Shown above the search (the pinned panel). */
  before?: ReactNode;
}

export function DocsList({ kind, docs, base, pinned = [], onNew, before }: DocsListProps) {
  const t = useMessages(libraryMessages);
  const k = t.kinds[kind];
  const [lang] = useLang();
  const [query, setQuery] = useState('');
  const visible = filterNotes(docs, query, lang);

  return (
    <div className={styles.list}>
      {before}
      <div className={styles.listHead}>
        <label className={styles.search}>
          <Search size={16} aria-hidden="true" />
          <span className="visually-hidden">{k.search}</span>
          <input type="search" value={query} placeholder={t.searchPlaceholder} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Button variant="primary" icon={<Plus size={16} />} onClick={onNew}>
          {k.newDoc}
        </Button>
      </div>
      <nav aria-label={k.listLabel}>
        {visible.length === 0 ? (
          <p className={styles.noMatches}>{t.noMatches}</p>
        ) : (
          <ul className={styles.items}>
            {visible.map((doc) => (
              <li key={doc.path}>
                <NavLink
                  to={`${base}/${encodeURIComponent(doc.name)}`}
                  className={({ isActive }) => cx(styles.item, isActive && styles.active)}
                >
                  <span className={styles.itemRow}>
                    <span className={styles.itemTitle}>{doc.title}</span>
                    {pinned.includes(doc.name) && (
                      <Pin size={14} className={styles.pinIcon} aria-label={t.pinnedBadge} role="img" />
                    )}
                    {doc.invalidName && (
                      <Badge tone="warning" className={styles.invalidBadge}>
                        {t.invalidName}
                      </Badge>
                    )}
                  </span>
                  {doc.snippet && <span className={styles.itemSnippet}>{doc.snippet}</span>}
                </NavLink>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </div>
  );
}
