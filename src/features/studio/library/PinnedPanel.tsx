// "Read first": the pinned context docs in order (studio.json `pinned`), with move up / down and unpin. A pinned
// name whose file is gone stays visible as missing until the user removes it.
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, BookmarkCheck, PinOff } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { Button, IconButton } from '../../../ui';
import type { PinnedEntry } from './docs';
import { libraryMessages } from './messages';
import styles from './Docs.module.css';

interface PinnedPanelProps {
  entries: PinnedEntry[];
  /** Route base, `/p/<slug>/studio/context`. */
  base: string;
  onMove: (name: string, direction: -1 | 1) => void;
  onUnpin: (name: string) => void;
}

export function PinnedPanel({ entries, base, onMove, onUnpin }: PinnedPanelProps) {
  const t = useMessages(libraryMessages);
  return (
    <section className={styles.pinned} aria-labelledby="studio-pinned-title">
      <h2 id="studio-pinned-title" className={styles.pinnedTitle}>
        <BookmarkCheck size={16} aria-hidden="true" />
        {t.pinnedTitle}
      </h2>
      <p className={styles.pinnedText}>{t.pinnedText}</p>
      {entries.length === 0 ? (
        <p className={styles.pinnedText}>{t.pinnedEmpty}</p>
      ) : (
        <ol className={styles.pinnedItems} aria-label={t.pinnedLabel}>
          {entries.map(({ name, doc }, i) => {
            const label = doc?.title ?? name;
            return (
              <li key={name} className={styles.pinnedItem}>
                <span className={styles.pinnedName}>
                  {doc ? (
                    <Link to={`${base}/${encodeURIComponent(name)}`}>{doc.title}</Link>
                  ) : (
                    <>
                      <span className={styles.missingName}>{name}</span>
                      <span className={styles.missingNote} title={t.missingHint(name)}>
                        {t.missing}
                      </span>
                    </>
                  )}
                </span>
                <span className={styles.pinnedActions}>
                  {doc ? (
                    <>
                      <IconButton size="sm" label={t.moveUp(label)} icon={<ArrowUp size={14} />} disabled={i === 0} onClick={() => onMove(name, -1)} />
                      <IconButton
                        size="sm"
                        label={t.moveDown(label)}
                        icon={<ArrowDown size={14} />}
                        disabled={i === entries.length - 1}
                        onClick={() => onMove(name, 1)}
                      />
                      <IconButton size="sm" label={t.unpin(label)} icon={<PinOff size={14} />} onClick={() => onUnpin(name)} />
                    </>
                  ) : (
                    <Button size="sm" variant="ghost" aria-label={t.removeMissingLabel(name)} onClick={() => onUnpin(name)}>
                      {t.removeMissing}
                    </Button>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
