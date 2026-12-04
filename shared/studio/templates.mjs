// @ts-check
// Templates and scaffolding: `{{placeholder}}` rendering and the files a new production starts with (production.json
// plus one text file per artefact of its format, from a template or as a `# <title>` stub).

/** @import { ArtifactIndexEntry, ScaffoldInput, ScaffoldResult, StudioFormat, TemplateVars } from './types.mjs' */

import { checkStudioFile } from './limits.mjs';
import { isStudioFileName, isStudioName, PRODUCTION_FILE } from './paths.mjs';
import { createProduction, serializeProduction } from './production.mjs';
import { findFormat } from './config.mjs';
import { isDateString } from './json.mjs';
import { refuse } from './result.mjs';

/**
 * Replaces `{{name}}` (spaces inside the braces allowed) with `vars[name]`. Placeholders without a value are left
 * untouched, so a template can carry hints for the user (e.g. `{{hook}}`).
 * @param {string} template
 * @param {TemplateVars} vars
 * @returns {string}
 */
export function renderTemplate(template, vars) {
  return template.replace(/\{\{\s*([a-zA-Z][\w-]*)\s*\}\}/g, (match, name) => {
    const value = Object.hasOwn(vars, name) ? vars[name] : undefined;
    return typeof value === 'string' ? value : match;
  });
}

/**
 * Whether an artefact file name can be scaffolded: a plain text-file name other than production.json.
 * @param {string} file
 * @returns {boolean}
 */
function isArtifactFile(file) {
  const check = checkStudioFile(file, 0);
  return isStudioFileName(file) && check.ok && check.type === 'text' && file !== PRODUCTION_FILE;
}

/**
 * The files of a new production, relative to its folder: `production.json` and one file per artefact of the format.
 * An artefact with a template that exists in `templates` gets the rendered template (vars: title, date, format =
 * the format's name, slug = the production id); any other gets `# <artefact title>`. Artefacts with an invalid
 * file name are skipped. Refusals: unknown_format, invalid_id, invalid_field (empty title, `due` that is not a
 * YYYY-MM-DD date; an empty `due` means none).
 * @param {ScaffoldInput} input
 * @returns {ScaffoldResult}
 */
export function scaffoldProduction({ config, formatId, title, id, today, templates, summary, due }) {
  const format = findFormat(config, formatId);
  if (!format) return refuse('unknown_format', `There is no format "${formatId}".`);
  if (!isStudioName(id)) {
    return refuse('invalid_id', `"${id}" is not a valid production id (lower-case letters, digits and dashes).`);
  }
  if (!title.trim()) return refuse('invalid_field', 'A production needs a title.');
  // same rule and message as updateProductionFields: an invalid date is refused, never dropped silently
  if (due && !isDateString(due)) return refuse('invalid_field', 'due must be a date written as YYYY-MM-DD.');
  const production = createProduction({ title, format, today, summary, due });
  /** @type {Record<string, string>} */
  const files = { [PRODUCTION_FILE]: serializeProduction(production) };
  const vars = { title: production.title, date: today, format: format.name, slug: id };
  for (const artifact of format.artifacts ?? []) {
    if (!isArtifactFile(artifact.file) || Object.hasOwn(files, artifact.file)) continue;
    const template = artifact.template && Object.hasOwn(templates, artifact.template) ? templates[artifact.template] : undefined;
    files[artifact.file] = template !== undefined ? renderTemplate(template, vars) : `# ${artifact.title}\n`;
  }
  return { ok: true, production, files };
}

/**
 * The artefacts of a format with whether each exists among `files` (names inside the production folder).
 * @param {StudioFormat | undefined} format
 * @param {Iterable<string>} files
 * @returns {ArtifactIndexEntry[]}
 */
export function listArtifacts(format, files) {
  const present = new Set(files);
  return (format?.artifacts ?? []).map((a) => ({ ...a, exists: present.has(a.file) }));
}
