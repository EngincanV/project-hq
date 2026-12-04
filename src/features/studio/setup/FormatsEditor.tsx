// The formats editor. Edits go into a draft; problems from `validateStudioConfig` show next to their fields, and
// "Save changes" writes the draft only when it is valid. While there is a draft, leaving the page (tab close, an
// in-app link) asks first (useLeaveGuard). Removing a format or stage that productions still use asks
// first and says how many are affected.
import { useMemo, useState } from 'react';
import { useMessages } from '../../../i18n';
import { Button, ConfirmDialog, useToast } from '../../../ui';
import { addFormat, removeFormat, removeStage, validateStudioConfig, type StudioConfig } from '../model';
import { EditRefusedError } from '../errors';
import { setupMessages } from '../setupMessages';
import type { ProductionEntry } from '../useProductions';
import type { StudioConfigUpdate } from '../useStudioConfig';
import { AddItemForm } from './AddItemForm';
import { newId, problemsByPath, productionsOfFormat, productionsOfStage } from './configEdit';
import { FormatEditor } from './FormatEditor';
import { useLeaveGuard } from './useLeaveGuard';
import styles from './Setup.module.css';

export type ConfigEdit = (fn: (config: StudioConfig) => StudioConfig) => void;
/** Translated problems at a field path, joined, or undefined. */
export type ProblemAt = (path: string) => string | undefined;

interface FormatsEditorProps {
  config: StudioConfig;
  update: (fn: StudioConfigUpdate) => Promise<boolean>;
  productions: readonly ProductionEntry[];
  docs: { playbooks: string[]; templates: string[] };
}

type Removal = { kind: 'format'; formatId: string } | { kind: 'stage'; formatId: string; stageId: string };

export function FormatsEditor({ config, update, productions, docs }: FormatsEditorProps) {
  const t = useMessages(setupMessages);
  const toast = useToast();
  const [draft, setDraft] = useState<StudioConfig | null>(null);
  // The formats the draft started from: saving refuses when they changed elsewhere in the meantime.
  const [base, setBase] = useState<StudioConfig['formats'] | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [saving, setSaving] = useState(false);
  const current = draft ?? config;
  const guard = useLeaveGuard(draft !== null);
  const problems = useMemo(() => validateStudioConfig(current), [current]);
  const byPath = useMemo(() => problemsByPath(problems), [problems]);

  const edit: ConfigEdit = (fn) => {
    if (draft === null) setBase(config.formats);
    setDraft((d) => fn(d ?? config));
  };
  const problemAt: ProblemAt = (path) => {
    const list = byPath.get(path);
    return list ? [...new Set(list.map((p) => t.problems[p.code]))].join(' ') : undefined;
  };
  // Problems no field shows (e.g. pinned docs, or an invalid id from a hand-edited file).
  const shownPaths = /\.(id|name|file|title|template|stage|playbook)$|\.stages$|^formats$/;
  const loose = problems.filter((p) => !shownPaths.test(p.path));

  const save = async () => {
    if (!draft || problems.length) return;
    setSaving(true);
    const formats = draft.formats;
    const started = JSON.stringify(base ?? config.formats);
    // Only the formats are the editor's: other keys (pins, the assistant switch) keep what is on disk now.
    const ok = await update((fresh) => {
      if (JSON.stringify(fresh.formats) !== started) throw new EditRefusedError(t.formatsChangedElsewhere);
      return { ...fresh, formats };
    });
    setSaving(false);
    if (ok) {
      setDraft(null);
      toast.show(t.saved, 'success');
    }
  };

  const askRemoveFormat = (formatId: string) => {
    if (productionsOfFormat(productions, formatId) > 0) setRemoval({ kind: 'format', formatId });
    else edit((c) => removeFormat(c, formatId));
  };
  const askRemoveStage = (formatId: string, stageId: string) => {
    if (productionsOfStage(productions, formatId, stageId) > 0) setRemoval({ kind: 'stage', formatId, stageId });
    else edit((c) => removeStage(c, formatId, stageId));
  };

  const removalFormat = removal ? current.formats.find((f) => f.id === removal.formatId) : undefined;
  const removalStage = removal?.kind === 'stage' ? removalFormat?.stages.find((s) => s.id === removal.stageId) : undefined;
  const removalCount = !removal
    ? 0
    : removal.kind === 'format'
      ? productionsOfFormat(productions, removal.formatId)
      : productionsOfStage(productions, removal.formatId, removal.stageId);

  return (
    <section className={styles.formats} aria-labelledby="setup-formats">
      <div className={styles.intro}>
        <h2 id="setup-formats" className={styles.pageTitle}>
          {t.formats}
        </h2>
        <p className={styles.muted}>{t.intro}</p>
        <p className={styles.hint}>{t.formatsHint}</p>
      </div>

      {problemAt('formats') && <p className={styles.problem}>{problemAt('formats')}</p>}

      {current.formats.map((format, index) => (
        <FormatEditor
          key={format.id}
          config={current}
          format={format}
          index={index}
          docs={docs}
          edit={edit}
          problemAt={problemAt}
          onRemove={() => askRemoveFormat(format.id)}
          onRemoveStage={(stageId) => askRemoveStage(format.id, stageId)}
        />
      ))}

      <div className={styles.card}>
        <AddItemForm
          label={t.newFormatName}
          buttonLabel={t.addFormat}
          placeholder={t.newFormatPlaceholder}
          onAdd={(name) => {
            edit((c) => addFormat(c, { id: newId(name, c.formats.map((f) => f.id), 'format'), name, stages: [] }));
            return undefined;
          }}
        />
      </div>

      {loose.length > 0 && (
        <div className={styles.card} role="alert">
          <h3 className={styles.sectionTitle}>{t.otherProblems}</h3>
          <ul className={styles.problemList}>
            {loose.map((p) => (
              <li key={`${p.path}-${p.code}`}>
                <code>{p.path}</code>: {t.problems[p.code]}
              </li>
            ))}
          </ul>
        </div>
      )}

      {draft && (
        <div className={styles.saveBar} role="region" aria-label={t.unsaved}>
          <p className={problems.length ? styles.problem : undefined}>
            {problems.length ? t.unsavedWithProblems(problems.length) : t.unsaved}
          </p>
          <div className={styles.saveActions}>
            <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving}>
              {t.discard}
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={saving} disabled={problems.length > 0}>
              {t.save}
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={guard.pending !== null}
        danger
        title={t.leaveTitle}
        message={t.leaveText}
        confirmLabel={t.leaveConfirm}
        cancelLabel={t.stay}
        onCancel={guard.stay}
        onConfirm={() => {
          setDraft(null);
          guard.leave();
        }}
      />

      <ConfirmDialog
        open={!!removal && !!removalFormat}
        danger
        title={
          removal?.kind === 'stage'
            ? t.removeStageTitle(removalStage?.name ?? '')
            : t.removeFormatTitle(removalFormat?.name ?? '')
        }
        message={removal?.kind === 'stage' ? t.removeStageText(removalCount) : t.removeFormatText(removalCount)}
        confirmLabel={t.removeConfirm}
        cancelLabel={t.cancel}
        onCancel={() => setRemoval(null)}
        onConfirm={() => {
          if (removal?.kind === 'format') edit((c) => removeFormat(c, removal.formatId));
          else if (removal) edit((c) => removeStage(c, removal.formatId, removal.stageId));
          setRemoval(null);
        }}
      />
    </section>
  );
}
