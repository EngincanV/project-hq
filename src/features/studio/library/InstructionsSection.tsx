// `/p/:slug/studio/instructions`: the standing instructions (instructions.md) the AI collaborator reads first.
import { Lock } from 'lucide-react';
import { useCurrentProject } from '../../../app/ProjectLayout';
import { useMessages } from '../../../i18n';
import { Badge } from '../../../ui';
import { libraryMessages } from './messages';
import { StudioMarkdownDoc, useStudioConfig } from '..';
import { instructionsPath, isGuidanceLocked, studioAssetsDir } from '../model';
import styles from './Docs.module.css';

export function InstructionsSection() {
  const t = useMessages(libraryMessages);
  const { slug } = useCurrentProject();
  const path = instructionsPath(slug);
  const { config } = useStudioConfig(slug);
  const locked = !!config && isGuidanceLocked(config);
  return (
    <div className={styles.section}>
      <p className={styles.intro}>{t.instructionsIntro}</p>
      <div className={styles.pane}>
        <div className={styles.paneHead}>
          <span className={styles.fileName}>{path.slice(path.lastIndexOf('/') + 1)}</span>
          {locked && (
            <Badge>
              <Lock size={12} aria-hidden="true" />
              {t.lockedForAssistant}
            </Badge>
          )}
        </div>
        {locked && <p className={styles.lockNote}>{t.lockedForAssistantHint}</p>}
        <StudioMarkdownDoc
          path={path}
          assetsDir={studioAssetsDir(slug)}
          minHeight={420}
          placeholder={t.instructionsPlaceholder}
          className={styles.editor}
        />
      </div>
    </div>
  );
}
