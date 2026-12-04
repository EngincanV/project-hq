// Studio MCP tools for productions: studio_production_list, studio_production_get (everything needed to continue
// work), studio_production_create (scaffolded from a format and its templates, all files in one queue slot) and
// studio_production_update (plain fields). Deleting a production is a human action in the app.
import {
  addLog,
  checkStudioFile,
  checkedIndexes,
  currentStage,
  docTitle,
  findFormat,
  isDateString,
  isStagePassed,
  listArtifacts,
  mergeProductionText,
  nextAction,
  parseProduction,
  PRODUCTION_FILE,
  PRODUCTION_STATUSES,
  productionDir,
  productionPath,
  productionProgress,
  scaffoldProduction,
  serializeProduction,
  stageState,
  studioConfigPath,
  touchProduction,
  updateProductionFields,
  uniqueStudioName,
  docPath,
} from '../../../shared/studio/index.mjs';
import { ToolError } from '../context.mjs';
import { slugify } from '../model/projects.mjs';
import { dateArg, expectedHashArg, objectSchema, projectArg, READ, WRITE } from './common.mjs';
import { describeNext } from './studio-describe.mjs';
import {
  changeProduction,
  formatBytes,
  invalidNamesLine,
  invalidProductionIds,
  loadProductions,
  loadSets,
  loadStudio,
  must,
  nameArg,
  parseConfigOrThrow,
  productionArg,
  takenProductionFolders,
  unknownProduction,
} from './studio-common.mjs';

const LOG_SHOWN = 20;

/** Throws when a visual or character set id does not exist. */
async function requireSets(ctx, slug, visual, characters) {
  if (visual) {
    const ids = (await loadSets(ctx, slug, 'visual')).map((s) => s.id);
    if (!ids.includes(visual)) throw new ToolError(`No visual set "${visual}". Visual sets: ${ids.join(', ') || '(none; create one with studio_visual_save)'}.`, 'unknown_set');
  }
  if (characters?.length) {
    const ids = (await loadSets(ctx, slug, 'character')).map((s) => s.id);
    const bad = characters.filter((c) => !ids.includes(c));
    if (bad.length) throw new ToolError(`No character set ${bad.map((b) => `"${b}"`).join(', ')}. Character sets: ${ids.join(', ') || '(none; create one with studio_character_save)'}.`, 'unknown_set');
  }
}

/**
 * Everything about one production, as data.
 * @param {import('../context.mjs').ToolContext} ctx @param {string} slug @param {string} id
 */
export async function buildProductionView(ctx, slug, id) {
  const { config } = await loadStudio(ctx, slug);
  const file = await ctx.readText(productionPath(slug, id));
  if (!file) throw await unknownProduction(ctx, slug, id);
  const p = parseProduction(file.text);
  if (!p) throw new ToolError(`${productionPath(slug, id)} is not a JSON object; ask the user to fix it.`, 'invalid_production');
  const format = findFormat(config, p.format);
  const cur = currentStage(p, format);
  const stages = (format?.stages ?? []).map((s) => {
    const progress = p.stages?.[s.id];
    const ticked = new Set(checkedIndexes(p, s));
    return {
      id: s.id,
      name: s.name,
      gate: s.gate === true,
      ...(s.playbook ? { playbook: s.playbook } : {}),
      state: stageState(p, s.id),
      passed: isStagePassed(p, s),
      current: s.id === cur?.id,
      ...(progress?.note ? { note: progress.note } : {}),
      ...(progress?.approvedAt ? { approvedAt: progress.approvedAt } : {}),
      checklist: (s.checklist ?? []).map((text, index) => ({ index, text, done: ticked.has(index) })),
    };
  });
  const folder = productionDir(slug, id);
  const files = (await ctx.list(folder)).map((f) => f.slice(folder.length + 1)).filter((f) => f !== PRODUCTION_FILE);
  const specs = listArtifacts(format, files);
  const artifacts = [];
  for (const f of files) {
    const rel = `${folder}/${f}`;
    const bytes = (await ctx.fs.size(rel)) ?? 0;
    const check = checkStudioFile(f, 0);
    const spec = specs.find((a) => a.file === f);
    let hash;
    let title = spec?.title;
    if (check.ok && check.type === 'text' && bytes <= 1024 * 1024) {
      const t = await ctx.readText(rel);
      hash = t?.hash;
      if (!title && f.endsWith('.md') && t) title = docTitle(t.text, f);
    }
    artifacts.push({ file: f, ...(title ? { title } : {}), ...(spec?.stage ? { stage: spec.stage } : {}), kind: check.ok ? check.type : 'other', bytes, ...(hash ? { hash } : {}) });
  }
  const missingArtifacts = specs.filter((a) => !a.exists).map((a) => a.file);
  const deliverables = (format?.deliverables ?? []).map((d) => ({ ...d, ...(p.deliverables?.[d.id] ?? {}) }));
  const na = nextAction(p, format);
  return {
    project: slug,
    id,
    hash: file.hash,
    meta: { title: p.title, format: p.format, status: p.status, stage: p.stage, created: p.created, updated: p.updated, due: p.due, published: p.published, summary: p.summary, visual: p.visual, characters: p.characters, links: p.links },
    format: format ? { id: format.id, name: format.name, description: format.description } : null,
    stages,
    nextAction: na,
    next: describeNext(na),
    progress: productionProgress(p, format),
    playbook: na.playbook ? { name: na.playbook, read: `studio_doc_read {kind: "playbook", name: "${na.playbook}"}` } : null,
    artifacts,
    missingArtifacts,
    deliverables,
    assets: p.assets ?? [],
    log: (p.log ?? []).slice(-LOG_SHOWN),
    logTotal: p.log?.length ?? 0,
  };
}

/**
 * A production without its log (the log can hold 200 entries): the last LOG_SHOWN entries and the total instead.
 * @param {import('../../../shared/studio/types.mjs').Production} p
 */
export function compactProduction(p) {
  const { log, ...rest } = p;
  return { ...rest, logTail: (log ?? []).slice(-5), logTotal: log?.length ?? 0 };
}

/** The production view as text. @param {Awaited<ReturnType<typeof buildProductionView>>} v */
export function productionViewText(v) {
  const m = v.meta;
  const out = [`# ${m.title} (${v.id}), ${v.format ? `format ${v.format.id} "${v.format.name}"` : `UNKNOWN format "${m.format}"`}, status ${m.status} (hash ${v.hash})`];
  const facts = [m.summary && `summary: ${m.summary}`, m.due && `due ${m.due}`, m.published && `published ${m.published}`, m.visual && `visual set: ${m.visual}`, m.characters?.length && `characters: ${m.characters.join(', ')}`].filter(Boolean);
  if (facts.length) out.push(facts.join('; '));
  out.push('', `Next: ${v.next}`);
  if (v.playbook) out.push(`Playbook for this stage: "${v.playbook.name}" (read it: ${v.playbook.read}).`);
  out.push('', `## Stages (${v.progress.passed}/${v.progress.total} passed, checks ${v.progress.checks.done}/${v.progress.checks.total})`);
  for (const s of v.stages) {
    out.push(`${s.current ? '>' : '-'} ${s.id} "${s.name}": ${s.state}${s.gate ? ' [GATE]' : ''}${s.playbook ? ` [playbook ${s.playbook}]` : ''}${s.note ? ` note: ${s.note}` : ''}`);
    for (const c of s.checklist) out.push(`    [${c.done ? 'x' : ' '}] ${c.index}: ${c.text}`);
  }
  out.push('', '## Files (read with studio_artifact_read)');
  if (!v.artifacts.length) out.push('(none)');
  for (const a of v.artifacts) out.push(`- ${a.file}${a.title ? ` "${a.title}"` : ''}${a.stage ? ` (stage ${a.stage})` : ''}: ${formatBytes(a.bytes)}`);
  if (v.missingArtifacts.length) out.push(`missing artefacts: ${v.missingArtifacts.join(', ')}`);
  if (v.deliverables.length) {
    out.push('', '## Deliverables');
    for (const d of v.deliverables) out.push(`- ${d.id} "${d.name}"${d.spec ? ` (${d.spec})` : ''}: ${d.done ? 'done' : 'open'}${d.url ? ` ${d.url}` : ''}${d.note ? ` note: ${d.note}` : ''}`);
  }
  if (v.assets.length) {
    out.push('', '## Asset links (files kept outside the repo)');
    for (const a of v.assets) out.push(`- ${a.id} [${a.kind}] ${a.label}: ${a.uri}${a.size ? ` (${a.size})` : ''}`);
  }
  if (m.links?.length) out.push('', '## Links', ...m.links.map((l) => `- ${l.label}: ${l.url}`));
  if (v.log.length) {
    out.push('', `## Log (last ${v.log.length} of ${v.logTotal})`);
    for (const l of v.log) out.push(`- ${l.at.slice(0, 16).replace('T', ' ')} ${l.by}: ${l.text}`);
  }
  return out.join('\n');
}

const STATUS_FILTER = ['in_progress', 'active', 'paused', 'done', 'archived', 'all'];

/** @type {import('../registry.mjs').ToolDef[]} */
export const studioProductionTools = [
  {
    name: 'studio_production_list',
    title: 'List productions',
    description: 'Lists the productions of a Studio (one piece of content each: a video, an article...) with id, title, format, status, current stage and its state, next action, due date and progress. Default: the ones in progress (active and paused). Open one with studio_production_get.',
    inputSchema: objectSchema(
      { project: projectArg, status: { type: 'string', enum: STATUS_FILTER, description: 'Default "in_progress" (active and paused).' }, format: nameArg('Only this format id') },
      ['project'],
    ),
    annotations: READ,
    async handler({ project, status = 'in_progress', format }, ctx) {
      await ctx.requireProject(project);
      const { config } = await loadStudio(ctx, project);
      const all = await loadProductions(ctx, project);
      const list = all
        .filter(({ production: p }) => (status === 'all' ? true : status === 'in_progress' ? p.status === 'active' || p.status === 'paused' : p.status === status) && (!format || p.format === format))
        .map(({ id, production: p }) => {
          const f = findFormat(config, p.format);
          const na = nextAction(p, f);
          const stage = currentStage(p, f);
          return { id, title: p.title, format: p.format, status: p.status, stage: stage?.id ?? p.stage, stageName: stage?.name, state: stage ? stageState(p, stage.id) : undefined, ...(p.due ? { due: p.due } : {}), updated: p.updated, progress: productionProgress(p, f), nextAction: na.kind, waitingForHuman: na.waitingForHuman, next: describeNext(na) };
        })
        .sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? ''));
      const invalid = await invalidProductionIds(ctx, project);
      const text =
        (list.length
          ? list.map((p) => `- ${p.id} "${p.title}" (${p.format}, ${p.status}, stage ${p.stage}: ${p.state ?? '?'}${p.due ? `, due ${p.due}` : ''}): ${p.next}`).join('\n')
          : `No productions match (${all.length} in total). Create one with studio_production_create.`) + invalidNamesLine('productions', invalid);
      return { text, data: { project, productions: list, total: all.length, invalidNames: invalid } };
    },
  },
  {
    name: 'studio_production_get',
    title: 'Get a production',
    description: 'Returns everything needed to continue a production: its fields and hash, its format, every stage with state, gate, playbook, note and checklist (with ticks and indexes), the next action (what to do now, and whether it waits for the user), the playbook to read for the current stage, the files in its folder (artefacts with title, size and hash), the deliverables, the asset links and the last 20 log entries. Read the playbook it names before working on the stage.',
    inputSchema: objectSchema({ project: projectArg, production: productionArg }, ['project', 'production']),
    annotations: READ,
    async handler({ project, production }, ctx) {
      await ctx.requireProject(project);
      const view = await buildProductionView(ctx, project, production);
      return { text: productionViewText(view), data: view };
    },
  },
  {
    name: 'studio_production_create',
    title: 'Create a production',
    description: 'Starts a new production of a format: creates productions/<id>/production.json (status active, every stage todo, current stage = the first one) and one file per artefact of the format, filled from its template ({{title}}, {{date}}, {{format}}, {{slug}} replaced). The id is derived from the title unless you give one. Confirm the topic and format with the user first. Then call studio_production_get and start the first stage with studio_stage_update.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        format: nameArg('Format id', 'One of the formats in studio_overview.'),
        title: { type: 'string', minLength: 1, maxLength: 200 },
        summary: { type: 'string', maxLength: 1000, description: 'One or two lines: topic and angle.' },
        due: { ...dateArg, description: 'Target publish date, YYYY-MM-DD.' },
        visual: nameArg('Visual set id'),
        characters: { type: 'array', maxItems: 20, items: nameArg('Character set id') },
        id: nameArg('Production id (folder name)', 'Default: derived from the title.'),
      },
      ['project', 'format', 'title'],
    ),
    annotations: WRITE,
    async handler(args, ctx) {
      const { project } = args;
      await ctx.requireProject(project);
      const { config } = await loadStudio(ctx, project);
      const format = findFormat(config, args.format);
      if (!format) throw new ToolError(`No format "${args.format}". Formats: ${config.formats.map((f) => f.id).join(', ')}.`, 'unknown_format');
      if (args.due && !isDateString(args.due)) throw new ToolError(`due "${args.due}" is not a valid date.`, 'invalid_date');
      await requireSets(ctx, project, args.visual, args.characters);
      // any folder counts as taken (also one without production.json, and case variants on case-insensitive disks)
      const taken = await takenProductionFolders(ctx, project);
      if (args.id && taken.includes(args.id)) throw new ToolError(`A production folder "${args.id}" already exists. Pick another id or leave it out.`, 'exists');
      const id = args.id ?? uniqueStudioName(slugify(args.title), taken, 'production');
      /** @type {Record<string, string>} */
      const templates = {};
      for (const a of format.artifacts ?? []) {
        if (!a.template || a.template in templates) continue;
        const t = await ctx.readText(docPath(project, 'template', a.template));
        if (t) templates[a.template] = t.text;
      }
      const scaffold = must(scaffoldProduction({ config, formatId: format.id, title: args.title, id, today: ctx.today(), templates, summary: args.summary, due: args.due }));
      if (!scaffold.ok) throw new ToolError('unreachable');
      let p = scaffold.production;
      if (args.visual || args.characters?.length) {
        const r = must(updateProductionFields(p, { visual: args.visual, characters: args.characters }, { today: ctx.today() }));
        if (r.ok) p = r.production;
      }
      const logged = addLog(p, { by: 'agent', text: `Created by agent (format ${format.id}).`, now: ctx.now() });
      if (logged.ok) p = touchProduction(logged.production, ctx.today());
      const files = Object.fromEntries(Object.entries({ ...scaffold.files, [PRODUCTION_FILE]: serializeProduction(p) }).map(([f, t]) => [productionDir(project, id, f), t]));
      const prodRel = productionPath(project, id);
      await ctx.updateTexts([...Object.keys(files), studioConfigPath(project)], (cur) => {
        parseConfigOrThrow(cur[studioConfigPath(project)], project);
        if (cur[prodRel] !== null) throw new ToolError(`A production "${id}" already exists.`, 'exists');
        /** @type {Record<string, string>} */
        const out = {};
        for (const [rel, text] of Object.entries(files)) if (cur[rel] === null || rel === prodRel) out[rel] = rel === prodRel ? mergeProductionText(null, p) : text;
        return out;
      });
      const view = await buildProductionView(ctx, project, id);
      return {
        text: `Created production ${id} "${p.title}" (format ${format.id}) with ${Object.keys(files).map((f) => f.slice(productionDir(project, id).length + 1)).join(', ')}.\n\n${productionViewText(view)}`,
        data: { ...view, created: true, files: Object.keys(files) },
      };
    },
  },
  {
    name: 'studio_production_update',
    title: 'Update a production',
    description: `Changes plain fields of a production: title, summary, status (${PRODUCTION_STATUSES.join(', ')}), due, published, visual set, character sets, links. Pass only what changes; null clears an optional field; \`links\` replaces the whole list. Stage changes go through studio_stage_update. Setting status "done" is refused while a gated stage is not approved. Logged as an agent change.`,
    inputSchema: objectSchema(
      {
        project: projectArg,
        production: productionArg,
        title: { type: 'string', minLength: 1, maxLength: 200 },
        summary: { type: ['string', 'null'], maxLength: 1000 },
        status: { type: 'string', enum: [...PRODUCTION_STATUSES] },
        due: { type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        published: { type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        visual: { type: ['string', 'null'], pattern: '^[a-z0-9][a-z0-9-]{0,59}$' },
        characters: { type: ['array', 'null'], maxItems: 20, items: nameArg('Character set id') },
        links: { type: ['array', 'null'], maxItems: 50, items: objectSchema({ label: { type: 'string', maxLength: 200 }, url: { type: 'string', minLength: 1, maxLength: 2048 } }, ['url']) },
        expected_hash: expectedHashArg,
      },
      ['project', 'production'],
    ),
    annotations: WRITE,
    async handler(args, ctx) {
      const { project, production } = args;
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      await requireSets(ctx, project, args.visual, args.characters);
      const keys = ['title', 'summary', 'status', 'due', 'published', 'visual', 'characters', 'links'].filter((k) => args[k] !== undefined);
      if (!keys.length) throw new ToolError('Nothing to change: pass at least one field.', 'invalid_argument');
      const patch = Object.fromEntries(keys.map((k) => [k, args[k]]));
      const r = await changeProduction(
        ctx,
        project,
        production,
        (p, format) => {
          // the shared op refuses status "done" while a gated stage is open (gate_pending), for anyone
          const result = must(updateProductionFields(p, patch, { today: ctx.today(), format }), p);
          return { production: result.ok ? result.production : p, log: `Updated ${keys.join(', ')}.` };
        },
        { expectedHashes: { [productionPath(project, production)]: args.expected_hash } },
      );
      return { text: `Updated ${production} (${keys.join(', ')}). New hash: ${r.hash}`, data: { project, id: production, production: compactProduction(r.production), hash: r.hash } };
    },
  },
];
