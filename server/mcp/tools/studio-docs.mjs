// Studio MCP tools for Markdown docs and lessons: studio_doc_list, studio_doc_read, studio_doc_write,
// studio_doc_delete (instructions.md, context/, playbooks/, templates/), studio_lesson_list and
// studio_lesson_propose. Lessons from agents are always `proposed`; accepting, retiring and deleting lessons is a
// human action in the app, so there is no tool for it.
import {
  docDir,
  docPath,
  docTitle,
  emptyLessons,
  isGuidanceLocked,
  isStudioName,
  lessonsPath,
  LESSON_STATUSES,
  mergeLessonsText,
  parseLessons,
  proposeLesson,
  studioConfigPath,
  trimTrailingNewlines,
  uniqueStudioName,
} from '../../../shared/studio/index.mjs';
import { ToolError } from '../context.mjs';
import { slugify } from '../model/projects.mjs';
import { DESTRUCTIVE, expectedHashArg, objectSchema, projectArg, READ, WRITE } from './common.mjs';
import { guidanceLocked, loadStudio, must, nameArg, parseConfigOrThrow, productionArg } from './studio-common.mjs';

const KIND_TEXT = 'instructions = the single instructions.md; context = knowledge docs; playbook = step-by-step procedures for a stage or task; template = artefact skeletons copied into new productions ({{title}}, {{date}}, {{format}}, {{slug}}).';
const kindArg = { type: 'string', enum: ['instructions', 'context', 'playbook', 'template'], description: `Doc kind. ${KIND_TEXT}` };
const folderKindArg = { type: 'string', enum: ['context', 'playbook', 'template'], description: 'Doc kind: context, playbook or template.' };
const docNameArg = nameArg('Doc name without ".md"', 'Not used for kind "instructions".');

/**
 * Every doc of a studio: instructions plus the docs of each folder kind, with title and size. With `invalid`, also
 * the `.md` files whose name breaks the slug rule (flagged `invalidName: true`, no text): the tools cannot open them,
 * but they are listed so they never go unseen (D13).
 * @param {import('../context.mjs').ToolContext} ctx @param {string} slug
 * @param {{ withText?: boolean, texts?: (kind: string, name: string) => boolean, invalid?: boolean }} [opts]
 *   `texts` limits which docs' text is read (default: all when withText)
 */
export async function listDocs(ctx, slug, opts = {}) {
  const out = [];
  const ins = await ctx.readText(docPath(slug, 'instructions'));
  if (ins) out.push(docEntry('instructions', 'instructions', docPath(slug, 'instructions'), ins, { withText: opts.withText && (!opts.texts || opts.texts('instructions', 'instructions')) }));
  for (const kind of /** @type {const} */ (['context', 'playbook', 'template'])) {
    const dir = docDir(slug, kind);
    for (const path of await ctx.list(dir)) {
      const rest = path.slice(dir.length + 1);
      if (rest.includes('/') || !rest.endsWith('.md')) continue;
      const name = rest.slice(0, -3);
      if (!isStudioName(name)) {
        if (opts.invalid) out.push({ kind, name, path, title: name, bytes: (await ctx.fs.size(path)) ?? 0, invalidName: true });
        continue;
      }
      const file = await ctx.readText(path);
      if (file) out.push(docEntry(kind, name, path, file, { withText: opts.withText && (!opts.texts || opts.texts(kind, name)) }));
    }
  }
  return out;
}

function docEntry(kind, name, path, file, opts) {
  return {
    kind,
    name,
    path,
    title: docTitle(file.text, name),
    bytes: Buffer.byteLength(file.text),
    hash: file.hash,
    ...(opts.withText ? { text: file.text } : {}),
  };
}

/** @param {string} kind @param {string | undefined} name */
function requireName(kind, name) {
  if (kind === 'instructions') return 'instructions';
  if (!name) throw new ToolError(`Give the doc \`name\` for kind "${kind}".`, 'invalid_argument');
  return name;
}

/** Parsed lessons.json (an empty file when missing). */
export async function loadLessons(ctx, slug) {
  const file = await ctx.readText(lessonsPath(slug));
  return { lessons: (file && parseLessons(file.text)) || emptyLessons(), hash: file?.hash ?? null };
}

/** @type {import('../registry.mjs').ToolDef[]} */
export const studioDocTools = [
  {
    name: 'studio_doc_list',
    title: 'List Studio docs',
    description: `Lists the Markdown docs of a project's Studio with kind, name, title and size, marking pinned context docs (pinned docs are read first, in order; later ones win on conflict). ${KIND_TEXT} Read one with studio_doc_read.`,
    inputSchema: objectSchema({ project: projectArg, kind: kindArg }, ['project']),
    annotations: READ,
    async handler({ project, kind }, ctx) {
      await ctx.requireProject(project);
      const { config } = await loadStudio(ctx, project);
      const pinned = config.pinned ?? [];
      const docs = (await listDocs(ctx, project, { invalid: true }))
        .filter((d) => !kind || d.kind === kind)
        .map((d) => ({ ...d, ...(d.kind === 'context' && pinned.includes(d.name) ? { pinned: pinned.indexOf(d.name) + 1 } : {}) }));
      const text = docs.length
        ? docs
            .map((d) =>
              d.invalidName
                ? `- ${d.kind}/${d.name}: INVALID NAME (${d.bytes} B): the tools cannot open it; names use lower-case letters, digits and dashes. Ask the user to rename ${d.path}.`
                : `- ${d.kind}/${d.name}: ${d.title} (${d.bytes} B)${d.pinned ? ` [pinned #${d.pinned}]` : ''}`,
            )
            .join('\n')
        : `No ${kind ?? ''} docs yet in ${project}. Create one with studio_doc_write.`;
      return { text, data: { project, docs, pinned } };
    },
  },
  {
    name: 'studio_doc_read',
    title: 'Read a Studio doc',
    description: 'Returns the full Markdown text of a Studio doc (instructions, a context doc, a playbook or a template), its title and its hash (pass the hash as expected_hash when you change it). Read the playbook of a stage before working on that stage.',
    inputSchema: objectSchema({ project: projectArg, kind: kindArg, name: docNameArg }, ['project', 'kind']),
    annotations: READ,
    async handler({ project, kind, name }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      const docName = requireName(kind, name);
      const path = docPath(project, kind, docName);
      const file = await ctx.readText(path);
      if (!file) {
        const known = (await listDocs(ctx, project)).filter((d) => d.kind === kind).map((d) => d.name);
        throw new ToolError(`No ${kind} doc "${docName}" in ${project}. ${kind === 'instructions' ? 'Write it with studio_doc_write.' : `Existing: ${known.join(', ') || '(none)'}.`}`, 'not_found');
      }
      return {
        text: `${path} (hash ${file.hash})\n\n${file.text}`,
        data: { project, kind, name: docName, path, title: docTitle(file.text, docName), text: file.text, hash: file.hash },
      };
    },
  },
  {
    name: 'studio_doc_write',
    title: 'Write a Studio doc',
    description: `Creates or changes a Studio doc. ${KIND_TEXT} Without \`name\` (folder kinds), a new doc is created with a name derived from \`title\`. mode "replace" (default) writes the whole text, "create" refuses to overwrite, "append" adds to the end. Text only, at most 1 MB, no secrets. Pass expected_hash from studio_doc_read when replacing. Keep tool-specific procedures in playbooks and lasting rules learned from feedback in lessons (studio_lesson_propose), not in the instructions. instructions.md and the pinned context docs are locked unless the user allowed edits in Project HQ (Studio > Setup); while locked, propose a lesson or tell the user what to change.`,
    inputSchema: objectSchema(
      {
        project: projectArg,
        kind: kindArg,
        name: docNameArg,
        title: { type: 'string', minLength: 1, maxLength: 200, description: 'Title; added as the "# " heading when the text has none, and used to name a new doc.' },
        text: { type: 'string', maxLength: 1048576, description: 'Markdown text.' },
        mode: { type: 'string', enum: ['replace', 'create', 'append'], description: 'Default "replace".' },
        expected_hash: expectedHashArg,
      },
      ['project', 'kind', 'text'],
    ),
    annotations: WRITE,
    async handler(args, ctx) {
      const { project, kind } = args;
      await ctx.requireProject(project);
      const { config } = await loadStudio(ctx, project);
      const mode = args.mode ?? 'replace';
      let text = args.text;
      if (args.title && !/^#[ \t]+\S/m.test(text) && mode !== 'append') text = `# ${args.title.trim()}\n\n${text.replace(/^\n+/, '')}`;
      let name = kind === 'instructions' ? 'instructions' : args.name;
      if (!name) {
        const source = args.title ?? (docTitle(text, '') || undefined);
        if (!source) throw new ToolError('Give a `name` or a `title` (or start the text with a "# " heading) for a new doc.', 'invalid_argument');
        // invalid names count too, folded: on a case-insensitive disk "Profile.md" and "profile.md" are one file
        const taken = (await listDocs(ctx, project, { invalid: true })).filter((d) => d.kind === kind).map((d) => d.name.toLowerCase());
        name = uniqueStudioName(slugify(source), taken, kind);
      }
      if (isGuidanceLocked(config) && (kind === 'instructions' || (kind === 'context' && (config.pinned ?? []).includes(name)))) {
        throw guidanceLocked(kind === 'instructions' ? 'instructions.md' : `The pinned context doc "${name}"`);
      }
      const path = docPath(project, kind, name);
      const r = await ctx.updateText(
        path,
        (current) => {
          if (mode === 'create' && current !== null) throw new ToolError(`The ${kind} doc "${name}" already exists. Use mode "replace" with its expected_hash, or another name.`, 'exists');
          const body = text.endsWith('\n') ? text : text + '\n';
          if (mode === 'append' && current !== null && current.trim()) return trimTrailingNewlines(current) + '\n\n' + body;
          return body;
        },
        { expectedHash: args.expected_hash },
      );
      const verb = r.created ? 'Created' : r.changed ? 'Updated' : 'Unchanged:';
      return { text: `${verb} ${path} (hash ${r.hash}).`, data: { project, kind, name, path, hash: r.hash, created: r.created, changed: r.changed } };
    },
  },
  {
    name: 'studio_doc_delete',
    title: 'Delete a Studio doc',
    description: 'Deletes a context doc, playbook or template. Refused while studio.json uses it (pinned, a stage playbook or an artefact template): change the config first. The deletion shows in the app\'s changes and can be discarded there until the user publishes. Only delete when the user asked for it. Pass expected_hash from studio_doc_read.',
    inputSchema: objectSchema({ project: projectArg, kind: folderKindArg, name: nameArg('Doc name without ".md"'), expected_hash: expectedHashArg }, ['project', 'kind', 'name']),
    annotations: { ...DESTRUCTIVE, idempotentHint: true },
    async handler({ project, kind, name, expected_hash }, ctx) {
      await ctx.requireProject(project);
      const { config } = await loadStudio(ctx, project);
      if (kind === 'context' && (config.pinned ?? []).includes(name) && isGuidanceLocked(config)) throw guidanceLocked(`The pinned context doc "${name}"`);
      const users = [];
      if (kind === 'context' && (config.pinned ?? []).includes(name)) users.push('the pinned list');
      for (const f of config.formats) {
        for (const s of f.stages) if (kind === 'playbook' && s.playbook === name) users.push(`stage ${f.id}/${s.id}`);
        for (const a of f.artifacts ?? []) if (kind === 'template' && a.template === name) users.push(`artefact ${f.id}/${a.file}`);
      }
      if (users.length) throw new ToolError(`The ${kind} "${name}" is used by ${users.join(', ')}. Change studio.json first (studio_config_update), then delete it.`, 'in_use');
      const path = docPath(project, kind, name);
      const removed = await ctx.remove(path, { expectedHash: expected_hash });
      if (!removed) throw new ToolError(`No ${kind} doc "${name}" in ${project}.`, 'not_found');
      return { text: `Deleted ${path}.`, data: { project, kind, name, path, deleted: true } };
    },
  },
  {
    name: 'studio_lesson_list',
    title: 'List Studio lessons',
    description: 'Lists the lessons of a Studio: rules learned from reviews and results, with id, area, status (proposed = waiting for the user, active = follow it, retired = ignore it), date, source production and supersedes. Follow active lessons; a newer lesson wins over an older rule. Filter by status and area.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        status: { type: 'string', enum: [...LESSON_STATUSES, 'all'], description: 'Default "all".' },
        area: { type: 'string', maxLength: 60, description: 'Only lessons of this area (case-insensitive), e.g. "script".' },
      },
      ['project'],
    ),
    annotations: READ,
    async handler({ project, status = 'all', area }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      const { lessons, hash } = await loadLessons(ctx, project);
      const want = area?.trim().toLowerCase();
      const list = lessons.lessons.filter((l) => (status === 'all' || l.status === status) && (!want || (l.area ?? '').trim().toLowerCase() === want));
      const text = list.length
        ? list.map((l) => `- ${l.id} [${l.status}]${l.area ? ` (${l.area})` : ''} ${l.text}${l.supersedes ? ` (supersedes ${l.supersedes})` : ''}${l.source ? ` (from ${l.source})` : ''}`).join('\n')
        : 'No lessons match.';
      return { text, data: { project, lessons: list, hash } };
    },
  },
  {
    name: 'studio_lesson_propose',
    title: 'Propose a Studio lesson',
    description: 'Proposes a lesson: a lasting rule learned from the user\'s feedback or from results, in one or two sentences ("Open with the result, not the setup"). It is saved as "proposed"; the user accepts or rejects it in Project HQ (Studio > Lessons). Call it when the user gives feedback that should apply to future work, not for one-off fixes. Use `supersedes` with the id of a lesson this one replaces. Returns the new lesson id.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        text: { type: 'string', minLength: 1, maxLength: 1000, description: 'The rule, one or two sentences.' },
        area: { type: 'string', maxLength: 60, description: 'Grouping, e.g. "script", "visual", "packaging".' },
        source: productionArg,
        supersedes: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9-]{0,59}$', description: 'Id of the lesson this one replaces, e.g. "l-3".' },
      },
      ['project', 'text'],
    ),
    annotations: WRITE,
    async handler({ project, text, area, source, supersedes }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      const path = lessonsPath(project);
      let lesson = /** @type {any} */ (null);
      const r = await ctx.updateTexts([path, studioConfigPath(project)], (cur) => {
        parseConfigOrThrow(cur[studioConfigPath(project)], project);
        const file = (cur[path] !== null && parseLessons(/** @type {string} */ (cur[path]))) || emptyLessons();
        const result = must(proposeLesson(file, { text, area, source, supersedes, today: ctx.today() }));
        if (!result.ok) return {};
        lesson = result.lesson;
        return { [path]: mergeLessonsText(cur[path], result.file) };
      });
      return {
        text: `Proposed lesson ${lesson.id}${lesson.area ? ` (${lesson.area})` : ''}: ${lesson.text}\nThe user accepts or rejects it in Project HQ (Studio > Lessons).`,
        data: { project, lesson, path, hash: r[path].hash },
      };
    },
  },
];
