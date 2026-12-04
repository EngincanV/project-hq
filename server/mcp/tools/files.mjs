// Generic, guarded file tools for content no typed tool covers: file_list, file_read, file_write.
// Paths are relative to the content folder (no "..", no dot-folders, nothing outside it); only text types of at
// most 1 MB; typed JSON files (project.json, studio.json...) must be changed through their own tools. Writes go
// through the central guard of ../paths.mjs (ASCII-only new names, folded typed-file check) and the Studio
// guidance lock (instructions.md and pinned context docs while locked).
import { cleanRelPath, HttpError } from '../../content-fs.mjs';
import { MAX_TEXT_BYTES, ToolError } from '../context.mjs';
import { expectedHashArg, objectSchema, READ, WRITE } from './common.mjs';
import { guardAgentWrite, TYPED_JSON_FILES } from '../paths.mjs';
import { requireGuidanceWritable } from './studio-common.mjs';
import { checkSafeSvg } from './studio-images.mjs';

/** Text file types the generic tools read and write. */
export const TEXT_EXTENSIONS = ['.md', '.txt', '.json', '.tsv', '.csv', '.srt', '.vtt', '.html', '.css', '.js', '.svg'];

export { TYPED_JSON_FILES };

const MAX_LISTED = 2000;

const pathArg = {
  type: 'string',
  minLength: 1,
  maxLength: 1024,
  description: 'Path relative to the content folder, e.g. "projects/recipe-box/stores/android.md".',
};

/** A validated content-relative path, or a ToolError saying what is wrong. @param {string} p */
export function cleanPath(p) {
  try {
    return cleanRelPath(p);
  } catch (e) {
    if (e instanceof HttpError) {
      throw new ToolError(`Invalid path "${p}": ${e.message}. Use a path relative to the content folder, without "..", dot-folders or a leading "/".`, 'invalid_path');
    }
    throw e;
  }
}

const extOf = (p) => {
  const base = p.slice(p.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '';
};

/** Refuses anything but the allowed text types. @param {string} rel */
function requireTextType(rel) {
  if (!TEXT_EXTENSIONS.includes(extOf(rel))) {
    throw new ToolError(`${rel}: only text files can be read or written here (${TEXT_EXTENSIONS.join(' ')}).`, 'unsupported_type');
  }
}

/** @type {import('../registry.mjs').ToolDef[]} */
export const fileTools = [
  {
    name: 'file_list',
    title: 'List files',
    description:
      'Lists files in the content folder (recursively, sorted), optionally under a `prefix` folder such as "projects/recipe-box". Dot-files are never listed. Use it to discover files no typed tool covers.',
    inputSchema: objectSchema({ prefix: { ...pathArg, minLength: 0, description: 'Folder (or file) relative to the content folder. Default: everything.' } }),
    annotations: READ,
    async handler({ prefix = '' }, ctx) {
      const clean = prefix ? cleanPath(prefix) : '';
      const all = await ctx.list(clean);
      const files = all.slice(0, MAX_LISTED);
      const more = all.length - files.length;
      return {
        text: files.length ? files.join('\n') + (more > 0 ? `\n… and ${more} more (use a narrower prefix)` : '') : `No files under "${clean || '(content folder)'}".`,
        data: { prefix: clean, files, total: all.length, truncated: more > 0 },
      };
    },
  },
  {
    name: 'file_read',
    title: 'Read a file',
    description: `Returns the text of a file in the content folder and its hash (for expected_hash). Text types only (${TEXT_EXTENSIONS.join(' ')}), at most 1 MB.`,
    inputSchema: objectSchema({ path: pathArg }, ['path']),
    annotations: READ,
    async handler({ path }, ctx) {
      const rel = cleanPath(path);
      requireTextType(rel);
      let size;
      try {
        size = await ctx.fs.size(rel);
      } catch (e) {
        if (e instanceof HttpError) throw new ToolError(`Invalid path "${rel}": ${e.message}.`, 'invalid_path');
        throw e;
      }
      if (size === null) throw new ToolError(`${rel} does not exist. Use file_list to see the files.`, 'not_found');
      if (size > MAX_TEXT_BYTES) throw new ToolError(`${rel} is larger than 1 MB and cannot be read through MCP.`, 'too_large');
      const file = await ctx.readText(rel);
      if (!file) throw new ToolError(`${rel} does not exist.`, 'not_found');
      return { text: `${rel} (hash ${file.hash})\n\n${file.text}`, data: { path: rel, text: file.text, hash: file.hash, bytes: size } };
    },
  },
  {
    name: 'file_write',
    title: 'Write a file',
    description:
      `Creates or replaces a text file in the content folder (${TEXT_EXTENSIONS.join(' ')}, at most 1 MB; .json must be valid JSON). Prefer the typed tools: notes, roadmaps, plans and project.json have their own. Refuses ${TYPED_JSON_FILES.join(', ')}, dot-folders and paths outside the content folder; .svg must be self-contained (no scripts or external references). Pass expected_hash from file_read when replacing a file you read.`,
    inputSchema: objectSchema({ path: pathArg, text: { type: 'string', maxLength: MAX_TEXT_BYTES }, expected_hash: expectedHashArg }, ['path', 'text']),
    annotations: WRITE,
    async handler({ path, text, expected_hash }, ctx) {
      const rel = cleanPath(path);
      requireTextType(rel);
      const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
      guardAgentWrite(rel, { existing: await ctx.list(dir), hint: 'e.g. project_update for project.json, the studio_* tools for Studio files' });
      await requireGuidanceWritable(ctx, rel);
      // an SVG is an image the app shows (studio assets, set folders, doc previews): same safety rule as studio_image_add
      if (extOf(rel) === '.svg') checkSafeSvg(text);
      if (extOf(rel) === '.json') {
        try {
          JSON.parse(text);
        } catch (e) {
          throw new ToolError(`${rel}: the text is not valid JSON (${e instanceof Error ? e.message : e}).`, 'invalid_json');
        }
      }
      const r = await ctx.writeText(rel, text, { expectedHash: expected_hash });
      return { text: `${r.created ? 'Created' : 'Wrote'} ${rel} (hash ${r.hash}).`, data: { path: rel, hash: r.hash, created: r.created } };
    },
  },
];
