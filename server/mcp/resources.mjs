// Core MCP resources: `hq://projects` (every project as JSON) and the template `hq://projects/{slug}` (one
// project's overview as Markdown). Studio resources are added in tools/index.mjs.
import { buildOverview, overviewText } from './tools/overview.mjs';
import { PROJECT_SLUG } from './tools/common.mjs';

const PROJECT_URI = /^hq:\/\/projects\/([^/?#]+)$/;

/** @type {import('./protocol.mjs').ResourceDef[]} */
export const coreResources = [
  {
    uri: 'hq://projects',
    name: 'projects',
    title: 'Projects',
    description: 'Every project in Project HQ with its slug, name, type, status, tagline and enabled modules (JSON).',
    mimeType: 'application/json',
    async read(ctx) {
      const projects = (await ctx.projects()).map((p) => ({
        slug: p.slug,
        name: p.meta.name,
        type: p.meta.type,
        status: p.meta.status,
        ...(p.meta.tagline ? { tagline: p.meta.tagline } : {}),
        modules: p.meta.modules ?? {},
        uri: `hq://projects/${p.slug}`,
      }));
      return JSON.stringify({ projects }, null, 2);
    },
  },
];

/** @type {import('./protocol.mjs').ResourceTemplateDef[]} */
export const coreResourceTemplates = [
  {
    uriTemplate: 'hq://projects/{slug}',
    name: 'project-overview',
    title: 'Project overview',
    description: 'One project at a glance: status, modules, roadmap columns and first open cards, its plan items for the next 7 days (Markdown).',
    mimeType: 'text/markdown',
    match(uri) {
      const m = PROJECT_URI.exec(uri);
      if (!m) return null;
      let slug;
      try {
        slug = decodeURIComponent(m[1]);
      } catch {
        return null;
      }
      return new RegExp(PROJECT_SLUG).test(slug) ? { slug } : null;
    },
    async read({ slug }, ctx) {
      const overview = await buildOverview(ctx, { only: slug });
      if (!overview.projects.length) return null;
      return overviewText(overview);
    },
  },
];
