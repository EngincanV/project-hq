// Path guards for every MCP tool that builds a path from agent input and writes or deletes there (D8). One place,
// so no tool can forget a rule:
//
// - Segments an agent creates are plain ASCII: letters, digits, `.`, `_`, `-`; no leading dot; no trailing dot;
//   at most 100 characters; never a Windows device name (CON, PRN, AUX, NUL, COM0-9, LPT0-9, with any extension).
//   File systems that fold case or Unicode (macOS APFS, Windows NTFS) map names such as "leſſons.json" (long s) or
//   "ﬆudio.json" (ligature) onto real files; with ASCII-only names that trick is gone.
// - The typed-file guard compares the NFKC + case-folded path, so "Lessons.JSON" or "Production.json" are caught
//   like "lessons.json": typed JSON files (studio.json, lessons.json, character.json, visual.json, production.json,
//   project.json) are changed only through their typed tools.
// Reading keeps working for any existing name (user-made notes may be non-ASCII).
import { classifyStudioPath } from '../../shared/studio/index.mjs';
import { ToolError } from './context.mjs';

/** Basenames with a typed tool, anywhere in the content folder. */
export const TYPED_JSON_FILES = ['project.json', 'studio.json', 'production.json', 'lessons.json', 'character.json', 'visual.json'];

const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/;
const DEVICE = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/;

/**
 * Why `seg` is not a segment an agent may create, or null when it is fine.
 * @param {string} seg
 * @returns {string | null}
 */
export function segmentProblem(seg) {
  if (!SEGMENT.test(seg)) {
    return `"${seg}" must use only ASCII letters, digits, ".", "_" and "-" (at most 100 characters, not starting with a dot)`;
  }
  if (seg.endsWith('.')) return `"${seg}" must not end with a dot`;
  const stem = seg.split('.')[0].toLowerCase();
  if (DEVICE.test(stem)) return `"${seg}" is a reserved device name on Windows`;
  return null;
}

/**
 * The path folded for comparisons: NFKC (ligatures expanded), upper- then lower-cased (long s becomes s).
 * @param {string} rel
 */
export function foldPath(rel) {
  return rel.normalize('NFKC').toUpperCase().toLowerCase();
}

/**
 * Whether a content-relative path is (or folds onto) a typed JSON file.
 * @param {string} rel
 */
export function isTypedPath(rel) {
  const folded = foldPath(rel);
  const base = folded.slice(folded.lastIndexOf('/') + 1);
  return TYPED_JSON_FILES.includes(base) || classifyStudioPath(folded)?.typed === true;
}

/**
 * Throws a ToolError unless every segment of `rel` (or only the segments from index `from` on) may be created by an
 * agent. `existing` paths (exact names from a listing) are accepted as they are, so a user's own file can still be
 * changed.
 * @param {string} rel content-relative path, already through cleanPath / a slug rule
 * @param {{ from?: number, existing?: Iterable<string> }} [opts]
 */
export function requireAgentPath(rel, opts = {}) {
  if (opts.existing && new Set(opts.existing).has(rel)) return rel;
  const segments = rel.split('/');
  for (const seg of segments.slice(opts.from ?? 0)) {
    const problem = segmentProblem(seg);
    if (problem) throw new ToolError(`Invalid name: ${problem}.`, 'invalid_name');
  }
  return rel;
}

/**
 * The full guard for a write or delete an agent asks for: ASCII-strict segments (see requireAgentPath) and never a
 * typed JSON file. `hint` names the tool to use instead.
 * @param {string} rel
 * @param {{ from?: number, existing?: Iterable<string>, hint?: string }} [opts]
 */
export function guardAgentWrite(rel, opts = {}) {
  if (isTypedPath(rel)) {
    throw new ToolError(
      `${rel} is (or names) a file with a typed tool${opts.hint ? ` (${opts.hint})` : ''}; it is not changed as a plain file, so its format and rules stay valid.`,
      'typed_file',
    );
  }
  return requireAgentPath(rel, opts);
}
