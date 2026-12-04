// Shared pieces of the MCP tool definitions: argument schemas, annotations and small formatting helpers.
import { ToolError } from '../context.mjs';
import { projectPath } from '../model/projects.mjs';

/** A project folder name. Strict enough to never be a path, loose enough for hand-made folders. */
export const PROJECT_SLUG = '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$';

export const projectArg = {
  type: 'string',
  pattern: PROJECT_SLUG,
  description: 'Project slug (its folder name under projects/), as returned by project_list or hq_overview.',
};

export const expectedHashArg = {
  type: 'string',
  pattern: '^[0-9a-fA-F]{64}$',
  description:
    'Optional. The hash returned when you read this file. When given, the write is refused if the file changed since (someone edited it in the app). Recommended whenever you edit something you read earlier.',
};

export const dateArg = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'A day, YYYY-MM-DD.' };

/** Annotation presets. */
export const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true };
export const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false };
export const WRITE_IDEMPOTENT = { readOnlyHint: false, destructiveHint: false, idempotentHint: true };
export const DESTRUCTIVE = { readOnlyHint: false, destructiveHint: true, idempotentHint: false };

/** A strict object schema. @param {Record<string, any>} properties @param {string[]} [required] */
export function objectSchema(properties, required = []) {
  return { type: 'object', properties, required, additionalProperties: false };
}

/** The project's milestone ids (for `@tag` handling). @param {Record<string, any>} meta */
export function milestoneIds(meta) {
  return new Set((meta.milestones ?? []).map((m) => m.id));
}

/** Path of a project's roadmap. @param {string} slug */
export const roadmapPath = (slug) => projectPath(slug, 'roadmap.md');

/** Throws a ToolError when `value` is not a real calendar date. @param {string} value @param {string} name */
export function requireDate(value, name, isDateKey) {
  if (!isDateKey(value)) throw new ToolError(`${name} "${value}" is not a valid date (YYYY-MM-DD).`, 'invalid_date');
}

/** `key: value` lines for a compact text summary, skipping empty values. */
export function lines(pairs) {
  return pairs
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
}

/** Cuts `text` to `max` characters with an ellipsis. */
export function clip(text, max = 160) {
  return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text;
}
