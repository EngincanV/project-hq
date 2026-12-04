// MCP tools for projects: project_list, project_get, project_create, project_update.
// project.json is merged, never rewritten from scratch: unknown keys (and unknown keys inside milestones) survive.
import { ToolError } from '../context.mjs';
import { columnCards, parseRoadmap, starterRoadmap } from '../model/roadmap.mjs';
import {
  defaultModules,
  isDateString,
  isMilestoneId,
  isProjectColor,
  mergeProjectJson,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  PROJECTS_DIR,
  projectPath,
  STARTER,
  uniqueSlug,
} from '../model/projects.mjs';
import { expectedHashArg, lines, objectSchema, projectArg, READ, roadmapPath, WRITE } from './common.mjs';

/** The fields of project.json a summary shows. */
function summary(p) {
  const m = p.meta;
  return {
    slug: p.slug,
    name: m.name,
    type: m.type,
    status: m.status,
    ...(m.tagline ? { tagline: m.tagline } : {}),
    ...(m.emoji ? { emoji: m.emoji } : {}),
    ...(m.order !== undefined ? { order: m.order } : {}),
    modules: m.modules ?? {},
  };
}

/** Per-column card counts of a roadmap text. @param {string} text */
export function roadmapCounts(text) {
  return parseRoadmap(text).columns.map((col) => {
    const cards = columnCards(col);
    return { column: col.title, open: cards.filter((c) => !c.done).length, done: cards.filter((c) => c.done).length };
  });
}

/** @type {import('../registry.mjs').ToolDef[]} */
export const projectTools = [
  {
    name: 'project_list',
    title: 'List projects',
    description:
      'Lists every project (folders under projects/ with a valid project.json), sorted like the app: slug, name, type, status, tagline, emoji and enabled modules. Use the slug as the `project` argument of other tools.',
    inputSchema: objectSchema({}),
    annotations: READ,
    async handler(_args, ctx) {
      const projects = (await ctx.projects()).map(summary);
      const text = projects.length
        ? projects.map((p) => `- ${p.slug}: ${p.emoji ? p.emoji + ' ' : ''}${p.name} (${p.type}, ${p.status})${p.tagline ? ` - ${p.tagline}` : ''}`).join('\n')
        : 'No projects yet. Create one with project_create.';
      return { text, data: { projects } };
    },
  },
  {
    name: 'project_get',
    title: 'Get a project',
    description:
      'Returns one project: its full project.json (all keys, including ones the app does not know), the file hash for project_update, roadmap column counts, its notes and the other files in its folder.',
    inputSchema: objectSchema({ project: projectArg }, ['project']),
    annotations: READ,
    async handler({ project }, ctx) {
      const p = await ctx.requireProject(project);
      const raw = await ctx.readText(projectPath(project, 'project.json'));
      const files = await ctx.list(projectPath(project));
      const roadmap = await ctx.readText(roadmapPath(project));
      const notes = files.filter((f) => f.startsWith(projectPath(project, 'notes/')) && f.endsWith('.md') && f.split('/').length === 4);
      const columns = roadmap ? roadmapCounts(roadmap.text) : [];
      const hasStudio = files.includes(projectPath(project, 'studio/studio.json'));
      const data = {
        slug: project,
        meta: JSON.parse(/** @type {{ text: string }} */ (raw).text),
        hash: p.hash,
        roadmap: roadmap ? { columns, hash: roadmap.hash } : null,
        notes: notes.map((f) => f.slice(f.lastIndexOf('/') + 1, -3)),
        hasStudio,
        files: files.slice(0, 300),
        filesTruncated: files.length > 300,
      };
      const text = [
        `${p.meta.emoji ? p.meta.emoji + ' ' : ''}${p.meta.name} (${project})`,
        lines([
          ['type', p.meta.type],
          ['status', p.meta.status],
          ['tagline', p.meta.tagline],
          ['modules', Object.entries(p.meta.modules ?? {}).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none'],
          ['milestones', (p.meta.milestones ?? []).map((m) => `${m.id}${m.released ? ' (released ' + m.released + ')' : m.due ? ' (due ' + m.due + ')' : ''}`).join(', ')],
          ['roadmap', roadmap ? columns.map((c) => `${c.column}: ${c.open} open / ${c.done} done`).join('; ') : 'none'],
          ['notes', notes.length],
          ['studio', hasStudio ? 'yes' : 'no'],
          ['project.json hash', p.hash],
        ]),
        '',
        'project.json:',
        /** @type {{ text: string }} */ (raw).text.trimEnd(),
      ].join('\n');
      return { text, data };
    },
  },
  {
    name: 'project_create',
    title: 'Create a project',
    description:
      'Creates a new project the same way the app does: projects/<slug>/project.json (status "idea", default modules for the type), a starter roadmap.md (Now / Next / Later) and a welcome note. The slug is derived from the name and made unique. Returns the slug.',
    inputSchema: objectSchema(
      {
        name: { type: 'string', minLength: 1, maxLength: 120, description: 'Project name, e.g. "Recipe Box".' },
        type: { type: 'string', enum: [...PROJECT_TYPES], description: 'Project type. Default "other". "content" (videos, articles, posts) turns the Studio tab on; mobile types turn on Stores, "mobile-game" also Ads.' },
        tagline: { type: 'string', maxLength: 300, description: 'Optional one-line description.' },
        emoji: { type: 'string', maxLength: 16, description: 'Optional emoji shown as the project avatar.' },
        color: { type: 'string', pattern: '^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$', description: 'Optional accent colour, hex.' },
      },
      ['name'],
    ),
    annotations: WRITE,
    async handler(args, ctx) {
      const name = args.name.trim();
      if (!name) throw new ToolError('name must not be empty.', 'invalid_argument');
      const type = args.type ?? 'other';
      const taken = new Set((await ctx.list(PROJECTS_DIR)).map((f) => f.split('/')[1]).filter(Boolean));
      const slug = uniqueSlug(name, taken);
      const meta = {
        schema: 1,
        name,
        type,
        status: 'idea',
        modules: defaultModules(type),
        ...(args.tagline?.trim() ? { tagline: args.tagline.trim() } : {}),
        ...(args.emoji?.trim() ? { emoji: args.emoji.trim() } : {}),
        ...(isProjectColor(args.color) ? { color: args.color } : {}),
      };
      const welcome = `notes/${STARTER.welcomeFile}.md`;
      const { hash } = await ctx.writeText(projectPath(slug, 'project.json'), JSON.stringify(meta, null, 2) + '\n', { mustNotExist: true });
      await ctx.writeText(roadmapPath(slug), starterRoadmap(STARTER));
      await ctx.writeText(projectPath(slug, welcome), STARTER.welcomeNote(name));
      const files = ['project.json', 'roadmap.md', welcome].map((f) => projectPath(slug, f));
      return {
        text: `Created project "${name}" as ${slug} with ${files.join(', ')}.`,
        data: { slug, meta, hash, files },
      };
    },
  },
  {
    name: 'project_update',
    title: 'Update a project',
    description:
      'Changes fields of a project\'s project.json and keeps every other key as it is. Pass only what changes; null clears an optional field. `modules` are merged key by key (e.g. {"stores": true}). `milestones` adds or updates milestones by id (other milestones and unknown keys stay); `remove_milestones` deletes milestones by id (their @tags stay on roadmap cards). Returns the new project.json and its hash.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        name: { type: 'string', minLength: 1, maxLength: 120 },
        tagline: { type: ['string', 'null'], maxLength: 300 },
        type: { type: 'string', enum: [...PROJECT_TYPES] },
        status: { type: 'string', enum: [...PROJECT_STATUSES] },
        emoji: { type: ['string', 'null'], maxLength: 16 },
        color: { type: ['string', 'null'], pattern: '^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$' },
        order: { type: ['integer', 'null'], minimum: -1000000, maximum: 1000000, description: 'Sort position on the dashboard (lower first).' },
        modules: { type: 'object', additionalProperties: { type: 'boolean' }, description: 'Optional tabs to turn on or off, e.g. {"stores": true, "ads": false}.' },
        web_url: { type: ['string', 'null'], maxLength: 2000, description: 'The project\'s website (web.url).' },
        milestones: {
          type: 'array',
          maxItems: 100,
          items: objectSchema(
            {
              id: { type: 'string', pattern: '^[a-z0-9][a-z0-9._-]*$', maxLength: 60, description: 'The @tag used on roadmap cards; never changes once created.' },
              name: { type: 'string', minLength: 1, maxLength: 120 },
              due: { type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
              released: { type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
            },
            ['id'],
          ),
        },
        remove_milestones: { type: 'array', maxItems: 100, items: { type: 'string', maxLength: 60 } },
        expected_hash: expectedHashArg,
      },
      ['project'],
    ),
    annotations: { ...WRITE, idempotentHint: true },
    async handler(args, ctx) {
      await ctx.requireProject(args.project);
      const rel = projectPath(args.project, 'project.json');
      const changed = [];
      const r = await ctx.updateText(
        rel,
        (current) => {
          const existing = JSON.parse(/** @type {string} */ (current));
          /** @type {Record<string, unknown>} */
          const patch = {};
          for (const key of ['name', 'tagline', 'type', 'status', 'emoji', 'color', 'order']) {
            if (args[key] === undefined) continue;
            const value = typeof args[key] === 'string' ? args[key].trim() : args[key];
            patch[key] = value === null || value === '' ? undefined : value;
            changed.push(key);
          }
          if (patch.name === undefined && changed.includes('name')) throw new ToolError('name must not be empty.', 'invalid_argument');
          if (args.modules) {
            patch.modules = { ...(existing.modules && typeof existing.modules === 'object' ? existing.modules : {}), ...args.modules };
            changed.push('modules');
          }
          if (args.web_url !== undefined) {
            const web = { ...(existing.web && typeof existing.web === 'object' ? existing.web : {}) };
            if (args.web_url) web.url = args.web_url.trim();
            else delete web.url;
            patch.web = Object.keys(web).length ? web : undefined;
            changed.push('web_url');
          }
          if (args.milestones || args.remove_milestones) {
            patch.milestones = updateMilestones(existing.milestones, args.milestones ?? [], args.remove_milestones ?? []);
            changed.push('milestones');
          }
          return mergeProjectJson(current, patch);
        },
        { mustExist: true, expectedHash: args.expected_hash },
      );
      const meta = JSON.parse(/** @type {string} */ (r.text));
      return {
        text: r.changed ? `Updated ${rel} (${changed.join(', ')}). New hash: ${r.hash}` : `Nothing changed in ${rel}.`,
        data: { slug: args.project, meta, hash: r.hash, changed: r.changed },
      };
    },
  },
];

/**
 * Upserts milestones by id onto the file's own list (entries and their unknown keys kept), then removes ids.
 * @param {unknown} existing @param {Record<string, any>[]} upserts @param {string[]} removals
 */
function updateMilestones(existing, upserts, removals) {
  const list = Array.isArray(existing) ? existing.map((m) => (m && typeof m === 'object' ? { ...m } : m)) : [];
  for (const u of upserts) {
    if (!isMilestoneId(u.id)) throw new ToolError(`Invalid milestone id "${u.id}".`, 'invalid_argument');
    for (const key of ['due', 'released']) {
      if (u[key] && !isDateString(u[key])) throw new ToolError(`Milestone ${u.id}: ${key} "${u[key]}" is not a valid date.`, 'invalid_date');
    }
    let entry = list.find((m) => m && typeof m === 'object' && m.id === u.id);
    if (!entry) {
      if (!u.name?.trim()) throw new ToolError(`New milestone ${u.id} needs a name.`, 'invalid_argument');
      entry = { id: u.id };
      list.push(entry);
    }
    if (u.name !== undefined) entry.name = u.name.trim();
    for (const key of ['due', 'released']) {
      if (u[key] === null) delete entry[key];
      else if (u[key] !== undefined) entry[key] = u[key];
    }
  }
  const drop = new Set(removals);
  return list.filter((m) => !(m && typeof m === 'object' && drop.has(m.id)));
}

