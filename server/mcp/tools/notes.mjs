// MCP tools for project notes (projects/<slug>/notes/<name>.md): note_list, note_read, note_write, note_delete.
// A note's title is its first `# ` heading (fallback: the file name), as in the app.
import { docTitle, trimTrailingNewlines } from '../../../shared/studio/index.mjs';
import { ToolError } from '../context.mjs';
import { requireAgentPath } from '../paths.mjs';
import { foldText, noteSnippet, notesDir, noteTitle, uniqueSlug } from '../model/projects.mjs';
import { DESTRUCTIVE, expectedHashArg, objectSchema, projectArg, READ, WRITE } from './common.mjs';

/** A note file name without `.md`: no slashes, no leading dot, not a path. */
const NOTE_NAME = '^[^/\\\\.\\u0000-\\u001f][^/\\\\\\u0000-\\u001f]{0,119}$';
const noteArg = { type: 'string', pattern: NOTE_NAME, description: 'Note file name without ".md", as returned by note_list (e.g. "launch-checklist").' };

/** @param {string} slug @param {string} name */
const notePath = (slug, name) => `${notesDir(slug)}/${name.replace(/\.md$/i, '')}.md`;

/** The direct `.md` children of a project's notes folder. */
async function noteFiles(ctx, slug) {
  const dir = notesDir(slug);
  return (await ctx.list(dir)).filter((f) => f.startsWith(dir + '/') && f.endsWith('.md') && !f.slice(dir.length + 1).includes('/'));
}

/** @type {import('../registry.mjs').ToolDef[]} */
export const noteTools = [
  {
    name: 'note_list',
    title: 'List notes',
    description:
      'Lists the notes of a project (Markdown files in projects/<slug>/notes/): name, title (first "# " heading) and a one-line snippet, sorted by title. Optional `query` keeps notes whose title or text contain every word (case and accent insensitive).',
    inputSchema: objectSchema({ project: projectArg, query: { type: 'string', maxLength: 200 } }, ['project']),
    annotations: READ,
    async handler({ project, query }, ctx) {
      await ctx.requireProject(project);
      const words = query ? foldText(query).split(/\s+/).filter(Boolean) : [];
      const notes = [];
      for (const path of await noteFiles(ctx, project)) {
        const file = await ctx.readText(path);
        if (!file) continue;
        const name = path.slice(path.lastIndexOf('/') + 1, -3);
        const title = noteTitle(file.text, name);
        if (words.length && !words.every((w) => foldText(`${title}\n${file.text}`).includes(w))) continue;
        notes.push({ name, path, title, snippet: noteSnippet(file.text), bytes: Buffer.byteLength(file.text) });
      }
      const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
      notes.sort((a, b) => collator.compare(a.title, b.title) || collator.compare(a.name, b.name));
      const text = notes.length
        ? notes.map((n) => `- ${n.name}: ${n.title}${n.snippet ? ` - ${n.snippet}` : ''}`).join('\n')
        : query ? `No notes in ${project} match "${query}".` : `${project} has no notes yet.`;
      return { text, data: { project, notes } };
    },
  },
  {
    name: 'note_read',
    title: 'Read a note',
    description: 'Returns the full Markdown text of a note, its title and its hash (pass the hash as expected_hash to note_write or note_delete).',
    inputSchema: objectSchema({ project: projectArg, name: noteArg }, ['project', 'name']),
    annotations: READ,
    async handler({ project, name }, ctx) {
      await ctx.requireProject(project);
      const path = notePath(project, name);
      const file = await ctx.readText(path);
      if (!file) {
        const known = (await noteFiles(ctx, project)).map((f) => f.slice(f.lastIndexOf('/') + 1, -3));
        throw new ToolError(`No note "${name}" in ${project}. Notes: ${known.join(', ') || '(none)'}.`, 'not_found');
      }
      const clean = name.replace(/\.md$/i, '');
      return {
        text: `${path} (hash ${file.hash})\n\n${file.text}`,
        data: { project, name: clean, path, title: noteTitle(file.text, clean), text: file.text, hash: file.hash },
      };
    },
  },
  {
    name: 'note_write',
    title: 'Write a note',
    description:
      'Creates or changes a note. Without `name`, a new note is created with a file name derived from `title` (or the text\'s first heading). mode "replace" (default) writes the whole text, "create" refuses to overwrite an existing note, "append" adds the text at the end. With `title` and a text that has no "# " heading, the heading is added. Use expected_hash from note_read when replacing a note you read. Returns the note name and new hash.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        name: noteArg,
        title: { type: 'string', minLength: 1, maxLength: 200, description: 'Note title; used for the file name of a new note and as its "# " heading.' },
        text: { type: 'string', maxLength: 1000000, description: 'Markdown text.' },
        mode: { type: 'string', enum: ['replace', 'create', 'append'], description: 'Default "replace".' },
        expected_hash: expectedHashArg,
      },
      ['project', 'text'],
    ),
    annotations: WRITE,
    async handler(args, ctx) {
      const { project } = args;
      await ctx.requireProject(project);
      const mode = args.mode ?? 'replace';
      let name = args.name?.replace(/\.md$/i, '');
      let text = args.text;
      const heading = /^#[ \t]+\S/m.test(text);
      if (args.title && !heading && mode !== 'append') text = `# ${args.title.trim()}\n\n${text.replace(/^\n+/, '')}`;
      if (!name) {
        const source = args.title ?? (docTitle(text, '') || undefined);
        if (!source) throw new ToolError('Give a `name` or a `title` (or start the text with a "# " heading) for a new note.', 'invalid_argument');
        const taken = (await noteFiles(ctx, project)).map((f) => f.slice(f.lastIndexOf('/') + 1, -3));
        name = uniqueSlug(source, taken, 'note');
      }
      const path = notePath(project, name);
      // a new note gets a plain ASCII name; an existing note keeps its exact name (D8)
      requireAgentPath(path, { from: 3, existing: await noteFiles(ctx, project) });
      const r = await ctx.updateText(
        path,
        (current) => {
          if (mode === 'create' && current !== null) throw new ToolError(`Note "${name}" already exists in ${project}. Use mode "replace" with its expected_hash, or another name.`, 'exists');
          const body = text.endsWith('\n') ? text : text + '\n';
          if (mode === 'append' && current !== null && current.trim()) return trimTrailingNewlines(current) + '\n\n' + body;
          return body;
        },
        { expectedHash: args.expected_hash },
      );
      const verb = r.created ? 'Created' : r.changed ? 'Updated' : 'Unchanged:';
      return {
        text: `${verb} ${path} (hash ${r.hash}).`,
        data: { project, name, path, hash: r.hash, created: r.created, changed: r.changed },
      };
    },
  },
  {
    name: 'note_delete',
    title: 'Delete a note',
    description:
      'Deletes a note file. The deletion shows up in the app\'s list of changes and can be discarded there until the user publishes. Pass expected_hash from note_read to make sure you delete the version you saw.',
    inputSchema: objectSchema({ project: projectArg, name: noteArg, expected_hash: expectedHashArg }, ['project', 'name']),
    annotations: { ...DESTRUCTIVE, idempotentHint: true },
    async handler({ project, name, expected_hash }, ctx) {
      await ctx.requireProject(project);
      const path = notePath(project, name);
      // only the exact name of an existing note (no case or Unicode alias of another file)
      if (!(await noteFiles(ctx, project)).includes(path)) throw new ToolError(`No note "${name}" in ${project}.`, 'not_found');
      const removed = await ctx.remove(path, { expectedHash: expected_hash });
      if (!removed) throw new ToolError(`No note "${name}" in ${project}.`, 'not_found');
      return { text: `Deleted ${path}.`, data: { project, name: name.replace(/\.md$/i, ''), path, deleted: true } };
    },
  },
];
