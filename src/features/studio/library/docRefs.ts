// Where studio.json refers to a doc: context docs in `pinned`, playbooks in `stages[].playbook`, templates in
// `artifacts[].template`. Renaming a doc moves these references with it; deleting a doc that is in use is refused
// until the references are removed (the same rule as the MCP tool studio_doc_delete). Pure.
import type { StudioConfig } from '../model';
import type { FolderDocKind } from './docs';

export type DocUse =
  | { kind: 'pinned' }
  | { kind: 'stage'; format: string; stage: string }
  | { kind: 'artifact'; format: string; file: string };

/** Every place in `config` that refers to the doc `name` of `kind`, in file order. */
export function docUsage(config: StudioConfig | null | undefined, kind: FolderDocKind, name: string): DocUse[] {
  if (!config) return [];
  const uses: DocUse[] = [];
  if (kind === 'context' && (config.pinned ?? []).includes(name)) uses.push({ kind: 'pinned' });
  for (const format of config.formats) {
    const formatName = format.name || format.id;
    if (kind === 'playbook') {
      for (const stage of format.stages) if (stage.playbook === name) uses.push({ kind: 'stage', format: formatName, stage: stage.name || stage.id });
    }
    if (kind === 'template') {
      for (const artifact of format.artifacts ?? []) if (artifact.template === name) uses.push({ kind: 'artifact', format: formatName, file: artifact.file });
    }
  }
  return uses;
}

/**
 * `config` with every reference to `from` replaced: by `to` (a rename), or removed when `to` is null (the user chose
 * to delete a doc that is in use). Unchanged parts keep their identity and unknown keys.
 */
export function replaceDocRefs(config: StudioConfig, kind: FolderDocKind, from: string, to: string | null): StudioConfig {
  if (kind === 'context') {
    if (!(config.pinned ?? []).includes(from)) return config;
    const pinned = to === null ? (config.pinned ?? []).filter((n) => n !== from) : (config.pinned ?? []).map((n) => (n === from ? to : n));
    // A rename onto a name that is already pinned would list it twice.
    const unique = [...new Set(pinned)];
    const { pinned: _old, ...rest } = config;
    return unique.length > 0 ? { ...rest, pinned: unique } : rest;
  }
  let changed = false;
  const formats = config.formats.map((format) => {
    if (kind === 'playbook') {
      if (!format.stages.some((s) => s.playbook === from)) return format;
      changed = true;
      return {
        ...format,
        stages: format.stages.map((stage) => {
          if (stage.playbook !== from) return stage;
          const copy = { ...stage };
          if (to === null) delete copy.playbook;
          else copy.playbook = to;
          return copy;
        }),
      };
    }
    if (!(format.artifacts ?? []).some((a) => a.template === from)) return format;
    changed = true;
    return {
      ...format,
      artifacts: (format.artifacts ?? []).map((artifact) => {
        if (artifact.template !== from) return artifact;
        const copy = { ...artifact };
        if (to === null) delete copy.template;
        else copy.template = to;
        return copy;
      }),
    };
  });
  return changed ? { ...config, formats } : config;
}
