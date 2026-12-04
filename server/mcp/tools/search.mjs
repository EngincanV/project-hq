// MCP tools search (plain-text search over the content) and changes_list (uncommitted changes, read-only).
import { ToolError } from '../context.mjs';
import { foldText } from '../model/projects.mjs';
import { clip, objectSchema, PROJECT_SLUG, READ } from './common.mjs';
import { TEXT_EXTENSIONS } from './files.mjs';

const MAX_FILE_BYTES = 1024 * 1024;
const DEFAULT_LIMIT = 50;

/** A short snippet of `line` around the first match of `term`. */
function snippet(line, folded, term) {
  const trimmed = line.trim();
  if (trimmed.length <= 200) return trimmed;
  const at = Math.max(0, folded.indexOf(term) - 60);
  return (at > 0 ? '…' : '') + clip(line.slice(at).trim(), 200);
}

/** @type {import('../registry.mjs').ToolDef[]} */
export const searchTools = [
  {
    name: 'search',
    title: 'Search content',
    description:
      'Finds lines containing every word of `query` (case and accent insensitive, plain text, no regex) in the text files of the content folder: notes, roadmaps, plans, project.json and other text files. Optional `project` limits the search to projects/<slug>/. Returns path, line number and a snippet per match (at most `limit`, default 50).',
    inputSchema: objectSchema(
      {
        query: { type: 'string', minLength: 1, maxLength: 200 },
        project: { type: 'string', pattern: PROJECT_SLUG },
        limit: { type: 'integer', minimum: 1, maximum: 200 },
      },
      ['query'],
    ),
    annotations: READ,
    async handler({ query, project, limit = DEFAULT_LIMIT }, ctx) {
      const terms = foldText(query).split(/\s+/).filter(Boolean);
      if (!terms.length) throw new ToolError('query must contain at least one word.', 'invalid_argument');
      if (project) await ctx.requireProject(project);
      const prefix = project ? `projects/${project}` : '';
      const files = (await ctx.list(prefix)).filter((f) => TEXT_EXTENSIONS.some((ext) => f.toLowerCase().endsWith(ext)));
      const matches = [];
      let truncated = false;
      let scanned = 0;
      outer: for (const path of files) {
        const size = await ctx.fs.size(path).catch(() => null);
        if (size === null || size > MAX_FILE_BYTES) continue;
        const file = await ctx.readText(path);
        if (!file) continue;
        scanned++;
        const textLines = file.text.split(/\r?\n/);
        for (let i = 0; i < textLines.length; i++) {
          const folded = foldText(textLines[i]);
          if (!terms.every((t) => folded.includes(t))) continue;
          if (matches.length >= limit) {
            truncated = true;
            break outer;
          }
          matches.push({ path, line: i + 1, snippet: snippet(textLines[i], folded, terms[0]) });
        }
      }
      const text = matches.length
        ? matches.map((m) => `${m.path}:${m.line}: ${m.snippet}`).join('\n') + (truncated ? `\n(more matches; narrow the query or raise limit)` : '')
        : `No matches for "${query}"${project ? ` in ${project}` : ''}.`;
      return { text, data: { query, project: project ?? null, matches, truncated, filesScanned: scanned } };
    },
  },
  {
    name: 'changes_list',
    title: 'List unpublished changes',
    description:
      'Lists the files in the content folder that changed since the last publish (git status: added, modified, deleted). Read-only: the user reviews and publishes these changes in the app; there is no publish tool.',
    inputSchema: objectSchema({}),
    annotations: READ,
    async handler(_args, ctx) {
      const changes = await ctx.changes();
      const text = changes.length ? changes.map((c) => `${c.kind}: ${c.path}`).join('\n') : 'No unpublished changes.';
      return { text, data: { changes } };
    },
  },
];
