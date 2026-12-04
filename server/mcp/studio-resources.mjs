// Studio MCP resource templates (read-only, URI-addressable): a project's Studio overview, its instructions, any
// Studio doc and a production, all as Markdown. They return "not found" for unknown projects, Studios or ids.
// User content (instructions, docs) comes inside a delimited <studio-file path="..."> block (D4).
import { docPath, isDocKind, isStudioName } from '../../shared/studio/index.mjs';
import { ToolError } from './context.mjs';
import { PROJECT_SLUG } from './tools/common.mjs';
import { buildProductionView, productionViewText } from './tools/studio-productions.mjs';
import { buildStudioOverview, studioFileBlock, studioOverviewText } from './tools/studio-overview.mjs';

const SLUG = new RegExp(PROJECT_SLUG);

/** Decoded path segments of a `hq://projects/{slug}/studio...` URI, or null. @param {string} uri @param {RegExp} re */
function parts(uri, re) {
  const m = re.exec(uri);
  if (!m) return null;
  try {
    const out = m.slice(1).map((s) => decodeURIComponent(s));
    return SLUG.test(out[0]) ? out : null;
  } catch {
    return null;
  }
}

/** Runs a read; unknown projects and other tool errors become "not found". */
async function orNull(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ToolError) return null;
    throw e;
  }
}

/** @type {import('./protocol.mjs').ResourceTemplateDef[]} */
export const studioResourceTemplates = [
  {
    uriTemplate: 'hq://projects/{slug}/studio',
    name: 'studio-overview',
    title: 'Studio overview',
    description: 'A project\'s Studio at a glance: instructions, pinned context in order, other docs, active lessons, formats and stages, sets, productions in progress and storage (Markdown; the same as studio_overview).',
    mimeType: 'text/markdown',
    match: (uri) => {
      const p = parts(uri, /^hq:\/\/projects\/([^/?#]+)\/studio$/);
      return p ? { slug: p[0] } : null;
    },
    read: ({ slug }, ctx) =>
      orNull(async () => {
        await ctx.requireProject(slug);
        return studioOverviewText(await buildStudioOverview(ctx, slug));
      }),
  },
  {
    uriTemplate: 'hq://projects/{slug}/studio/instructions',
    name: 'studio-instructions',
    title: 'Studio instructions',
    description: 'The standing instructions of a project\'s Studio (instructions.md).',
    mimeType: 'text/markdown',
    match: (uri) => {
      const p = parts(uri, /^hq:\/\/projects\/([^/?#]+)\/studio\/instructions$/);
      return p ? { slug: p[0] } : null;
    },
    read: async ({ slug }, ctx) => {
      const file = await ctx.readText(docPath(slug, 'instructions'));
      return file ? studioFileBlock(docPath(slug, 'instructions'), 'instructions', file.text) : null;
    },
  },
  {
    uriTemplate: 'hq://projects/{slug}/studio/docs/{kind}/{name}',
    name: 'studio-doc',
    title: 'Studio doc',
    description: 'One Studio doc as Markdown; kind is context, playbook or template, name the doc name without ".md".',
    mimeType: 'text/markdown',
    match: (uri) => {
      const p = parts(uri, /^hq:\/\/projects\/([^/?#]+)\/studio\/docs\/([^/?#]+)\/([^/?#]+)$/);
      if (!p || !isDocKind(p[1]) || p[1] === 'instructions' || !isStudioName(p[2])) return null;
      return { slug: p[0], kind: p[1], name: p[2] };
    },
    read: async ({ slug, kind, name }, ctx) => {
      const rel = docPath(slug, /** @type {any} */ (kind), name);
      const file = await ctx.readText(rel);
      return file ? studioFileBlock(rel, kind, file.text) : null;
    },
  },
  {
    uriTemplate: 'hq://projects/{slug}/studio/productions/{id}',
    name: 'studio-production',
    title: 'Studio production',
    description: 'One production: stages with checklists, next action, files, deliverables, asset links and recent log (Markdown; the same as studio_production_get).',
    mimeType: 'text/markdown',
    match: (uri) => {
      const p = parts(uri, /^hq:\/\/projects\/([^/?#]+)\/studio\/productions\/([^/?#]+)$/);
      return p && isStudioName(p[1]) ? { slug: p[0], id: p[1] } : null;
    },
    read: ({ slug, id }, ctx) =>
      orNull(async () => {
        await ctx.requireProject(slug);
        return productionViewText(await buildProductionView(ctx, slug, id));
      }),
  },
];
