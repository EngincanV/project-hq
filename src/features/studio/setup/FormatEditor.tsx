// One format in the editor: name, description, order, its stages, starter files and deliverables.
import { ArrowDown, ArrowUp, Trash2, X } from 'lucide-react';
import { useMessages } from '../../../i18n';
import { IconButton, Input, Select, Textarea } from '../../../ui';
import { addStage, moveFormat, moveStage, updateFormat, updateStage, type StudioConfig, type StudioFormat } from '../model';
import { setupMessages } from '../setupMessages';
import { AddItemForm } from './AddItemForm';
import { newArtifact, newId, setArtifacts, setDeliverables, withOptional } from './configEdit';
import type { ConfigEdit, ProblemAt } from './FormatsEditor';
import { StageEditor } from './StageEditor';
import styles from './Setup.module.css';

interface FormatEditorProps {
  config: StudioConfig;
  format: StudioFormat;
  index: number;
  docs: { playbooks: string[]; templates: string[] };
  edit: ConfigEdit;
  problemAt: ProblemAt;
  onRemove: () => void;
  onRemoveStage: (stageId: string) => void;
}

/** Select options for a doc picker: none, the existing docs, and a stored name whose file is missing. */
export function docOptions(names: readonly string[], value: string | undefined, none: string, missing: (n: string) => string) {
  return [
    { value: '', label: none },
    ...names.map((n) => ({ value: n, label: n })),
    ...(value && !names.includes(value) ? [{ value, label: missing(value) }] : []),
  ];
}

export function FormatEditor({ config, format, index, docs, edit, problemAt, onRemove, onRemoveStage }: FormatEditorProps) {
  const t = useMessages(setupMessages);
  const base = `formats[${index}]`;
  const total = config.formats.length;
  const artifacts = format.artifacts ?? [];
  const deliverables = format.deliverables ?? [];
  const patch = (fields: Partial<StudioFormat>) => edit((c) => updateFormat(c, format.id, fields));
  const headingId = `setup-format-${format.id}`;
  const name = format.name || format.id;

  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <div className={styles.cardHead}>
        <div className={styles.cardHeadText}>
          <h3 id={headingId} className={styles.cardTitle}>
            {name}
          </h3>
          <code className={styles.id} title={t.idHint}>
            {t.idLabel(format.id)}
          </code>
          {problemAt(`${base}.id`) && <span className={styles.problem}>{problemAt(`${base}.id`)}</span>}
        </div>
        <div className={styles.rowActions}>
          <IconButton label={t.moveUp(name)} icon={<ArrowUp size={16} />} disabled={index === 0} onClick={() => edit((c) => moveFormat(c, format.id, index - 1))} />
          <IconButton
            label={t.moveDown(name)}
            icon={<ArrowDown size={16} />}
            disabled={index === total - 1}
            onClick={() => edit((c) => moveFormat(c, format.id, index + 1))}
          />
          <IconButton label={t.remove(name)} icon={<Trash2 size={16} />} onClick={onRemove} />
        </div>
      </div>

      <div className={styles.fields}>
        <Input label={t.formatName} value={format.name} error={problemAt(`${base}.name`)} onChange={(e) => patch({ name: e.target.value })} />
        <Textarea
          label={t.description}
          rows={2}
          value={format.description ?? ''}
          onChange={(e) => patch({ description: e.target.value || undefined })}
        />
      </div>

      <div className={styles.group}>
        <h4 className={styles.sectionTitle}>{t.stages}</h4>
        {problemAt(`${base}.stages`) && <p className={styles.problem}>{problemAt(`${base}.stages`)}</p>}
        <ol className={styles.stageList}>
          {format.stages.map((stage, si) => (
            <StageEditor
              key={stage.id}
              format={format}
              stage={stage}
              index={si}
              path={`${base}.stages[${si}]`}
              playbooks={docs.playbooks}
              problemAt={problemAt}
              onPatch={(fields) => edit((c) => updateStage(c, format.id, stage.id, fields))}
              onMove={(delta) => edit((c) => moveStage(c, format.id, stage.id, si + delta))}
              onRemove={() => onRemoveStage(stage.id)}
            />
          ))}
        </ol>
        <AddItemForm
          label={t.newStageName}
          buttonLabel={t.addStage}
          placeholder={t.newStagePlaceholder(name)}
          onAdd={(stageName) => {
            edit((c) => {
              const f = c.formats.find((x) => x.id === format.id);
              return addStage(c, format.id, { id: newId(stageName, f?.stages.map((s) => s.id) ?? [], 'stage'), name: stageName });
            });
            return undefined;
          }}
        />
      </div>

      <div className={styles.group}>
        <h4 className={styles.sectionTitle}>{t.artifacts}</h4>
        <p className={styles.hint}>{t.artifactsHint}</p>
        {artifacts.length === 0 ? (
          <p className={styles.muted}>{t.noArtifacts}</p>
        ) : (
          <ul className={styles.rows}>
            {artifacts.map((artifact, ai) => {
              const path = `${base}.artifacts[${ai}]`;
              const set = (next: typeof artifact) =>
                edit((c) => setArtifacts(c, format.id, artifacts.map((a, i) => (i === ai ? next : a))));
              return (
                <li key={ai} className={styles.row}>
                  <div className={styles.rowFields}>
                    <Input
                      label={t.artifactFile}
                      value={artifact.file}
                      spellCheck={false}
                      error={problemAt(`${path}.file`)}
                      onChange={(e) => set({ ...artifact, file: e.target.value })}
                    />
                    <Input
                      label={t.artifactTitle}
                      value={artifact.title}
                      error={problemAt(`${path}.title`)}
                      onChange={(e) => set({ ...artifact, title: e.target.value })}
                    />
                    <Select
                      label={t.template}
                      value={artifact.template ?? ''}
                      error={problemAt(`${path}.template`)}
                      options={docOptions(docs.templates, artifact.template, t.none, t.missingDoc)}
                      onChange={(v) => set(withOptional(artifact, 'template', v))}
                    />
                    <Select
                      label={t.stage}
                      value={artifact.stage ?? ''}
                      error={problemAt(`${path}.stage`)}
                      options={[
                        { value: '', label: t.none },
                        ...format.stages.map((s) => ({ value: s.id, label: s.name || s.id })),
                        ...(artifact.stage && !format.stages.some((s) => s.id === artifact.stage)
                          ? [{ value: artifact.stage, label: artifact.stage }]
                          : []),
                      ]}
                      onChange={(v) => set(withOptional(artifact, 'stage', v))}
                    />
                  </div>
                  <IconButton
                    label={t.remove(artifact.file || t.artifactFile)}
                    icon={<X size={16} />}
                    onClick={() => edit((c) => setArtifacts(c, format.id, artifacts.filter((_, i) => i !== ai)))}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <AddItemForm
          label={t.newArtifactFile}
          buttonLabel={t.addArtifact}
          placeholder="script.md"
          onAdd={(file) => {
            edit((c) => setArtifacts(c, format.id, [...artifacts, newArtifact(file)]));
            return undefined;
          }}
        />
      </div>

      <div className={styles.group}>
        <h4 className={styles.sectionTitle}>{t.deliverables}</h4>
        <p className={styles.hint}>{t.deliverablesHint}</p>
        {deliverables.length === 0 ? (
          <p className={styles.muted}>{t.noDeliverables}</p>
        ) : (
          <ul className={styles.rows}>
            {deliverables.map((deliverable, di) => {
              const path = `${base}.deliverables[${di}]`;
              const set = (next: typeof deliverable) =>
                edit((c) => setDeliverables(c, format.id, deliverables.map((d, i) => (i === di ? next : d))));
              return (
                <li key={deliverable.id} className={styles.row}>
                  <div className={styles.rowFields}>
                    <Input
                      label={t.deliverableName}
                      value={deliverable.name}
                      error={problemAt(`${path}.name`) ?? problemAt(`${path}.id`)}
                      hint={t.idLabel(deliverable.id)}
                      onChange={(e) => set({ ...deliverable, name: e.target.value })}
                    />
                    <Input
                      label={t.deliverableSpec}
                      value={deliverable.spec ?? ''}
                      placeholder={t.deliverableSpecPlaceholder}
                      onChange={(e) => set(withOptional(deliverable, 'spec', e.target.value))}
                    />
                  </div>
                  <IconButton
                    label={t.remove(deliverable.name || deliverable.id)}
                    icon={<X size={16} />}
                    onClick={() => edit((c) => setDeliverables(c, format.id, deliverables.filter((_, i) => i !== di)))}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <AddItemForm
          label={t.newDeliverableName}
          buttonLabel={t.addDeliverable}
          onAdd={(deliverableName) => {
            edit((c) =>
              setDeliverables(c, format.id, [
                ...deliverables,
                { id: newId(deliverableName, deliverables.map((d) => d.id), 'deliverable'), name: deliverableName },
              ]),
            );
            return undefined;
          }}
        />
      </div>
    </section>
  );
}
