// Studio MCP tools for character sets (characters/<id>/character.json) and visual sets (visuals/<id>/visual.json):
// studio_character_list / _get / _save and studio_visual_list / _get / _save. A set is a JSON manifest plus an
// optional guide.md and small images in the same folder (added with studio_image_add); heavy source files are only
// referenced (`external` asset links on character sets). Deleting a set is a human action in the app.
import {
  attachCharacterAsset,
  characterDir,
  createCharacterSet,
  createVisualSet,
  isCssColor,
  mergeCharacterSetText,
  mergeVisualSetText,
  parseCharacterSet,
  parseVisualSet,
  removeCharacterAsset,
  removeSetImage,
  SET_GUIDE_FILE,
  studioConfigPath,
  upsertSetImage,
  visualDir,
  CHARACTER_FILE,
  VISUAL_FILE,
  charactersDir,
  uniqueStudioName,
  visualsDir,
} from '../../../shared/studio/index.mjs';
import { ToolError } from '../context.mjs';
import { slugify } from '../model/projects.mjs';
import { expectedHashArg, objectSchema, projectArg, READ, WRITE } from './common.mjs';
import { formatBytes, invalidNamesLine, invalidSetIds, loadSets, loadStudio, must, nameArg, parseConfigOrThrow } from './studio-common.mjs';

const KINDS = {
  character: { label: 'character set', dir: characterDir, json: CHARACTER_FILE, parse: parseCharacterSet, merge: mergeCharacterSetText, create: createCharacterSet },
  visual: { label: 'visual set', dir: visualDir, json: VISUAL_FILE, parse: parseVisualSet, merge: mergeVisualSetText, create: createVisualSet },
};

const imageEntry = objectSchema(
  {
    file: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$', description: 'Image file name in the set folder (added with studio_image_add).' },
    label: { type: ['string', 'null'], maxLength: 200 },
    note: { type: ['string', 'null'], maxLength: 2000 },
  },
  ['file'],
);
const assetEntry = objectSchema(
  {
    id: nameArg('Asset id', 'Give it to replace an existing link; omit to add a new one.'),
    kind: { type: 'string', maxLength: 60, description: 'Free text, e.g. "source", "photo shoot".' },
    label: { type: 'string', maxLength: 200 },
    uri: { type: 'string', minLength: 1, maxLength: 2048, description: 'https URL or a path where the file lives (not a data: URL).' },
    size: { type: 'string', maxLength: 40 },
    note: { type: 'string', maxLength: 2000 },
  },
  ['uri'],
);

/** @param {'character' | 'visual'} kind */
function listTool(kind) {
  const k = KINDS[kind];
  return {
    name: `studio_${kind}_list`,
    title: `List ${k.label}s`,
    description: `Lists the ${k.label}s of a Studio: id, name, description and image count. ${kind === 'character' ? 'A character set describes a recurring person or figure (looks, poses, reference images).' : 'A visual set describes a look (palette, fonts, reference images).'} Get one with studio_${kind}_get.`,
    inputSchema: objectSchema({ project: projectArg }, ['project']),
    annotations: READ,
    async handler({ project }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      const sets = (await loadSets(ctx, project, kind)).map((s) => ({ id: s.id, name: s.set.name, ...(s.set.description ? { description: s.set.description } : {}), images: s.set.images?.length ?? 0 }));
      const invalid = await invalidSetIds(ctx, project, kind);
      const text =
        (sets.length ? sets.map((s) => `- ${s.id}: ${s.name} (${s.images} images)${s.description ? ` - ${s.description}` : ''}`).join('\n') : `No ${k.label}s yet. Create one with studio_${kind}_save.`) +
        invalidNamesLine(kind === 'character' ? 'characters' : 'visuals', invalid);
      return { text, data: { project, sets, invalidNames: invalid } };
    },
  };
}

/** @param {'character' | 'visual'} kind */
function getTool(kind) {
  const k = KINDS[kind];
  return {
    name: `studio_${kind}_get`,
    title: `Get a ${k.label}`,
    description: `Returns a ${k.label}: its JSON (all keys), hash (for expected_hash), the text of its guide.md, the files in its folder with sizes, and which listed images are missing.`,
    inputSchema: objectSchema({ project: projectArg, id: nameArg(`${k.label} id`) }, ['project', 'id']),
    annotations: READ,
    async handler({ project, id }, ctx) {
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      const file = await ctx.readText(k.dir(project, id, k.json));
      const set = file && k.parse(file.text);
      if (!set) {
        const ids = (await loadSets(ctx, project, kind)).map((s) => s.id);
        throw new ToolError(`No ${k.label} "${id}" in ${project}. Sets: ${ids.join(', ') || '(none)'}.`, 'not_found');
      }
      const guide = await ctx.readText(k.dir(project, id, SET_GUIDE_FILE));
      const folder = k.dir(project, id);
      const files = [];
      for (const f of await ctx.list(folder)) files.push({ file: f.slice(folder.length + 1), bytes: (await ctx.fs.size(f)) ?? 0 });
      const present = new Set(files.map((f) => f.file));
      const missingImages = (set.images ?? []).map((i) => i.file).filter((f) => !present.has(f));
      const lines = [`${k.label} ${id}: ${set.name} (hash ${file.hash})`];
      if (set.description) lines.push(set.description);
      if (kind === 'visual') {
        const v = /** @type {any} */ (set);
        if (v.palette?.length) lines.push(`palette: ${v.palette.map((c) => `${c.name} ${c.value}`).join(', ')}`);
        if (v.fonts?.length) lines.push(`fonts: ${v.fonts.map((f) => `${f.role}: ${f.family}`).join(', ')}`);
      } else {
        const c = /** @type {any} */ (set);
        if (c.external?.length) lines.push(`external: ${c.external.map((a) => `${a.id} ${a.label} <${a.uri}>`).join('; ')}`);
      }
      lines.push(`images: ${(set.images ?? []).map((i) => `${i.file}${i.label ? ` (${i.label})` : ''}`).join(', ') || 'none'}`);
      lines.push(`files: ${files.map((f) => `${f.file} ${formatBytes(f.bytes)}`).join(', ')}`);
      if (missingImages.length) lines.push(`missing image files: ${missingImages.join(', ')}`);
      if (guide) lines.push('', `guide.md (hash ${guide.hash}):`, guide.text.trim());
      return { text: lines.join('\n'), data: { project, id, set, hash: file.hash, guide: guide ? { text: guide.text, hash: guide.hash } : null, files, missingImages } };
    },
  };
}

/** @param {'character' | 'visual'} kind */
function saveTool(kind) {
  const k = KINDS[kind];
  const extra =
    kind === 'visual'
      ? {
          palette: { type: ['array', 'null'], maxItems: 40, items: objectSchema({ name: { type: 'string', minLength: 1, maxLength: 60 }, value: { type: 'string', minLength: 1, maxLength: 100, description: 'CSS colour, e.g. "#1a2b3c".' } }, ['name', 'value']), description: 'Replaces the whole palette; null clears it.' },
          fonts: { type: ['array', 'null'], maxItems: 20, items: objectSchema({ role: { type: 'string', minLength: 1, maxLength: 60 }, family: { type: 'string', minLength: 1, maxLength: 120 } }, ['role', 'family']), description: 'Replaces the whole font list; null clears it.' },
        }
      : {
          external: { type: 'array', maxItems: 50, items: assetEntry, description: 'Adds or replaces (by id) links to heavy files kept outside the repo (source photos, footage).' },
          remove_external: { type: 'array', maxItems: 50, items: nameArg('Asset id') },
        };
  return {
    name: `studio_${kind}_save`,
    title: `Save a ${k.label}`,
    description: `Creates a ${k.label} (give \`name\`; the id is derived from it unless you give \`id\`) or changes one (give \`id\`). Only the fields you pass change; null clears an optional field. \`images\` adds or updates labels and notes of image files already in the folder (add the files with studio_image_add); \`remove_images\` only drops entries, the files stay. \`guide\` replaces the set's guide.md (Markdown: how to use the set). Unknown keys in the JSON are kept. Pass expected_hash from studio_${kind}_get when changing a set.`,
    inputSchema: objectSchema(
      {
        project: projectArg,
        id: nameArg(`${k.label} id`),
        name: { type: 'string', minLength: 1, maxLength: 120 },
        description: { type: ['string', 'null'], maxLength: 4000 },
        images: { type: 'array', maxItems: 100, items: imageEntry },
        remove_images: { type: 'array', maxItems: 100, items: { type: 'string', maxLength: 100 } },
        ...extra,
        guide: { type: 'string', maxLength: 1048576, description: 'Full text of guide.md.' },
        expected_hash: expectedHashArg,
      },
      ['project'],
    ),
    annotations: WRITE,
    async handler(args, ctx) {
      const { project } = args;
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      const existing = (await loadSets(ctx, project, kind)).map((s) => s.id);
      let id = args.id;
      if (!id) {
        if (!args.name) throw new ToolError('Give `id` to change a set, or `name` to create one.', 'invalid_argument');
        // existing folders of any name count (folded): "Host" and "host" are one folder on case-insensitive disks
        const parent = kind === 'character' ? charactersDir(project) : visualsDir(project);
        const folders = (await ctx.list(parent)).map((f) => f.slice(parent.length + 1).split('/')[0].toLowerCase());
        id = uniqueStudioName(slugify(args.name), [...existing, ...folders], kind);
      }
      const jsonRel = k.dir(project, id, k.json);
      const guideRel = k.dir(project, id, SET_GUIDE_FILE);
      const folder = k.dir(project, id);
      const folderFiles = new Set((await ctx.list(folder)).map((f) => f.slice(folder.length + 1)));
      let created = false;
      let saved = /** @type {any} */ (null);
      const r = await ctx.updateTexts(
        [jsonRel, guideRel, studioConfigPath(project)],
        (cur) => {
          parseConfigOrThrow(cur[studioConfigPath(project)], project);
          let set = cur[jsonRel] !== null ? k.parse(/** @type {string} */ (cur[jsonRel])) : null;
          if (!set) {
            if (!args.name?.trim()) throw new ToolError(`There is no ${k.label} "${id}". Give \`name\` to create it.`, 'not_found');
            set = k.create(args.name, args.description ?? undefined);
            created = true;
          }
          /** @type {any} */
          let next = { ...set };
          if (args.name !== undefined) {
            if (!args.name.trim()) throw new ToolError('name must not be empty.', 'invalid_argument');
            next.name = args.name.trim();
          }
          if (args.description !== undefined) next.description = args.description?.trim() || undefined;
          for (const img of args.images ?? []) {
            if (!folderFiles.has(img.file)) throw new ToolError(`There is no file "${img.file}" in ${folder}. Add it with studio_image_add first.`, 'not_found');
            next = upsertSetImage(next, { file: img.file, label: img.label ?? undefined, note: img.note ?? undefined });
          }
          for (const f of args.remove_images ?? []) next = removeSetImage(next, f);
          if (kind === 'visual') {
            if (args.palette !== undefined) {
              const bad = (args.palette ?? []).find((c) => !isCssColor(c.value));
              if (bad) throw new ToolError(`"${bad.value}" is not a CSS colour (use hex like #1a2b3c, rgb(), hsl() or a colour keyword).`, 'invalid_argument');
              next.palette = args.palette?.length ? args.palette : undefined;
            }
            if (args.fonts !== undefined) next.fonts = args.fonts?.length ? args.fonts : undefined;
          } else {
            for (const a of args.external ?? []) next = must(attachCharacterAsset(next, a)).set;
            for (const a of args.remove_external ?? []) next = removeCharacterAsset(next, a);
            if (next.external && !next.external.length) next.external = undefined;
          }
          if (next.images && !next.images.length) next.images = undefined;
          for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
          saved = next;
          return { [jsonRel]: k.merge(cur[jsonRel], next), ...(args.guide !== undefined ? { [guideRel]: args.guide.endsWith('\n') ? args.guide : args.guide + '\n' } : {}) };
        },
        { expectedHashes: { [jsonRel]: args.expected_hash } },
      );
      return {
        text: `${created ? 'Created' : 'Saved'} ${k.label} ${id} "${saved.name}" (${jsonRel}, hash ${r[jsonRel].hash})${args.guide !== undefined ? ' and its guide.md' : ''}.${created ? ` Add images with studio_image_add {target: "${kind}", id: "${id}"}.` : ''}`,
        data: { project, id, set: saved, path: jsonRel, hash: r[jsonRel].hash, created },
      };
    },
  };
}

/** @type {import('../registry.mjs').ToolDef[]} */
export const studioSetTools = [listTool('character'), getTool('character'), saveTool('character'), listTool('visual'), getTool('visual'), saveTool('visual')];
