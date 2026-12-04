// Studio MCP tool studio_image_add: stores one small image in a character set, a visual set, a production's
// assets/ folder or the studio's own assets/ folder (images of the instructions, context, playbook and template docs). The bytes come as base64 or from an absolute path on the user's machine (both transports run
// there). Enforced: the shared image types and limits (5 MB, 1 MB for SVG), a magic-byte sniff that must agree with
// the extension (a renamed video is refused), safe SVG only, and the studio storage budget. Video, audio and
// archives are refused with a pointer to studio_asset_attach.
import { constants as fsConstants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  CHARACTER_FILE,
  characterDir,
  checkStudioFile,
  fileExtension,
  isStudioFileName,
  MAX_IMAGE_BYTES,
  mergeCharacterSetText,
  mergeVisualSetText,
  parseCharacterSet,
  parseVisualSet,
  productionAssetsDir,
  productionPath,
  studioAssetsDir,
  studioConfigPath,
  upsertSetImage,
  VISUAL_FILE,
  visualDir,
  wouldExceedBudget,
} from '../../../shared/studio/index.mjs';
import { ToolError } from '../context.mjs';
import { objectSchema, projectArg, WRITE } from './common.mjs';
import { changeProduction, formatBytes, loadStudio, nameArg, studioUsageOf } from './studio-common.mjs';
import { sha256 } from '../../content-fs.mjs';
import { requireAgentPath } from '../paths.mjs';
import { looksLikeSvg, svgProblems } from '../svg.mjs';

const LINK_INSTEAD = 'Keep video, audio, archives and other heavy files outside the repo and record them with studio_asset_attach (a link to where the file lives).';

/** Extensions that are clearly media or archives (for a clearer refusal). */
const HEAVY = /^\.(mp4|m4v|mov|avi|mkv|webm|wmv|flv|mpg|mpeg|3gp|mp3|wav|m4a|aac|flac|ogg|oga|opus|aiff?|zip|rar|7z|tar|gz|tgz|bz2|xz|psd|ai|blend|fbx|obj|glb|gltf|safetensors|ckpt|bin|exe|dmg|iso|pdf|ttf|otf|woff2?)$/;

/**
 * What the first bytes of a file say it is: an image type (`png`, `jpeg`, `gif`, `webp`, `avif`, `svg`), `heavy`
 * (video, audio, archive) or null (unknown).
 * @param {Buffer} b
 */
export function sniffImage(b) {
  const ascii = (start, end) => b.subarray(start, end).toString('latin1');
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 4) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a) return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return 'gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    if (brand === 'avif' || brand === 'avis') return 'avif';
    return 'heavy'; // mp4, mov, m4a, heic...
  }
  if (ascii(0, 4) === 'RIFF') return 'heavy'; // avi, wav
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'heavy'; // webm, mkv
  if (['ID3', 'OggS', 'fLaC', 'PK\u0003\u0004', '7z¼¯', 'Rar!', '%PDF'].some((m) => ascii(0, m.length) === m)) return 'heavy';
  if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return 'heavy'; // mp3 frame
  if (b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b) return 'heavy'; // gzip
  // a linear scan (the regex it replaces backtracked exponentially on repeated comments)
  if (looksLikeSvg(b.subarray(0, 64 * 1024).toString('utf8'))) return 'svg';
  return null;
}

const EXT_TYPE = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.gif': 'gif', '.webp': 'webp', '.avif': 'avif', '.svg': 'svg' };

/**
 * Throws unless the SVG is self-contained and inert (the allowlist check of svg.mjs).
 * @param {string} svg
 */
export function checkSafeSvg(svg) {
  const problems = svgProblems(svg);
  if (problems.length) throw new ToolError(`Refused the SVG: it contains ${problems.slice(0, 8).join(', ')}. Only self-contained SVG without scripts, event handlers or external references (links only to #fragments) can be stored.`, 'unsafe_svg');
}

/** One answer for every source_path that cannot be used, so the tool does not reveal what exists on the machine. */
const CANNOT_USE = 'source_path cannot be used: give the absolute path of a regular image file (not a link, folder or device) of at most 5 MB, outside any .git folder, or send the bytes as data_base64.';

/**
 * Reads `source_path` from the user's machine (D10): absolute, `lstat` first (a symlink, folder, FIFO or device is
 * refused without following it), a regular file within the image limit, not inside a .git folder; the size is
 * checked before anything is read and again on the bytes read. Every failure gives the same message.
 */
async function readSource(ctx, sourcePath) {
  if (!path.isAbsolute(sourcePath) || sourcePath.includes('\0')) throw new ToolError(CANNOT_USE, 'cannot_use_source');
  const abs = path.resolve(sourcePath);
  if (abs.split(path.sep).includes('.git')) throw new ToolError(CANNOT_USE, 'cannot_use_source');
  const gitDir = path.join(await fs.realpath(ctx.fs.root).catch(() => ctx.fs.root), '.git');
  let handle;
  try {
    const st = await fs.lstat(abs);
    if (!st.isFile() || st.size > MAX_IMAGE_BYTES) throw new Error('not usable');
    const real = await fs.realpath(abs);
    if (real === gitDir || real.startsWith(gitDir + path.sep) || real.split(path.sep).includes('.git')) throw new Error('not usable');
    handle = await fs.open(abs, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0) | (fsConstants.O_NONBLOCK ?? 0));
    const st2 = await handle.stat();
    if (!st2.isFile() || st2.size > MAX_IMAGE_BYTES || st2.ino !== st.ino) throw new Error('not usable');
    const buf = Buffer.alloc(st2.size);
    const { bytesRead } = await handle.read(buf, 0, st2.size, 0);
    return buf.subarray(0, bytesRead);
  } catch {
    throw new ToolError(CANNOT_USE, 'cannot_use_source');
  } finally {
    await handle?.close().catch(() => {});
  }
}

/** A file name not in `taken`: "cover.png", "cover-2.png"... */
function uniqueFile(name, taken) {
  if (!taken.has(name)) return name;
  const ext = fileExtension(name);
  const base = name.slice(0, name.length - ext.length);
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}${ext}`)) return `${base}-${i}${ext}`;
}

const TARGETS = {
  character: { folder: (slug, id) => characterDir(slug, id), json: CHARACTER_FILE, parse: parseCharacterSet, merge: mergeCharacterSetText, label: 'character set' },
  visual: { folder: (slug, id) => visualDir(slug, id), json: VISUAL_FILE, parse: parseVisualSet, merge: mergeVisualSetText, label: 'visual set' },
};

/** @type {import('../registry.mjs').ToolDef[]} */
export const studioImageTools = [
  {
    name: 'studio_image_add',
    title: 'Add an image',
    description: `Stores one small image in the content repo: in a character set or a visual set (registered in its JSON with label and note), in a production's assets/ folder (thumbnails, covers, style frames, key frames), or with target "doc" in the studio's assets/ folder for images shown in instructions, context, playbook and template docs (no id needed). Give the bytes as data_base64 OR source_path (an absolute path to an image file on the user's machine; the tool COPIES that file into the content repo, which the user may publish, so only use files the user pointed you to). Types: .png .jpg .jpeg .webp .gif .avif (at most 5 MB) and .svg (at most 1 MB, no scripts or external references); the content must match the extension. The studio has a 100 MB budget; above it images are refused. ${LINK_INSTEAD} The file name is made unique unless replace is true. Returns the stored path.`,
    inputSchema: objectSchema(
      {
        project: projectArg,
        target: { type: 'string', enum: ['character', 'visual', 'production', 'doc'], description: 'Where the image goes. "doc": the studio assets/ folder used by the library docs.' },
        id: nameArg('Id of the character set, visual set or production (not used for target "doc")'),
        file_name: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$', description: 'File name with extension, e.g. "front.png".' },
        data_base64: { type: 'string', maxLength: 7 * 1024 * 1024, description: 'The image bytes, base64-encoded.' },
        source_path: { type: 'string', minLength: 1, maxLength: 4096, description: 'Absolute path of an image file on the user\'s machine (a regular file, not a link); it is copied into the content repo. Only a file the user asked you to add.' },
        label: { type: 'string', maxLength: 200, description: 'Short label, e.g. "front, neutral".' },
        note: { type: 'string', maxLength: 2000 },
        replace: { type: 'boolean', description: 'Overwrite a file with the same name instead of picking a new name. Default false.' },
      },
      ['project', 'target', 'file_name'],
    ),
    annotations: WRITE,
    async handler(args, ctx) {
      const { project, target, id } = args;
      await ctx.requireProject(project);
      await loadStudio(ctx, project);
      if (target !== 'doc' && id === undefined) throw new ToolError(`Target "${target}" needs the id of the ${target === 'production' ? 'production' : `${target} set`}.`, 'invalid_argument');
      if ((args.data_base64 === undefined) === (args.source_path === undefined)) throw new ToolError('Give exactly one of data_base64 or source_path.', 'invalid_argument');
      const ext = fileExtension(args.file_name);
      if (!isStudioFileName(args.file_name)) throw new ToolError(`"${args.file_name}" is not a plain file name.`, 'invalid_argument');
      requireAgentPath(args.file_name);
      const typeCheck = checkStudioFile(args.file_name, 0);
      if (!typeCheck.ok || typeCheck.type !== 'image') {
        throw new ToolError(`"${args.file_name}" is not an image type (.png .jpg .jpeg .webp .gif .avif .svg).${HEAVY.test(ext) ? ` ${LINK_INSTEAD}` : ' Write text files with studio_artifact_write.'}`, 'unsupported_type');
      }

      // where it goes
      const folder =
        target === 'doc' ? studioAssetsDir(project) : target === 'production' ? productionAssetsDir(project, id) : TARGETS[target].folder(project, id);
      const ownerRel =
        target === 'doc' ? studioConfigPath(project) : target === 'production' ? productionPath(project, id) : `${folder}/${TARGETS[target].json}`;
      if (target !== 'doc' && !(await ctx.readText(ownerRel))) {
        throw new ToolError(`There is no ${target === 'production' ? 'production' : TARGETS[target].label} "${id}" in ${project}.${target === 'production' ? '' : ` Create it with studio_${target}_save first.`}`, 'not_found');
      }

      // the bytes
      let bytes;
      if (args.data_base64 !== undefined) {
        const clean = args.data_base64.replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
        if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) throw new ToolError('data_base64 is not valid base64.', 'invalid_argument');
        bytes = Buffer.from(clean, 'base64');
      } else bytes = await readSource(ctx, args.source_path);
      if (!bytes.length) throw new ToolError('The image is empty.', 'invalid_argument');

      const sniffed = sniffImage(bytes);
      if (sniffed === 'heavy') throw new ToolError(`The content of "${args.file_name}" is not an image: it looks like video, audio or an archive. ${LINK_INSTEAD}`, 'unsupported_type');
      if (sniffed !== EXT_TYPE[ext]) throw new ToolError(`The content of "${args.file_name}" does not match its extension (${sniffed ? `it looks like ${sniffed}` : 'unknown format'}). Use the right extension, or link the file with studio_asset_attach.`, 'type_mismatch');
      const size = checkStudioFile(args.file_name, bytes.length);
      if (!size.ok) throw new ToolError(`"${args.file_name}" is ${formatBytes(bytes.length)}; the limit for this type is ${formatBytes(size.ok === false && size.reason === 'size' ? size.maxBytes : 0)}. Make it smaller, or link it with studio_asset_attach.`, 'too_large');
      if (ext === '.svg') {
        const svg = bytes.toString('utf8');
        checkSafeSvg(svg);
        ctx.refuseSecrets(svg, args.file_name);
      }

      // name, budget and write (one queue slot for the bytes)
      let file = args.file_name;
      let rel = '';
      await ctx.serial(async () => {
        const taken = new Set((await ctx.fs.list(folder)).map((f) => f.slice(folder.length + 1)));
        if (target === 'character' || target === 'visual') taken.add(TARGETS[target].json);
        if (!args.replace) file = uniqueFile(file, taken);
        rel = `${folder}/${file}`;
        const usage = await studioUsageOf(ctx, project);
        const replaced = (await ctx.fs.size(rel)) ?? 0;
        if (wouldExceedBudget(usage, bytes.length - replaced)) {
          throw new ToolError(`Refused: the studio uses ${formatBytes(usage.bytes)} of its ${formatBytes(usage.budget)} budget and this image (${formatBytes(bytes.length)}) would exceed it. ${LINK_INSTEAD} Ask the user to remove unused images in Project HQ.`, 'over_budget');
        }
        await ctx.fs.write(rel, bytes);
      });

      // register it
      if (target === 'doc') {
        // nothing to register: docs link the file directly
      } else if (target === 'production') {
        await changeProduction(ctx, project, id, () => ({ log: `Added image assets/${file} (${formatBytes(bytes.length)})${args.source_path ? `, copied from a local file named ${path.basename(args.source_path)}` : ''}${args.label ? `: ${args.label}` : ''}.` }));
      } else {
        const t = TARGETS[target];
        await ctx.updateText(`${folder}/${t.json}`, (current) => {
          const set = current && t.parse(current);
          if (!set) throw new ToolError(`${folder}/${t.json} is not readable; the image was stored but not registered.`, 'invalid_set');
          return t.merge(current, upsertSetImage(/** @type {any} */ (set), { file, label: args.label, note: args.note }));
        });
      }
      const usage = await studioUsageOf(ctx, project);
      const local = target === 'production' ? `assets/${file}` : file;
      const alt = args.label ?? file;
      const where =
        target === 'doc'
          ? `Reference it from instructions.md as ![${alt}](assets/${file}) and from a context, playbook or template doc as ![${alt}](../assets/${file}).`
          : `Reference it from Markdown in the same folder as ![${alt}](${local}).`;
      const registered = target === 'production' || target === 'doc' ? '' : ` and registered it in the ${TARGETS[target].label}`;
      return {
        text: `Stored ${rel} (${formatBytes(bytes.length)}, ${sniffed})${registered}. ${where} Studio storage: ${formatBytes(usage.bytes)} of ${formatBytes(usage.budget)}.`,
        data: { project, target, id, file, path: rel, bytes: bytes.length, type: sniffed, sha256: sha256(bytes), renamed: file !== args.file_name, storage: usage },
      };
    },
  },
];
