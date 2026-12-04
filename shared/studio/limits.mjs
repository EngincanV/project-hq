// @ts-check
// Size and type limits of Studio files. Content is committed and pushed to GitHub, so a studio holds text and small
// images only; heavy media (video, audio, archives, fonts, model files) is never stored, only referenced (AssetRef).
//
// Why these numbers: GitHub blocks files over 100 MB, warns over 50 MB and recommends repositories under 1 GB; the PWA
// keeps drafts in IndexedDB; the local API caps one write at 25 MB. Studio stays far below all of them. The UI and
// the MCP server enforce the same constants.

/** @import { BudgetLevel, StudioFileCheck, StudioUsage } from './types.mjs' */

const MB = 1024 * 1024;

/** Extensions (lower case, with the dot) of text files a studio may hold. */
export const TEXT_EXTENSIONS = Object.freeze([
  '.md',
  '.txt',
  '.json',
  '.tsv',
  '.csv',
  '.srt',
  '.vtt',
  '.html',
  '.css',
  '.js',
  '.svg',
]);
/** Extensions (lower case, with the dot) of images a studio may hold. `.svg` is both: an image that is text. */
export const IMAGE_EXTENSIONS = Object.freeze(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.svg']);

/** Largest text file: 1 MB. Also applies to `.svg`, which is text. */
export const MAX_TEXT_BYTES = 1 * MB;
/** Largest image: 5 MB. */
export const MAX_IMAGE_BYTES = 5 * MB;
/** Soft budget of one project's studio folder: 100 MB. */
export const STUDIO_BUDGET_BYTES = 100 * MB;
/** Share of the budget at which the UI warns. */
export const STUDIO_WARN_RATIO = 0.8;
/** Most entries a production log keeps (the oldest are dropped). */
export const LOG_LIMIT = 200;

/**
 * Lower-case extension of a file name, with the dot (`'Shot.PNG'` -> `'.png'`), or '' when there is none.
 * @param {string} name
 * @returns {string}
 */
export function fileExtension(name) {
  const base = String(name ?? '').split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '';
}

/**
 * A file name a studio may hold as text (svg included).
 * @param {string} name
 */
export function isTextFileName(name) {
  return TEXT_EXTENSIONS.includes(fileExtension(name));
}

/**
 * A file name a studio may hold as an image (svg included).
 * @param {string} name
 */
export function isImageFileName(name) {
  return IMAGE_EXTENSIONS.includes(fileExtension(name));
}

/**
 * Whether a file of this name and size may be stored in a studio. Images (svg included) report `type: 'image'`,
 * other allowed files `type: 'text'`. `.svg` is held to the text limit because it is text.
 * @param {string} name file name or path
 * @param {number} byteLength
 * @returns {StudioFileCheck}
 */
export function checkStudioFile(name, byteLength) {
  const ext = fileExtension(name);
  const image = IMAGE_EXTENSIONS.includes(ext);
  const textFile = TEXT_EXTENSIONS.includes(ext);
  if (!image && !textFile) return { ok: false, reason: 'type', ext };
  const type = image ? 'image' : 'text';
  const maxBytes = textFile ? MAX_TEXT_BYTES : MAX_IMAGE_BYTES;
  const size = Number.isFinite(byteLength) && byteLength > 0 ? byteLength : 0;
  if (size > maxBytes) return { ok: false, reason: 'size', type, ext, maxBytes, size };
  return { ok: true, type, ext, maxBytes };
}

/**
 * Budget level for a total size: `ok`, `warn` from STUDIO_WARN_RATIO of the budget, `over` above the budget.
 * @param {number} bytes
 * @param {number} [budget]
 * @returns {BudgetLevel}
 */
export function budgetLevel(bytes, budget = STUDIO_BUDGET_BYTES) {
  if (bytes > budget) return 'over';
  if (bytes >= budget * STUDIO_WARN_RATIO) return 'warn';
  return 'ok';
}

/**
 * Storage used by a studio folder, from a file listing.
 * @param {readonly { path: string; size: number }[]} files
 * @param {number} [budget]
 * @returns {StudioUsage}
 */
export function studioUsage(files, budget = STUDIO_BUDGET_BYTES) {
  let bytes = 0;
  for (const f of files) if (Number.isFinite(f.size) && f.size > 0) bytes += f.size;
  return { bytes, files: files.length, budget, ratio: budget > 0 ? bytes / budget : 1, level: budgetLevel(bytes, budget) };
}

/**
 * Whether adding `addBytes` would take the studio over its budget (MCP image writes refuse then).
 * @param {StudioUsage} usage
 * @param {number} addBytes
 * @returns {boolean}
 */
export function wouldExceedBudget(usage, addBytes) {
  return usage.bytes + Math.max(0, addBytes) > usage.budget;
}
