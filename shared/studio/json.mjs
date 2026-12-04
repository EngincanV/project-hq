// @ts-check
// Small JSON helpers for the Studio parsers: reading a file as a plain object, field coercion, serialising, and
// merging a save into the object on disk so keys the app does not know about survive.

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
export function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Parses JSON text into a plain object. Anything else (invalid JSON, an array, a number, null) gives null.
 * @param {string | null | undefined} text
 * @returns {Record<string, unknown> | null}
 */
export function parseJsonObject(text) {
  if (typeof text !== 'string') return null;
  try {
    const value = JSON.parse(text);
    return isPlainObject(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * 2-space JSON with a trailing newline (the format of every JSON file in the content repo).
 * @param {unknown} value
 * @returns {string}
 */
export function serializeJson(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

/**
 * A real calendar date written as `YYYY-MM-DD` (so `2026-02-30` is not one).
 * @param {unknown} value
 * @returns {value is string}
 */
export function isDateString(value) {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * An ISO 8601 date-time as produced by `Date.prototype.toISOString` (offsets and missing milliseconds accepted).
 * @param {unknown} value
 * @returns {value is string}
 */
export function isIsoTime(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value) &&
    isDateString(value.slice(0, 10))
  );
}

/**
 * Builds a parsed object from the raw object read from disk and the cleaned values of the keys the parser knows.
 * Keys keep the order they have in the file (so load -> save writes the same text and git diffs stay small):
 * unknown keys are copied as they are, known keys take their cleaned value (an undefined value leaves the key out),
 * and known keys the file did not have are appended in the order of `known`.
 * @template {Record<string, unknown>} K
 * @param {Record<string, unknown>} raw
 * @param {K} known
 * @returns {K}
 */
export function withKnown(raw, known) {
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const key of Object.keys(raw)) {
    if (key === '__proto__') continue; // a JSON key that would set the prototype of `out`
    const value = Object.hasOwn(known, key) ? known[key] : raw[key];
    if (value !== undefined) out[key] = value;
  }
  for (const [key, value] of Object.entries(known)) {
    if (value !== undefined && !Object.hasOwn(raw, key)) out[key] = value;
  }
  return /** @type {K} */ (out);
}

/**
 * A non-empty (after trimming) string, else undefined.
 * @param {unknown} value
 * @returns {string | undefined}
 */
export function text(value) {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/**
 * The string values of an array (non-empty ones), else [].
 * @param {unknown} value
 * @returns {string[]}
 */
export function stringList(value) {
  return Array.isArray(value) ? value.filter((v) => typeof v === 'string' && v.trim() !== '') : [];
}

/**
 * The entries of an array that `parseEntry` accepts (it returns null for the ones to drop); a non-array gives [].
 * @template T
 * @param {unknown} value
 * @param {(v: unknown) => T | null} parseEntry
 * @returns {T[]}
 */
export function parseList(value, parseEntry) {
  if (!Array.isArray(value)) return [];
  /** @type {T[]} */
  const out = [];
  for (const entry of value) {
    const parsed = parseEntry(entry);
    if (parsed) out.push(parsed);
  }
  return out;
}

/**
 * Deep equality for JSON values.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
export function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Removes the keys whose value is undefined (so `{...obj, key: undefined}` clears a key in the output).
 * @template {Record<string, unknown>} T
 * @param {T} obj
 * @returns {T}
 */
export function dropUndefined(obj) {
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const [key, value] of Object.entries(obj)) if (value !== undefined) out[key] = value;
  return /** @type {T} */ (out);
}

/**
 * Merges the object an app is about to save into the object stored on disk and serialises the result.
 *
 * - Unknown keys of the stored object survive (top level; nested unknown keys survive because the parsers keep
 *   them, so they are part of `next`).
 * - A known key missing from `next` (or undefined) is removed: that is how an optional field is cleared.
 * - A known key whose array / object value equals what the parser made of the stored value keeps the stored value
 *   as written, so invalid hand-written entries the parser dropped are not lost by an unrelated save (the same
 *   rule as `saveProjectMeta` for milestones).
 *
 * @param {string | null | undefined} existingText
 * @param {object} next
 * @param {(text: string) => object | null} parse
 * @param {readonly string[]} knownKeys
 * @returns {string}
 */
export function mergeJsonText(existingText, next, parse, knownKeys) {
  const raw = parseJsonObject(existingText) ?? {};
  const parsed = /** @type {Record<string, unknown> | null} */ (existingText ? parse(existingText) : null);
  const nextObj = /** @type {Record<string, unknown>} */ (next);
  /** @type {Record<string, unknown>} */
  const merged = { ...raw, ...nextObj, schema: 1 };
  for (const key of knownKeys) {
    if (key === 'schema') continue;
    const value = nextObj[key];
    if (value === undefined) {
      delete merged[key];
      continue;
    }
    if (parsed && value !== null && typeof value === 'object' && key in raw && sameJson(value, parsed[key])) {
      merged[key] = raw[key];
    }
  }
  return serializeJson(dropUndefined(merged));
}
