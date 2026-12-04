// Studio MCP tools that create and configure a Studio: studio_setup (a starter kit; never overwrites a file and
// turns on modules.studio in project.json) and studio_config_update (formats and pinned docs of studio.json,
// validated by the shared model and refused while existing productions use a removed format or stage). Agents may
// extend the pipeline but never weaken a gate (shared weakensGates, D1), and cannot change `pinned` while the
// guidance is locked (D4); `agentGuidance` itself is never changeable here (the schema has no such key).
import {
  buildKit,
  KIT_IDS,
  listKits,
  mergeStudioConfigText,
  parseProduction,
  productionsDir,
  isGuidanceLocked,
  setPinned,
  studioConfigPath,
  studioDir,
  validateStudioConfig,
  weakensGates,
} from '../../../shared/studio/index.mjs';
import { ToolError } from '../context.mjs';
import { mergeProjectJson, projectPath } from '../model/projects.mjs';
import { expectedHashArg, objectSchema, projectArg, WRITE, WRITE_IDEMPOTENT } from './common.mjs';
import { guidanceLocked, loadStudio, nameArg, parseConfigOrThrow, STUDIO_NAME } from './studio-common.mjs';

const name = (max = 120) => ({ type: 'string', minLength: 1, maxLength: max });
const optText = { type: 'string', maxLength: 2000 };

const stageSchema = objectSchema(
  {
    id: nameArg('Stage id'),
    name: name(),
    description: optText,
    gate: { type: 'boolean', description: 'true = the user must approve this stage before any later stage can start.' },
    playbook: { type: 'string', pattern: STUDIO_NAME, description: 'Name of a doc in playbooks/.' },
    checklist: { type: 'array', maxItems: 50, items: name(300) },
  },
  ['id', 'name'],
);
const formatSchema = objectSchema(
  {
    id: nameArg('Format id'),
    name: name(),
    description: optText,
    stages: { type: 'array', minItems: 1, maxItems: 40, items: stageSchema },
    artifacts: {
      type: 'array',
      maxItems: 40,
      items: objectSchema(
        {
          file: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$', description: 'Text file name, e.g. "script.md".' },
          title: name(),
          template: { type: 'string', pattern: STUDIO_NAME, description: 'Name of a doc in templates/.' },
          stage: { type: 'string', pattern: STUDIO_NAME, description: 'Id of the stage the artefact belongs to.' },
        },
        ['file', 'title'],
      ),
    },
    deliverables: {
      type: 'array',
      maxItems: 40,
      items: objectSchema({ id: nameArg('Deliverable id'), name: name(), spec: { type: 'string', maxLength: 200, description: 'e.g. "16:9".' } }, ['id', 'name']),
    },
  },
  ['id', 'name', 'stages'],
);

const STAGE_KEYS = ['id', 'name', 'description', 'gate', 'playbook', 'checklist'];
const FORMAT_KEYS = ['id', 'name', 'description', 'stages', 'artifacts', 'deliverables'];

/** Keys of `old` that the tool does not manage (so a full replacement keeps hand-added keys). */
function unknownKeys(old, known) {
  const out = {};
  if (old) for (const [k, v] of Object.entries(old)) if (!known.includes(k)) out[k] = v;
  return out;
}

/** The new formats, carrying unknown keys of formats and stages with the same id over from the current config. */
function mergeFormats(current, given) {
  return given.map((f) => {
    const old = current.formats.find((x) => x.id === f.id);
    const stages = f.stages.map((s) => ({ ...unknownKeys(old?.stages.find((x) => x.id === s.id), STAGE_KEYS), ...s }));
    return { ...unknownKeys(old, FORMAT_KEYS), ...f, stages };
  });
}

/** Problems caused by removing formats or stages that productions use. */
async function inUseProblems(ctx, slug, formats) {
  const dir = productionsDir(slug);
  const problems = [];
  for (const path of await ctx.list(dir)) {
    const m = new RegExp(`^${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/([^/]+)/production\\.json$`).exec(path);
    if (!m) continue;
    const file = await ctx.readText(path);
    const p = file && parseProduction(file.text);
    if (!p) continue;
    const format = formats.find((f) => f.id === p.format);
    if (!format) {
      problems.push(`production "${m[1]}" uses format "${p.format}"`);
      continue;
    }
    const used = new Set(Object.entries(p.stages ?? {}).filter(([, s]) => s.state !== 'todo').map(([id]) => id));
    if (p.stage) used.add(p.stage);
    for (const id of used) if (!format.stages.some((s) => s.id === id)) problems.push(`production "${m[1]}" uses stage "${p.format}/${id}"`);
  }
  return problems;
}

/** @type {import('../registry.mjs').ToolDef[]} */
export const studioConfigTools = [
  {
    name: 'studio_setup',
    title: 'Set up Studio',
    description: `Sets up Studio in a project from a starter kit: studio.json (formats with stages, gates, checklists, artefacts, deliverables), instructions.md, context docs, playbooks, templates and an empty lessons.json, and turns on the Studio tab (modules.studio in project.json). Kits: ${listKits('en').map((k) => `${k.id} = ${k.description}`).join('; ')}. Never overwrites a file; if Studio already exists it changes nothing. Afterwards call studio_overview, and help the user replace the bracketed hints in the docs with their own.`,
    inputSchema: objectSchema(
      {
        project: projectArg,
        kit: { type: 'string', enum: [...KIT_IDS], description: 'Starter kit id.' },
        lang: { type: 'string', enum: ['en', 'tr'], description: 'Language of the starter text. Default "en".' },
      },
      ['project', 'kit'],
    ),
    annotations: WRITE_IDEMPOTENT,
    async handler({ project, kit, lang = 'en' }, ctx) {
      await ctx.requireProject(project);
      const cfgRel = studioConfigPath(project);
      if (await ctx.readText(cfgRel)) {
        return { text: `Studio is already set up in ${project}; nothing changed. Call studio_overview.`, data: { project, alreadySetUp: true, created: [], skipped: [] } };
      }
      const built = buildKit(kit, lang);
      if (!built) throw new ToolError(`Unknown kit "${kit}". Kits: ${KIT_IDS.join(', ')}.`, 'unknown_kit');
      const files = Object.fromEntries(Object.entries(built.files).map(([rel, text]) => [studioDir(project, rel), text]));
      const projRel = projectPath(project, 'project.json');
      const created = [];
      const skipped = [];
      let already = false;
      await ctx.updateTexts([...Object.keys(files), projRel], (cur) => {
        if (cur[cfgRel] !== null) {
          already = true;
          return {};
        }
        /** @type {Record<string, string>} */
        const out = {};
        for (const [rel, text] of Object.entries(files)) {
          if (cur[rel] === null) {
            out[rel] = text;
            created.push(rel);
          } else skipped.push(rel);
        }
        const meta = JSON.parse(/** @type {string} */ (cur[projRel]));
        const modules = meta.modules && typeof meta.modules === 'object' ? meta.modules : {};
        if (modules.studio !== true) out[projRel] = mergeProjectJson(cur[projRel], { modules: { ...modules, studio: true } });
        return out;
      });
      if (already) return { text: `Studio is already set up in ${project}; nothing changed. Call studio_overview.`, data: { project, alreadySetUp: true, created: [], skipped: [] } };
      return {
        text: `Set up Studio in ${project} from the "${kit}" kit (${lang}): created ${created.length} files${skipped.length ? `, kept ${skipped.length} existing files (${skipped.join(', ')})` : ''}; the Studio tab is on. Next: call studio_overview, then help the user fill in the bracketed hints in instructions.md and the context docs.`,
        data: { project, kit, lang, alreadySetUp: false, created, skipped },
      };
    },
  },
  {
    name: 'studio_config_update',
    title: 'Update the Studio config',
    description:
      'Changes studio.json: `formats` replaces the whole list of formats (each with ordered stages: id, name, description, gate, playbook, checklist; artefacts: file, title, template, stage; deliverables: id, name, spec), and/or `pinned` sets the context docs read first, in order (later wins on conflict). Read the current config first (studio_overview returns it with configHash) and send it back changed. Keys you do not send are cleared, except keys this tool does not know, which are kept. Refused with the list of problems when the config is invalid, or when a format or stage that existing productions use would be removed. You may add formats, stages and gates, but never weaken a gate: in an existing format a gated stage must stay, stay gated and keep its place, and existing stages of a format with a gate stay; only the user changes that, in Project HQ (Studio > Setup). `pinned` cannot change while the user keeps instructions and pinned context locked. Only change the pipeline when the user asked for it.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        formats: { type: 'array', minItems: 1, maxItems: 20, items: formatSchema },
        pinned: { type: 'array', maxItems: 30, items: { type: 'string', pattern: STUDIO_NAME }, description: 'Context doc names, in reading order.' },
        expected_hash: expectedHashArg,
      },
      ['project'],
    ),
    annotations: { ...WRITE, idempotentHint: true },
    async handler({ project, formats, pinned, expected_hash }, ctx) {
      await ctx.requireProject(project);
      if (!formats && !pinned) throw new ToolError('Give `formats` and/or `pinned`.', 'invalid_argument');
      await loadStudio(ctx, project);
      const rel = studioConfigPath(project);
      let next = /** @type {any} */ (null);
      const r = await ctx.updateText(
        rel,
        async (current) => {
          const config = parseConfigOrThrow(current, project);
          next = config;
          if (formats) next = { ...next, formats: mergeFormats(config, formats) };
          if (pinned) {
            next = setPinned(next, pinned);
            const same = JSON.stringify(next.pinned ?? []) === JSON.stringify(config.pinned ?? []);
            if (!same && isGuidanceLocked(config)) throw guidanceLocked('The pinned list');
          }
          const problems = validateStudioConfig(next);
          const weakened = weakensGates(config, next);
          if (weakened.length) {
            const also = problems.length ? ` Also: ${problems.map((p) => `${p.path}: ${p.message}`).join(' ')}` : '';
            throw new ToolError(`studio.json was not changed: ${weakened.map((w) => w.message).join(' ')} You may add stages and gates; ask the user to make this change themselves.${also}`, 'weakens_gate');
          }
          if (problems.length) throw new ToolError(`studio.json was not changed: ${problems.map((p) => `${p.path}: ${p.message}`).join(' ')}`, 'invalid_config');
          const used = await inUseProblems(ctx, project, next.formats);
          if (used.length) throw new ToolError(`studio.json was not changed: existing productions still use what you removed (${used.join('; ')}). Keep those formats and stages, or ask the user to move or archive the productions first.`, 'in_use');
          return mergeStudioConfigText(current, next);
        },
        { expectedHash: expected_hash, mustExist: true },
      );
      const missingDocs = [];
      for (const n of next.pinned ?? []) if (!(await ctx.readText(studioDir(project, `context/${n}.md`)))) missingDocs.push(`context/${n}`);
      return {
        text: `${r.changed ? 'Updated' : 'Unchanged:'} ${rel} (hash ${r.hash}): ${next.formats.length} formats, pinned: ${(next.pinned ?? []).join(', ') || 'none'}.${missingDocs.length ? ` Pinned docs that do not exist yet: ${missingDocs.join(', ')}.` : ''}`,
        data: { project, config: next, hash: r.hash, changed: r.changed, missingPinned: missingDocs },
      };
    },
  },
];
