// @ts-check
// productions/<id>/production.json (Production): parse, serialise, merge-on-save and creation. Parsing never
// throws: invalid entries are dropped, invalid enums coerced, unknown keys kept at every level. Stage operations and
// the gate rule live in stages.mjs; the other edits in production-ops.mjs.

/**
 * @import {
 *   AssetRef, DeliverableProgress, LogEntry, NewProductionInput, Production, ProductionLink, ProductionStatus,
 *   StageProgress, StageState
 * } from './types.mjs'
 */

import {
  isDateString,
  isPlainObject,
  mergeJsonText,
  parseJsonObject,
  parseList,
  serializeJson,
  stringList,
  text,
  withKnown,
} from './json.mjs';
import { LOG_LIMIT } from './limits.mjs';
import { isStudioName } from './paths.mjs';

/** @type {readonly StageState[]} */
export const STAGE_STATES = Object.freeze(['todo', 'doing', 'review', 'approved', 'done', 'skipped']);
/** @type {readonly ProductionStatus[]} */
export const PRODUCTION_STATUSES = Object.freeze(['active', 'paused', 'done', 'archived']);

const PRODUCTION_KEYS = Object.freeze([
  'schema',
  'title',
  'format',
  'status',
  'stage',
  'created',
  'updated',
  'due',
  'published',
  'summary',
  'visual',
  'characters',
  'stages',
  'deliverables',
  'assets',
  'links',
  'log',
]);

/**
 * @param {unknown} value
 * @returns {value is StageState}
 */
export function isStageState(value) {
  return typeof value === 'string' && /** @type {readonly string[]} */ (STAGE_STATES).includes(value);
}

/**
 * @param {unknown} value
 * @returns {value is ProductionStatus}
 */
export function isProductionStatus(value) {
  return typeof value === 'string' && /** @type {readonly string[]} */ (PRODUCTION_STATUSES).includes(value);
}

// ---- Parse / serialise --------------------------------------------------------------------------------------------

/**
 * @param {unknown} value
 * @returns {StageProgress | null}
 */
function parseStageProgress(value) {
  if (!isPlainObject(value)) return null;
  const { state, checks, note, approvedAt } = value;
  return withKnown(value, {
    state: isStageState(state) ? state : /** @type {StageState} */ ('todo'),
    checks: Array.isArray(checks) ? normalizeChecks(checks) : undefined,
    note: text(note),
    approvedAt: text(approvedAt),
  });
}

/**
 * Ticked checklist texts: the non-blank strings, unique, in file order (anything else is dropped).
 * @param {readonly unknown[]} checks
 * @returns {string[]}
 */
function normalizeChecks(checks) {
  /** @type {Set<string>} */
  const set = new Set();
  for (const c of checks) if (typeof c === 'string' && c.trim()) set.add(c);
  return [...set];
}

/**
 * @param {unknown} value
 * @returns {DeliverableProgress | null}
 */
function parseDeliverableProgress(value) {
  if (!isPlainObject(value)) return null;
  const { done, url, note } = value;
  return withKnown(value, { done: typeof done === 'boolean' ? done : undefined, url: text(url), note: text(note) });
}

/**
 * Parses one AssetRef (shared with character sets). Needs an id and a uri.
 * @param {unknown} value
 * @returns {AssetRef | null}
 */
export function parseAssetRef(value) {
  if (!isPlainObject(value)) return null;
  const id = text(value.id);
  const uri = text(value.uri);
  if (!id || !uri) return null;
  return withKnown(value, {
    id,
    kind: text(value.kind) ?? 'other',
    label: text(value.label) ?? uri,
    uri,
    size: text(value.size),
    note: text(value.note),
  });
}

/**
 * @param {unknown} value
 * @returns {ProductionLink | null}
 */
function parseLink(value) {
  if (!isPlainObject(value)) return null;
  const url = text(value.url);
  if (!url) return null;
  return withKnown(value, { label: text(value.label) ?? url, url });
}

/**
 * @param {unknown} value
 * @returns {LogEntry | null}
 */
function parseLogEntry(value) {
  if (!isPlainObject(value)) return null;
  const body = text(value.text);
  if (!body) return null;
  return withKnown(value, {
    at: typeof value.at === 'string' ? value.at : '',
    // An unknown author is recorded as the agent: the less trusted of the two.
    by: value.by === 'user' ? /** @type {const} */ ('user') : /** @type {const} */ ('agent'),
    text: body,
  });
}

/**
 * @template T
 * @param {unknown} value
 * @param {(v: unknown) => T | null} parseEntry
 * @returns {Record<string, T>}
 */
function parseRecord(value, parseEntry) {
  /** @type {Record<string, T>} */
  const out = {};
  if (!isPlainObject(value)) return out;
  for (const [key, entry] of Object.entries(value)) {
    if (key === '__proto__') continue; // would set the prototype instead of a key
    const parsed = parseEntry(entry);
    if (parsed) out[key] = parsed;
  }
  return out;
}

/**
 * Parses production.json. Returns null (never throws) when the text is not a JSON object. A missing title, format
 * or stage becomes '', an invalid status 'active', an invalid created date ''; invalid optional fields and
 * invalid list entries are left out; unknown keys are kept at every level. The log keeps its newest LOG_LIMIT
 * entries.
 * @param {string} textValue
 * @returns {Production | null}
 */
export function parseProduction(textValue) {
  const data = parseJsonObject(textValue);
  if (!data) return null;
  const { title, format, status, stage, created, updated, due, published, summary, visual, characters } = data;
  const { stages, deliverables, assets, links, log } = data;
  return withKnown(data, {
    schema: /** @type {const} */ (1),
    title: typeof title === 'string' ? title : '',
    format: typeof format === 'string' ? format : '',
    status: isProductionStatus(status) ? status : /** @type {ProductionStatus} */ ('active'),
    stage: typeof stage === 'string' ? stage : '',
    created: isDateString(created) ? created : '',
    updated: isDateString(updated) ? updated : undefined,
    due: isDateString(due) ? due : undefined,
    published: isDateString(published) ? published : undefined,
    summary: text(summary),
    visual: text(visual),
    characters: Array.isArray(characters) ? stringList(characters) : undefined,
    stages: stages !== undefined ? parseRecord(stages, parseStageProgress) : undefined,
    deliverables: deliverables !== undefined ? parseRecord(deliverables, parseDeliverableProgress) : undefined,
    assets: Array.isArray(assets) ? parseList(assets, parseAssetRef) : undefined,
    links: Array.isArray(links) ? parseList(links, parseLink) : undefined,
    log: Array.isArray(log) ? parseList(log, parseLogEntry).slice(-LOG_LIMIT) : undefined,
  });
}

/**
 * @param {Production} production
 * @returns {string}
 */
export function serializeProduction(production) {
  return serializeJson({ ...production, schema: 1 });
}

/**
 * The text to write for `next`, merged into the production.json read from disk so unknown keys survive.
 * @param {string | null | undefined} existingText
 * @param {Production} next
 * @returns {string}
 */
export function mergeProductionText(existingText, next) {
  return mergeJsonText(existingText, next, parseProduction, PRODUCTION_KEYS);
}

/**
 * Sets `updated` to `today` when given (operations that change a production call it).
 * @param {Production} production
 * @param {string | undefined} today YYYY-MM-DD
 * @returns {Production}
 */
export function touchProduction(production, today) {
  return today ? { ...production, updated: today } : production;
}

// ---- Create -------------------------------------------------------------------------------------------------------

/**
 * A new production of a format: status active, current stage = the first stage, every stage `todo`. The input is
 * expected to be valid: optional values that are not (a `due` that is not a date, bad set ids) are left out. Use
 * `scaffoldProduction`, which refuses an invalid `due`, to create one from user or agent input.
 * @param {NewProductionInput} input
 * @returns {Production}
 */
export function createProduction({ title, format, today, summary, due, visual, characters }) {
  /** @type {Record<string, StageProgress>} */
  const stages = {};
  for (const s of format.stages) stages[s.id] = { state: 'todo' };
  /** @type {Production} */
  const p = {
    schema: 1,
    title: title.trim(),
    format: format.id,
    status: 'active',
    stage: format.stages[0]?.id ?? '',
    created: today,
    updated: today,
  };
  if (summary?.trim()) p.summary = summary.trim();
  if (isDateString(due)) p.due = due;
  if (visual && isStudioName(visual)) p.visual = visual;
  if (characters?.length) p.characters = characters.filter((c) => isStudioName(c));
  p.stages = stages;
  return p;
}
