// project.json, slugs and note helpers for the server (MCP). Plain-JS port of src/data/projects.ts, src/data/slug.ts
// and src/features/notes/notes.ts, kept identical by server/mcp/model/conformance.test.mjs.
// Unknown keys of project.json always survive: parsing passes them through and saving merges onto the file's JSON.

import { docTitle } from '../../../shared/studio/paths.mjs';

export const PROJECTS_DIR = 'projects';
export const PROJECT_TYPES = /** @type {const} */ (['mobile-game', 'mobile-app', 'web-app', 'saas', 'content', 'other']);
export const PROJECT_STATUSES = /** @type {const} */ (['idea', 'building', 'live', 'paused', 'archived']);

/** `projects/<slug>/<file>` @param {string} slug @param {string} [file] */
export const projectPath = (slug, file = '') => (file ? `${PROJECTS_DIR}/${slug}/${file}` : `${PROJECTS_DIR}/${slug}`);

/** @param {unknown} value */
export const isProjectColor = (value) => typeof value === 'string' && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value);

/** @param {unknown} value */
export const isMilestoneId = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]*$/.test(value);

/** A real calendar date written as `YYYY-MM-DD`. @param {unknown} value */
export function isDateString(value) {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The usable entries of a `milestones` value (unknown keys of an entry are kept). @param {unknown} value */
export function sanitizeMilestones(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const { id, name, due, released, ...rest } = entry;
    if (!isMilestoneId(id) || seen.has(id) || typeof name !== 'string' || !name.trim()) continue;
    seen.add(id);
    out.push({ ...rest, id, name, ...(isDateString(due) ? { due } : {}), ...(isDateString(released) ? { released } : {}) });
  }
  return out;
}

/**
 * Parses project.json text. Returns null (never throws) when it is not a usable ProjectMeta.
 * @param {string} text
 * @returns {Record<string, any> | null}
 */
export function parseProjectMeta(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (typeof data.name !== 'string' || !data.name.trim()) return null;
  const { color, emoji, milestones, ...rest } = data;
  return {
    ...rest,
    ...(milestones !== undefined ? { milestones: sanitizeMilestones(milestones) } : {}),
    ...(isProjectColor(color) ? { color } : {}),
    ...(typeof emoji === 'string' ? { emoji } : {}),
    schema: 1,
    name: data.name,
    type: PROJECT_TYPES.includes(data.type) ? data.type : 'other',
    status: PROJECT_STATUSES.includes(data.status) ? data.status : 'idea',
  };
}

/** Sort order of the project list: `order`, then name. */
export function compareProjects(a, b) {
  const ao = a.meta.order ?? Number.MAX_SAFE_INTEGER;
  const bo = b.meta.order ?? Number.MAX_SAFE_INTEGER;
  return ao - bo || a.meta.name.localeCompare(b.meta.name);
}

/**
 * The text to write for project.json: `patch` merged onto the file's own JSON object (unknown keys survive),
 * `schema: 1`, keys set to `undefined` in the patch removed. 2-space JSON plus a newline, like the app.
 * @param {string | null} existingText @param {Record<string, unknown>} patch
 */
export function mergeProjectJson(existingText, patch) {
  let existing = {};
  if (existingText) {
    try {
      const parsed = JSON.parse(existingText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) existing = parsed;
    } catch {
      // unreadable file: overwrite it
    }
  }
  const merged = { ...existing, ...patch, schema: 1 };
  for (const [k, v] of Object.entries(merged)) if (v === undefined) delete merged[k];
  return JSON.stringify(merged, null, 2) + '\n';
}

/** Optional tabs a new project starts with: stores for mobile types, ads for mobile games, Studio for content. @param {string} type */
export function defaultModules(type) {
  if (type === 'content') return { studio: true };
  const mobile = type === 'mobile-game' || type === 'mobile-app';
  return { stores: mobile, ads: type === 'mobile-game' };
}

/** English starter text of a new project (src/data/messages.ts `en.starter`). */
export const STARTER = {
  roadmapTitle: 'Roadmap',
  columns: ['Now', 'Next', 'Later'],
  firstItem: 'Add your first roadmap item',
  welcomeFile: 'welcome',
  /** @param {string} name */
  welcomeNote: (name) => `# Welcome\n\nWrite your notes for ${name} here. Add more notes from the Notes tab.\n`,
};

// --- slugs (port of src/data/slug.ts) ------------------------------------------------------------------

const TURKISH = { ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', İ: 'i', ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u' };

/** "Rock & Roll" → "rock-roll". May return "" for input with no letters/digits. @param {string} input */
export function slugify(input) {
  return input
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (ch) => TURKISH[ch] ?? ch)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}

/** `slugify(input)` made unique against `taken` (-2, -3…); `fallback` when empty. */
export function uniqueSlug(input, taken, fallback = 'project') {
  const used = new Set(taken);
  const base = slugify(input) || fallback;
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base}-${i}`;
    if (!used.has(candidate)) return candidate;
  }
}

// --- notes (port of src/features/notes/notes.ts) -------------------------------------------------------

/** @param {string} slug */
export const notesDir = (slug) => `${PROJECTS_DIR}/${slug}/notes`;

/**
 * The first line that is a `# ` heading (what /^#[ \t]+(.+?)[ \t#]*$/m matches), found with a linear scan: that regex
 * is quadratic on a long heading line, and note text comes from files anyone can write. @param {string} text
 */
function headingLine(text) {
  for (const line of text.split('\n')) if (line[0] === '#' && (line[1] === ' ' || line[1] === '\t') && line.length >= 3) return line;
  return undefined;
}

/** First `# ` heading, else the file name. @param {string} text @param {string} name */
export function noteTitle(text, name) {
  return docTitle(text, '') || name;
}

/** The first line of body text (after the title), without Markdown markup, cut to `max` characters. */
export function noteSnippet(text, max = 120) {
  const titleLine = headingLine(text);
  for (const raw of text.split('\n')) {
    if (raw === titleLine) continue;
    // only the start of a line can end up in the snippet; the link regexes below are quadratic on very long lines
    const line = raw.slice(0, 2000)
      .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)*/, '')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_~`]+/g, '')
      .trim();
    if (!line || /^(-{3,}|`{3,}|~{3,})$/.test(raw.trim())) continue;
    return line.length > max ? line.slice(0, max - 1).trimEnd() + '…' : line;
  }
  return '';
}

/** Lower-case, Turkish dotless i folded, accents dropped: "ISIK" and "ışık" both become "isik". @param {string} value */
export function foldText(value) {
  return value.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');
}
