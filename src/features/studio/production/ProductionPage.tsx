// `/p/:slug/studio/productions/:id`: one production. The main column holds the header, the next step, the pipeline
// and the artefact editor; the side column deliverables, external files, links, sets and the activity log.
// Every edit runs a pure shared operation through `useProduction().apply` (as the user, with the local date).
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileWarning } from 'lucide-react';
import { useCurrentProject } from '../../../app/ProjectLayout';
import { flushAll } from '../../../data';
import { useMessages } from '../../../i18n';
import { useStorage } from '../../../storage';
import { ConfirmDialog, EmptyState, Spinner, useToast } from '../../../ui';
import { studioMessages } from '../messages';
import { isStudioName, productionDir, setStageState, type StudioStage } from '../model';
import { productionMessages } from '../productionMessages';
import { studioPath } from '../routes';
import { useProduction } from '../useProduction';
import { noteStudioRemove } from '../budget';
import { errorText } from '../errors';
import { useStudioConfig } from '../useStudioConfig';
import { ActivityLog } from './ActivityLog';
import { ArtifactsPanel } from './ArtifactsPanel';
import { AssetsPanel } from './AssetsPanel';
import { DeliverablesPanel } from './DeliverablesPanel';
import { LinksPanel } from './LinksPanel';
import { NextStep } from './NextStep';
import { ProductionFilesPanel } from './ProductionFilesPanel';
import { ProductionHeader } from './ProductionHeader';
import { SetsPanel } from './SetsPanel';
import { stageHeadingId } from './StageItem';
import { StageList } from './StageList';
import styles from './Production.module.css';

export function ProductionPage() {
  const { slug } = useCurrentProject();
  const { id = '' } = useParams();
  const t = useMessages(productionMessages);
  const s = useMessages(studioMessages);
  const navigate = useNavigate();
  const storage = useStorage();
  const toast = useToast();
  const { config, loading: configLoading } = useStudioConfig(slug);
  const state = useProduction(slug, id, config);
  const { production, format, apply } = state;
  const [approving, setApproving] = useState<StudioStage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const board = studioPath(slug);

  const back = (
    <Link to={board} className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" />
      {t.backToBoard}
    </Link>
  );

  if (state.loading || configLoading) return <Spinner center />;
  if (state.error) return <EmptyState title={s.loadError} description={state.error.message} />;
  if (state.missing) {
    return <EmptyState title={t.notFoundTitle} description={t.notFoundText(id)} action={back} />;
  }
  if (!production) {
    return <EmptyState icon={<FileWarning size={32} />} title={t.unreadableTitle} description={t.unreadableText} action={back} />;
  }

  const approve = async () => {
    if (!approving) return;
    const stage = approving;
    setApproving(null);
    const ok = await apply((p, ctx) => setStageState(p, ctx.format, stage.id, 'approved', ctx));
    if (!ok) return;
    toast.show(t.approved(stage.name), 'success');
    // The approve button is gone with the new state: keep keyboard focus at the stage.
    document.getElementById(stageHeadingId(stage.id))?.focus();
  };

  const remove = async () => {
    setBusy(true);
    try {
      await flushAll(); // an open artefact editor would otherwise write its pending edit back
      await storage.removeDir(productionDir(slug, id));
      noteStudioRemove(storage, slug, productionDir(slug, id));
      toast.show(t.deleted, 'success');
      navigate(board, { replace: true });
    } catch (err) {
      toast.show(t.deleteFailed(errorText(err)), 'error');
      setBusy(false);
      setDeleting(false);
    }
  };

  return (
    <div className={styles.page}>
      {back}
      {!isStudioName(id) && (
        <p className={styles.invalidNote}>
          <FileWarning size={16} aria-hidden="true" />
          <span>{t.invalidNameHint(id)}</span>
        </p>
      )}
      <div className={styles.layout}>
        <div className={styles.main}>
          <ProductionHeader production={production} format={format} apply={apply} onDelete={() => setDeleting(true)} />
          <NextStep production={production} format={format} apply={apply} onApprove={setApproving} />
          <StageList slug={slug} production={production} format={format} apply={apply} onApprove={setApproving} />
          <ArtifactsPanel slug={slug} id={id} format={format} files={state.files} />
          <ProductionFilesPanel slug={slug} id={id} files={state.files} />
        </div>
        <aside className={styles.side}>
          <DeliverablesPanel production={production} format={format} apply={apply} />
          <AssetsPanel production={production} apply={apply} />
          <LinksPanel production={production} apply={apply} />
          <SetsPanel slug={slug} production={production} apply={apply} />
          <ActivityLog production={production} apply={apply} />
        </aside>
      </div>
      <ConfirmDialog
        open={!!approving}
        title={approving ? t.approveTitle(approving.name) : ''}
        message={approving ? t.approveText(approving.name) : ''}
        confirmLabel={approving ? t.approveConfirm(approving.name) : undefined}
        cancelLabel={t.cancel}
        onCancel={() => setApproving(null)}
        onConfirm={() => void approve()}
      />
      <ConfirmDialog
        open={deleting}
        danger
        busy={busy}
        title={t.deleteTitle(production.title || id)}
        message={t.deleteText}
        confirmLabel={t.deleteProduction}
        cancelLabel={t.cancel}
        onCancel={() => setDeleting(false)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
