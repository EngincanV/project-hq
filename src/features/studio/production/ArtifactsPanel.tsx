// The production's text files as in-page tabs, each edited with the Markdown editor (images go to the
// production's own assets/ folder). Files can be added (text types only) and deleted.
import { useState } from 'react';
import { FilePlus2, Trash2 } from 'lucide-react';
import { StudioMarkdownDoc } from '../StudioMarkdownDoc';
import { flushAll } from '../../../data';
import { useMessages } from '../../../i18n';
import { useStorage } from '../../../storage';
import { Button, ConfirmDialog, IconButton, Tabs, useToast } from '../../../ui';
import { productionAssetsDir, productionDir, type StudioFormat } from '../model';
import { productionMessages } from '../productionMessages';
import { artifactTabs } from '../productionFiles';
import { errorText } from '../errors';
import { NewFileDialog } from './NewFileDialog';
import styles from './Production.module.css';

interface ArtifactsPanelProps {
  slug: string;
  id: string;
  format: StudioFormat | undefined;
  /** Paths inside the production folder. */
  files: readonly string[];
}

export function ArtifactsPanel({ slug, id, format, files }: ArtifactsPanelProps) {
  const t = useMessages(productionMessages);
  const storage = useStorage();
  const toast = useToast();
  const tabs = artifactTabs(format, files);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const active = tabs.find((tab) => tab.file === selected) ?? tabs[0];

  const stageName = (stageId?: string) => format?.stages.find((st) => st.id === stageId)?.name;

  const remove = async () => {
    if (!active) return;
    const file = active.file;
    setDeleting(false);
    try {
      await flushAll();
      await storage.remove(productionDir(slug, id, file));
      setSelected(null);
      toast.show(t.fileDeleted(file), 'success');
    } catch (err) {
      toast.show(t.deleteFailed(errorText(err)), 'error');
    }
  };

  const idPrefix = `artifacts-${id}`;
  return (
    <section className={styles.panel} aria-labelledby="production-artifacts">
      <div className={styles.panelHead}>
        <h3 id="production-artifacts" className={styles.panelTitle}>
          {t.artifacts}
        </h3>
        <Button size="sm" variant="secondary" icon={<FilePlus2 size={14} />} onClick={() => setAdding(true)}>
          {t.addFile}
        </Button>
      </div>
      {!active ? (
        <p className={styles.muted}>{t.noArtifacts}</p>
      ) : (
        <>
          <Tabs
            idPrefix={idPrefix}
            label={t.artifactTabs}
            value={active.file}
            onChange={(file) => void flushAll().then(() => setSelected(file))}
            items={tabs.map((tab) => ({ id: tab.file, label: tab.title }))}
          />
          <div
            role="tabpanel"
            id={`${idPrefix}-panel-${active.file}`}
            aria-labelledby={`${idPrefix}-tab-${active.file}`}
            className={styles.artifactPanel}
          >
            <div className={styles.artifactHead}>
              <span className={styles.fileName}>{active.file}</span>
              {active.stage && stageName(active.stage) && (
                <span className={styles.stageMeta}>{t.stageOf(stageName(active.stage) ?? '')}</span>
              )}
              {!active.exists && <span className={styles.stageMeta}>{t.notCreated}</span>}
              {active.exists && (
                <IconButton
                  size="sm"
                  label={t.deleteFile(active.file)}
                  icon={<Trash2 size={14} />}
                  onClick={() => setDeleting(true)}
                  className={styles.pushEnd}
                />
              )}
            </div>
            <StudioMarkdownDoc
              path={productionDir(slug, id, active.file)}
              assetsDir={productionAssetsDir(slug, id)}
              minHeight={360}
            />
          </div>
        </>
      )}
      <NewFileDialog
        open={adding}
        existing={files}
        onClose={() => setAdding(false)}
        onCreate={async (file, text) => {
          await storage.writeText(productionDir(slug, id, file), text);
          setSelected(file);
          setAdding(false);
        }}
      />
      <ConfirmDialog
        open={deleting}
        danger
        title={active ? t.deleteFileTitle(active.file) : ''}
        message={t.deleteFileText}
        confirmLabel={active ? t.deleteFile(active.file) : undefined}
        cancelLabel={t.cancel}
        onCancel={() => setDeleting(false)}
        onConfirm={() => void remove()}
      />
    </section>
  );
}
