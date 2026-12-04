// @ts-check
// Studio file layout: content-relative paths of every file kind, name rules, doc kinds, a classifier for any path
// inside a studio folder (used by the publish panel and the MCP file guard) and the doc title rule.
//
//   projects/<slug>/studio/
//     studio.json  instructions.md  lessons.json
//     context/<name>.md  playbooks/<name>.md  templates/<name>.md
//     characters/<id>/character.json (+ guide.md, images)
//     visuals/<id>/visual.json (+ guide.md, images)
//     productions/<id>/production.json (+ artefact files, assets/ images)
//     assets/<file>  small images pasted into instructions, context, playbook and template docs

/** @import { DocKind, StudioPathInfo, StudioPathKind } from './types.mjs' */

export const PROJECTS_DIR = 'projects';
export const STUDIO_DIR = 'studio';
export const STUDIO_CONFIG_FILE = 'studio.json';
export const INSTRUCTIONS_FILE = 'instructions.md';
export const LESSONS_FILE = 'lessons.json';
export const CHARACTERS_DIR = 'characters';
export const VISUALS_DIR = 'visuals';
export const PRODUCTIONS_DIR = 'productions';
export const CHARACTER_FILE = 'character.json';
export const VISUAL_FILE = 'visual.json';
export const PRODUCTION_FILE = 'production.json';
/** Optional Markdown guide next to a character or visual set's JSON. */
export const SET_GUIDE_FILE = 'guide.md';
/** Folder for small images inside a production folder. */
export const PRODUCTION_ASSETS_DIR = 'assets';
/** Folder for small images of the library docs (instructions, context, playbooks, templates), at the studio root. */
export const STUDIO_ASSETS_DIR = 'assets';

/** @type {readonly DocKind[]} */
export const DOC_KINDS = Object.freeze(['instructions', 'context', 'playbook', 'template']);

/** Folder of each doc kind that lives in a folder (instructions is the single file instructions.md). */
export const DOC_FOLDERS = Object.freeze(
  /** @type {const} */ ({ context: 'context', playbook: 'playbooks', template: 'templates' }),
);

const NAME_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;
const FILE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

/**
 * A studio name or id (doc names, set ids, production ids, format and stage ids): the slug rule
 * `/^[a-z0-9][a-z0-9-]{0,59}$/`, the same as `slugify`.
 * @param {unknown} name
 * @returns {name is string}
 */
export function isStudioName(name) {
  return typeof name === 'string' && NAME_RE.test(name);
}

/** Longest studio name or id (the slug rule). */
export const STUDIO_NAME_MAX = 60;

/**
 * A studio name or id that is not in `taken`, at most STUDIO_NAME_MAX characters INCLUDING a "-2", "-3"... suffix:
 * `base` (usually `slugify(title)`) cut so the suffix fits, without a trailing dash. When `base` does not follow the
 * slug rule (or is empty), `fallback` is used as the base (it must follow the rule itself).
 * @param {string} base
 * @param {Iterable<string>} taken
 * @param {string} fallback
 * @returns {string}
 */
export function uniqueStudioName(base, taken, fallback) {
  const used = new Set(taken);
  const cut = (/** @type {string} */ value, /** @type {number} */ max) => value.slice(0, max).replace(/-+$/, '');
  let root = cut(String(base ?? ''), STUDIO_NAME_MAX);
  if (!isStudioName(root)) root = cut(fallback, STUDIO_NAME_MAX);
  if (!used.has(root)) return root;
  for (let i = 2; ; i++) {
    const suffix = `-${i}`;
    const candidate = `${cut(root, STUDIO_NAME_MAX - suffix.length)}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}

/**
 * A plain file name for a file inside a set or production folder: letters, digits, `.`, `_`, `-`, starting with a
 * letter or digit, at most 100 characters, no `..`. Does not check the extension (see checkStudioFile).
 * @param {unknown} name
 * @returns {name is string}
 */
export function isStudioFileName(name) {
  return typeof name === 'string' && FILE_NAME_RE.test(name) && !name.includes('..');
}

/**
 * @param {unknown} kind
 * @returns {kind is DocKind}
 */
export function isDocKind(kind) {
  return typeof kind === 'string' && /** @type {readonly string[]} */ (DOC_KINDS).includes(kind);
}

/**
 * Content path of a project's studio folder, or of a path inside it: `studioDir('app')` = `projects/app/studio`.
 * @param {string} slug
 * @param {string} [rel] path relative to the studio folder
 * @returns {string}
 */
export function studioDir(slug, rel = '') {
  const dir = `${PROJECTS_DIR}/${slug}/${STUDIO_DIR}`;
  return rel ? `${dir}/${rel}` : dir;
}

/** @param {string} slug */
export const studioConfigPath = (slug) => studioDir(slug, STUDIO_CONFIG_FILE);
/** @param {string} slug */
export const instructionsPath = (slug) => studioDir(slug, INSTRUCTIONS_FILE);
/** @param {string} slug */
export const lessonsPath = (slug) => studioDir(slug, LESSONS_FILE);

/**
 * Folder of a doc kind (`instructions` lives at the studio root, so its "folder" is the studio folder).
 * @param {string} slug
 * @param {DocKind} kind
 * @returns {string}
 */
export function docDir(slug, kind) {
  return kind === 'instructions' ? studioDir(slug) : studioDir(slug, DOC_FOLDERS[kind]);
}

/**
 * Path of a doc. For `instructions` the name is ignored.
 * @param {string} slug
 * @param {DocKind} kind
 * @param {string} [name]
 * @returns {string}
 */
export function docPath(slug, kind, name = '') {
  return kind === 'instructions' ? instructionsPath(slug) : `${docDir(slug, kind)}/${name}.md`;
}

/**
 * Folder for images pasted into library docs: `projects/<slug>/studio/assets`. Inside the studio folder, so the
 * Studio limits and budget apply to them.
 * @param {string} slug
 * @param {string} [file]
 */
export const studioAssetsDir = (slug, file = '') => studioDir(slug, file ? `${STUDIO_ASSETS_DIR}/${file}` : STUDIO_ASSETS_DIR);

/** @param {string} slug */
export const charactersDir = (slug) => studioDir(slug, CHARACTERS_DIR);
/** @param {string} slug @param {string} id @param {string} [file] */
export const characterDir = (slug, id, file = '') =>
  studioDir(slug, file ? `${CHARACTERS_DIR}/${id}/${file}` : `${CHARACTERS_DIR}/${id}`);
/** @param {string} slug @param {string} id */
export const characterPath = (slug, id) => characterDir(slug, id, CHARACTER_FILE);

/** @param {string} slug */
export const visualsDir = (slug) => studioDir(slug, VISUALS_DIR);
/** @param {string} slug @param {string} id @param {string} [file] */
export const visualDir = (slug, id, file = '') =>
  studioDir(slug, file ? `${VISUALS_DIR}/${id}/${file}` : `${VISUALS_DIR}/${id}`);
/** @param {string} slug @param {string} id */
export const visualPath = (slug, id) => visualDir(slug, id, VISUAL_FILE);

/** @param {string} slug */
export const productionsDir = (slug) => studioDir(slug, PRODUCTIONS_DIR);
/** @param {string} slug @param {string} id @param {string} [file] path inside the production folder */
export const productionDir = (slug, id, file = '') =>
  studioDir(slug, file ? `${PRODUCTIONS_DIR}/${id}/${file}` : `${PRODUCTIONS_DIR}/${id}`);
/** @param {string} slug @param {string} id */
export const productionPath = (slug, id) => productionDir(slug, id, PRODUCTION_FILE);
/** @param {string} slug @param {string} id */
export const productionAssetsDir = (slug, id) => productionDir(slug, id, PRODUCTION_ASSETS_DIR);

const DOC_FOLDER_KINDS = /** @type {const} */ ({ context: 'context', playbooks: 'playbook', templates: 'template' });
const ITEM_FOLDER_KINDS = /** @type {const} */ ({
  [CHARACTERS_DIR]: 'character',
  [VISUALS_DIR]: 'visual',
  [PRODUCTIONS_DIR]: 'production',
});
const ITEM_JSON = /** @type {const} */ ({
  character: CHARACTER_FILE,
  visual: VISUAL_FILE,
  production: PRODUCTION_FILE,
});

/**
 * Classifies a content-relative path that lies inside a studio folder. Returns null for paths outside any studio
 * folder, for the studio folder itself and for unsafe paths (empty segments, `.`, `..`, backslashes, NUL).
 *
 * Examples: `projects/app/studio/context/profile.md` -> `{kind: 'context', name: 'profile'}`;
 * `projects/app/studio/productions/ep-1/script.md` -> `{kind: 'production', id: 'ep-1', file: 'script.md'}`;
 * `projects/app/studio/assets/chart.png` -> `{kind: 'asset', file: 'chart.png'}` (a plain file name directly in
 * the folder; anything else in it is `other`).
 * A path whose names break the slug rule (e.g. `context/My Doc.md`) is `other`.
 *
 * @param {string} path
 * @returns {StudioPathInfo | null}
 */
export function classifyStudioPath(path) {
  if (typeof path !== 'string' || path.includes('\\') || path.includes('\0')) return null;
  const parts = path.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) return null;
  if (parts.length < 4 || parts[0] !== PROJECTS_DIR || parts[2] !== STUDIO_DIR) return null;
  const slug = parts[1];
  const restParts = parts.slice(3);
  const rel = restParts.join('/');
  /**
   * @param {StudioPathKind} kind
   * @param {Partial<StudioPathInfo>} [extra]
   * @returns {StudioPathInfo}
   */
  const info = (kind, extra = {}) => ({ slug, kind, rel, typed: false, ...extra });

  if (restParts.length === 1) {
    if (rel === STUDIO_CONFIG_FILE) return info('config', { typed: true });
    if (rel === LESSONS_FILE) return info('lessons', { typed: true });
    if (rel === INSTRUCTIONS_FILE) return info('instructions');
    return info('other');
  }
  const [top, second, ...more] = restParts;
  if (Object.hasOwn(DOC_FOLDER_KINDS, top)) {
    const kind = DOC_FOLDER_KINDS[/** @type {keyof typeof DOC_FOLDER_KINDS} */ (top)];
    if (more.length === 0 && second.endsWith('.md') && isStudioName(second.slice(0, -3))) {
      return info(kind, { name: second.slice(0, -3) });
    }
    return info('other');
  }
  if (top === STUDIO_ASSETS_DIR) {
    return more.length === 0 && isStudioFileName(second) ? info('asset', { file: second }) : info('other');
  }
  if (Object.hasOwn(ITEM_FOLDER_KINDS, top) && more.length > 0 && isStudioName(second)) {
    const kind = ITEM_FOLDER_KINDS[/** @type {keyof typeof ITEM_FOLDER_KINDS} */ (top)];
    const file = more.join('/');
    return info(kind, { id: second, file, typed: file === ITEM_JSON[kind] });
  }
  return info('other');
}

/**
 * True for the JSON files that have typed operations (studio.json, lessons.json, character.json, visual.json,
 * production.json, each in its own place). Generic file writers (MCP `file_write`) must refuse them.
 * @param {string} path content-relative path
 * @returns {boolean}
 */
export function isTypedStudioFile(path) {
  return classifyStudioPath(path)?.typed === true;
}

/**
 * Title of a Markdown doc: the text of its first `# ` heading, else the fallback (usually the file name). Same result
 * as `/^#[ \t]+(.+?)[ \t#]*$/m` (first matching line, trailing spaces and #s dropped), but a linear scan: that
 * regex takes quadratic time on a long heading line, and doc text comes from anyone who can write a file.
 * @param {string} text
 * @param {string} fallbackName
 * @returns {string}
 */
export function docTitle(text, fallbackName) {
  const source = text ?? '';
  let start = 0;
  while (start <= source.length) {
    let end = source.indexOf('\n', start);
    if (end < 0) end = source.length;
    if (source[start] === '#' && (source[start + 1] === ' ' || source[start + 1] === '\t') && end - start >= 3) {
      let i = start + 1;
      while (i < end - 1 && (source[i] === ' ' || source[i] === '\t')) i++;
      let j = end;
      while (j > i + 1 && (source[j - 1] === ' ' || source[j - 1] === '\t' || source[j - 1] === '#')) j--;
      const title = source.slice(i, j).trim();
      return title || fallbackName;
    }
    start = end + 1;
  }
  return fallbackName;
}

/**
 * `text` without its trailing newlines (a linear replacement for `text.replace(/\n*$/, '')`, which is quadratic on
 * long runs of newlines).
 * @param {string} text
 * @returns {string}
 */
export function trimTrailingNewlines(text) {
  let end = text.length;
  while (end > 0 && text.charCodeAt(end - 1) === 10) end--;
  return text.slice(0, end);
}
