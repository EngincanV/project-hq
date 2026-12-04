// `/p/:slug/studio/<context|playbooks|templates>[/:name]`: doc list + Markdown editor, like notes. Desktop shows both
// side by side, phones one at a time. Context docs can be pinned ("always read") and ordered.
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, FileStack, FileWarning, ListChecks, Lock, Pencil, Pin, Plus, Trash2 } from 'lucide-react';
import { useCurrentProject } from '../../../app/ProjectLayout';
import { NARROW_QUERY, useMediaQuery } from '../../../components/markdown/useMediaQuery';
import { slugify } from '../../../data';
import { useMessages } from '../../../i18n';
import { Badge, Button, ConfirmDialog, cx, EmptyState, IconButton, Spinner, useToast } from '../../../ui';
import { DocsList } from './DocsList';
import { docUsage, type DocUse } from './docRefs';
import { DOC_ROUTES, moveName, pinnedEntries, type FolderDocKind } from './docs';
import { libraryMessages } from './messages';
import { NameDialog } from './NameDialog';
import { PinnedPanel } from './PinnedPanel';
import { StudioMarkdownDoc, useStudioConfig } from '..';
import { studioErrorText } from '../errors';
import { studioMessages } from '../messages';
import { isGuidanceLocked, setPinned, studioAssetsDir } from '../model';
import { UnreadableFileError } from '../queue';
import { DocInUseError, DocRefsError, useStudioDocs } from './useStudioDocs';
import styles from './Docs.module.css';

type Dialog = 'new' | 'rename' | 'delete' | null;

const ICONS = { context: BookOpen, playbook: ListChecks, template: FileStack } as const;
const PLACEHOLDERS = ['title', 'date', 'format', 'slug'] as const;

export function DocsSection({ kind }: { kind: FolderDocKind }) {
  const t = useMessages(libraryMessages);
  const s = useMessages(studioMessages);
  const k = t.kinds[kind];
  const { slug } = useCurrentProject();
  const { name: nameParam } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const narrow = useMediaQuery(NARROW_QUERY);
  const { docs, loading, error, create, rename, remove } = useStudioDocs(slug, kind);
  // the frame's hook: one write queue for studio.json, whoever edits it (Setup, pins)
  const studio = useStudioConfig(slug);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  // A doc we just created or renamed: the list may not have re-read it yet. New docs also get the cursor.
  const [expected, setExpected] = useState<{ name: string; focus: boolean } | null>(null);

  const isContext = kind === 'context';
  const locked = isGuidanceLocked(studio.config);
  const base = `/p/${slug}/studio/${DOC_ROUTES[kind]}`;
  const open = nameParam ? docs.find((d) => d.name === nameParam) : undefined;
  const pinned = isContext ? (studio.config?.pinned ?? []) : [];
  const Icon = ICONS[kind];

  const fail = (err: unknown) => {
    const message =
      err instanceof DocInUseError
        ? t.inUseTitle
        : err instanceof DocRefsError
          ? t.refsInvalid
          : err instanceof UnreadableFileError && err.path.endsWith('studio.json')
            ? t.configUnreadable
            : studioErrorText(err, s);
    toast.show(message, 'error');
  };
  const useText = (use: DocUse) =>
    use.kind === 'pinned' ? t.usePinned : use.kind === 'stage' ? t.useStage(use.format, use.stage) : t.useArtifact(use.format, use.file);
  /** Applies `fn` to the pinned names (read fresh from disk by the frame's queue); failures toast there. */
  const changePins = async (fn: (names: string[]) => string[], done?: string) => {
    const saved = await studio.update((c) => setPinned(c, fn(c.pinned ?? [])));
    if (saved && done) toast.show(done, 'success', 2000);
  };

  if (loading || (isContext && studio.loading)) return <Spinner center />;
  if (error) return <EmptyState title={t.failed(error.message)} />;

  const intro = <p className={styles.intro}>{k.intro}</p>;
  const uses = open ? docUsage(studio.config, kind, open.name) : [];

  const dialogs = (
    <>
      <NameDialog
        open={dialog === 'new'}
        title={k.newDoc}
        label={t.docTitle}
        placeholder={k.titlePlaceholder}
        submitLabel={t.create}
        requiredMessage={t.titleRequired}
        failedMessage={t.failed}
        onClose={() => setDialog(null)}
        onSubmit={async (title) => {
          const name = await create(title);
          setExpected({ name, focus: true });
          setDialog(null);
          navigate(`${base}/${encodeURIComponent(name)}`);
        }}
      />
      {open && (
        <>
          <NameDialog
            open={dialog === 'rename'}
            title={t.renameTitle}
            label={t.fileName}
            submitLabel={t.save}
            requiredMessage={t.nameRequired}
            failedMessage={t.failed}
            initialValue={open.name}
            hint={(value) => (slugify(value) ? t.fileNameHint(`${slugify(value)}.md`) : undefined)}
            onClose={() => setDialog(null)}
            onSubmit={async (value) => {
              const used = docUsage(studio.config, kind, open.name).length > 0;
              let name: string;
              try {
                name = await rename(open, value);
              } catch (err) {
                fail(err);
                return;
              }
              if (used && name !== open.name) toast.show(t.renamedWithRefs(`${name}.md`), 'success');
              setExpected({ name, focus: false });
              setDialog(null);
              navigate(`${base}/${encodeURIComponent(name)}`, { replace: true });
            }}
          />
          <ConfirmDialog
            open={dialog === 'delete'}
            danger
            busy={busy}
            title={uses.length > 0 ? t.inUseTitle : k.deleteTitle}
            message={
              uses.length > 0 ? (
                <>
                  <p>{t.inUseText(open.title)}</p>
                  <ul className={styles.uses}>
                    {uses.map((use, i) => (
                      <li key={i}>{useText(use)}</li>
                    ))}
                  </ul>
                </>
              ) : (
                t.deleteText(open.title)
              )
            }
            confirmLabel={uses.length > 0 ? t.removeRefsAndDelete : t.delete}
            onCancel={() => setDialog(null)}
            onConfirm={async () => {
              setBusy(true);
              try {
                await remove(open, { removeReferences: uses.length > 0 });
                setDialog(null);
                toast.show(k.deleted, 'success');
                navigate(base, { replace: true });
              } catch (err) {
                fail(err);
              } finally {
                setBusy(false);
              }
            }}
          />
        </>
      )}
    </>
  );

  const pinnedPanel = isContext && !studio.missing && (
    <PinnedPanel
      entries={pinnedEntries(pinned, docs)}
      base={base}
      onMove={(name, direction) => void changePins((names) => moveName(names, name, direction))}
      onUnpin={(name) => void changePins((names) => names.filter((n) => n !== name))}
    />
  );

  if (docs.length === 0 && !nameParam) {
    return (
      <div className={styles.section}>
        {intro}
        {pinned.length > 0 && pinnedPanel}
        <EmptyState
          icon={<Icon size={32} />}
          title={k.emptyTitle}
          description={k.emptyText}
          action={
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setDialog('new')}>
              {k.firstDoc}
            </Button>
          }
        />
        {dialogs}
      </div>
    );
  }

  // Desktop: the section opens its first doc.
  if (!nameParam && !narrow && docs.length > 0) {
    return <Navigate to={`${base}/${encodeURIComponent(docs[0].name)}`} replace />;
  }

  const showList = !narrow || !nameParam;
  const showDoc = !!nameParam;
  const isPinned = !!open && pinned.includes(open.name);

  return (
    <div className={styles.section}>
      {showList && intro}
      <div className={cx(styles.layout, narrow && styles.single)}>
        {showList && (
          <DocsList kind={kind} docs={docs} base={base} pinned={pinned} onNew={() => setDialog('new')} before={pinnedPanel} />
        )}
        {showDoc && (
          <section className={styles.pane} aria-label={open?.title ?? nameParam}>
            <div className={styles.paneHead}>
              {narrow && <IconButton label={k.back} icon={<ArrowLeft size={18} />} onClick={() => navigate(base)} />}
              <span className={styles.fileName}>{nameParam}.md</span>
              {open && isContext && !studio.missing && (
                <Button
                  size="sm"
                  variant="ghost"
                  className={styles.pinToggle}
                  aria-pressed={isPinned}
                  disabled={studio.invalid}
                  icon={<Pin size={16} />}
                  onClick={() =>
                    void changePins(
                      (names) => (isPinned ? names.filter((n) => n !== open.name) : [...names, open.name]),
                      isPinned ? t.unpinned(open.title) : t.pinned(open.title),
                    )
                  }
                >
                  {t.alwaysRead}
                </Button>
              )}
              {isPinned && locked && (
                <Badge>
                  <Lock size={12} aria-hidden="true" />
                  {t.lockedForAssistant}
                </Badge>
              )}
              {open && (
                <>
                  <IconButton label={t.rename} icon={<Pencil size={16} />} onClick={() => setDialog('rename')} />
                  <IconButton label={t.delete} icon={<Trash2 size={16} />} onClick={() => setDialog('delete')} />
                </>
              )}
            </div>
            {isPinned && locked && <p className={styles.lockNote}>{t.lockedForAssistantHint}</p>}
            {open?.invalidName && (
              <p className={styles.invalidNote}>
                <FileWarning size={16} aria-hidden="true" />
                <span>{t.invalidNameHint(`${open.name}.md`)}</span>
              </p>
            )}
            {open && kind === 'template' && (
              <div className={styles.hint}>
                <span>{t.templateHint}</span>
                <dl>
                  {PLACEHOLDERS.map((p) => (
                    <div key={p}>
                      <dt>{`{{${p}}}`}</dt>
                      <dd>{t.placeholders[p]}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            {open ? (
              <StudioMarkdownDoc
                path={open.path}
                assetsDir={studioAssetsDir(slug)}
                minHeight={420}
                autoFocus={expected?.focus === true && expected.name === open.name}
                className={styles.editor}
              />
            ) : expected?.name === nameParam ? (
              <Spinner center />
            ) : (
              <EmptyState
                title={t.notFoundTitle}
                description={t.notFoundText(nameParam ?? '')}
                action={<Button onClick={() => navigate(base)}>{k.back}</Button>}
              />
            )}
          </section>
        )}
      </div>
      {dialogs}
    </div>
  );
}
