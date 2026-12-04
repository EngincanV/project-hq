// `/p/:slug/studio/<characters|visuals>/:id`: one set. Name and description, kind-specific blocks (palette and fonts
// for visuals, external sources and a privacy note for characters), the image gallery and guide.md.
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldAlert, Trash2 } from 'lucide-react';
import { useCurrentProject } from '../../../app/ProjectLayout';
import { useMessages } from '../../../i18n';
import { Button, ConfirmDialog, EmptyState, Spinner, useToast } from '../../../ui';
import { CommitInput } from '../../project-shared/CommitInput';
import { StudioMarkdownDoc } from '..';
import { ImageGallery } from './ImageGallery';
import { UnreadableFileError } from '../queue';
import type { AnySet, SetSpec } from './sets';
import { setsMessages } from './setsMessages';
import { SET_GUIDE_FILE, upsertSetImage, type Refusal } from '../model';
import { SetMissingError, useSet } from './useSets';
import styles from './Sets.module.css';

/** What a kind adds to the page; `change` saves a new version of the set and resolves false on failure. */
export interface SetExtras<S extends AnySet> {
  set: S;
  disabled: boolean;
  change: (fn: (set: S) => S | Refusal, done?: string) => Promise<boolean>;
}

interface SetDetailProps<S extends AnySet> {
  spec: SetSpec<S>;
  id: string;
  /** Blocks shown before the gallery. */
  before?: (extras: SetExtras<S>) => ReactNode;
  /** Blocks shown after the guide. */
  after?: (extras: SetExtras<S>) => ReactNode;
}

export class SetRefusedError extends Error {
  constructor(readonly refusal: Refusal) {
    super(refusal.message);
  }
}

export function SetDetail<S extends AnySet>({ spec, id, before, after }: SetDetailProps<S>) {
  const t = useMessages(setsMessages);
  const k = t.kinds[spec.kind];
  const { slug } = useCurrentProject();
  const navigate = useNavigate();
  const toast = useToast();
  const data = useSet(spec, slug, id);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const base = `/p/${slug}/studio/${spec.route}`;

  const message = (err: unknown) =>
    err instanceof SetRefusedError
      ? (t.refusals[err.refusal.code] ?? err.message)
      : err instanceof UnreadableFileError
        ? t.unreadableTitle(spec.jsonFile)
        : err instanceof SetMissingError
          ? t.notFoundText(id)
          : t.failed(err instanceof Error ? err.message : String(err));

  const change: SetExtras<S>['change'] = async (fn, done) => {
    try {
      await data.change((set) => {
        const next = fn(set);
        if ('ok' in next) throw new SetRefusedError(next);
        return next;
      });
      if (done) toast.show(done, 'success', 2000);
      return true;
    } catch (err) {
      toast.show(message(err), 'error');
      return false;
    }
  };

  const back = (
    <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={() => navigate(base)} className={styles.back}>
      {k.back}
    </Button>
  );

  if (data.loading) return <Spinner center />;
  if (data.error) return <EmptyState title={t.failed(data.error.message)} />;
  if (data.missing) {
    return <EmptyState title={t.notFoundTitle} description={t.notFoundText(id)} action={<Button onClick={() => navigate(base)}>{k.back}</Button>} />;
  }

  const deleteDialog = (name: string) => (
    <ConfirmDialog
      open={deleting}
      danger
      busy={busy}
      title={k.deleteTitle}
      message={t.deleteText(name)}
      confirmLabel={t.delete}
      onCancel={() => setDeleting(false)}
      onConfirm={async () => {
        setBusy(true);
        try {
          await data.removeSet();
          setDeleting(false);
          toast.show(k.deleted, 'success');
          navigate(base, { replace: true });
        } catch (err) {
          toast.show(message(err), 'error');
        } finally {
          setBusy(false);
        }
      }}
    />
  );

  const deleteButton = (
    <Button variant="ghost" icon={<Trash2 size={16} />} onClick={() => setDeleting(true)}>
      {t.deleteSet}
    </Button>
  );

  const set = data.set;
  if (!set) {
    return (
      <div className={styles.section}>
        <div className={styles.detailHead}>
          {back}
          {deleteButton}
        </div>
        <EmptyState title={t.unreadableTitle(spec.jsonFile)} description={t.unreadableText} />
        {deleteDialog(id)}
      </div>
    );
  }

  const extras: SetExtras<S> = { set, disabled: false, change };

  return (
    <div className={styles.section}>
      <div className={styles.detailHead}>
        {back}
        <span className={styles.fileName}>{spec.dir(slug, id).split('/').slice(-2).join('/')}/</span>
        {deleteButton}
      </div>

      <div className={styles.fields}>
        <CommitInput
          label={t.name}
          value={set.name}
          maxLength={80}
          validate={(v) => (v.trim() ? undefined : t.nameRequired)}
          onCommit={(name) => change((s) => ({ ...s, name }), t.saved)}
        />
        <CommitInput
          label={t.description}
          placeholder={t.descriptionPlaceholder}
          value={set.description ?? ''}
          maxLength={300}
          onCommit={(description) =>
            change((s) => {
              const { description: _old, ...rest } = s;
              return (description ? { ...rest, description } : rest) as S;
            }, t.saved)
          }
        />
      </div>

      {before?.(extras)}

      <section className={styles.block} aria-labelledby={`${id}-gallery`}>
        <div className={styles.blockHead}>
          <h2 id={`${id}-gallery`} className={styles.blockTitle}>
            {k.galleryTitle}
          </h2>
          <p className={styles.blockHint}>{k.galleryHint}</p>
        </div>
        {spec.kind === 'character' && (
          <p className={styles.privacy}>
            <ShieldAlert size={16} aria-hidden="true" />
            <span>{t.privacy}</span>
          </p>
        )}
        <ImageGallery
          images={set.images ?? []}
          folder={data.folder}
          addImages={data.addImages}
          removeImage={data.removeImage}
          updateImage={(image) => change((s) => upsertSetImage(s, image), t.saved)}
        />
      </section>

      <section className={styles.block} aria-labelledby={`${id}-guide`}>
        <div className={styles.blockHead}>
          <h2 id={`${id}-guide`} className={styles.blockTitle}>
            {k.guideTitle}
          </h2>
          <p className={styles.blockHint}>{k.guideHint}</p>
        </div>
        <StudioMarkdownDoc
          path={spec.dir(slug, id, SET_GUIDE_FILE)}
          assetsDir={data.folder}
          placeholder={k.guidePlaceholder}
          minHeight={280}
        />
      </section>

      {after?.(extras)}
      {deleteDialog(set.name || id)}
    </div>
  );
}

/** A titled block with a hint, used by the kind-specific parts. */
export function Block({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className={styles.block} aria-labelledby={id}>
      <div className={styles.blockHead}>
        <h2 id={id} className={styles.blockTitle}>
          {title}
        </h2>
        {hint && <p className={styles.blockHint}>{hint}</p>}
      </div>
      {children}
    </section>
  );
}
