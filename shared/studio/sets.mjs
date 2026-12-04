// @ts-check
// Character sets (characters/<id>/character.json) and visual sets (visuals/<id>/visual.json): parse, serialise,
// merge-on-save and pure edits of their image entries, palette rows, font rows and external asset references.
// Images live as small files next to the JSON; heavy files are only referenced (AssetRef).

/**
 * @import { AssetInput, CharacterSet, FontRole, PaletteColor, Refusal, SetImage, VisualSet } from './types.mjs'
 */

import { isPlainObject, mergeJsonText, parseJsonObject, parseList, serializeJson, text, withKnown } from './json.mjs';
import { upsertAssetRef } from './production-ops.mjs';
import { parseAssetRef } from './production.mjs';

const CHARACTER_KEYS = Object.freeze(['schema', 'name', 'description', 'images', 'external']);
const VISUAL_KEYS = Object.freeze(['schema', 'name', 'description', 'palette', 'fonts', 'images']);

/**
 * @param {unknown} value
 * @returns {SetImage | null}
 */
function parseSetImage(value) {
  if (!isPlainObject(value)) return null;
  const file = text(value.file);
  if (!file) return null;
  return withKnown(value, { file, label: text(value.label), note: text(value.note) });
}

/**
 * @param {unknown} value
 * @returns {PaletteColor | null}
 */
function parsePaletteColor(value) {
  if (!isPlainObject(value)) return null;
  const name = text(value.name);
  const color = text(value.value);
  return name && color ? withKnown(value, { name, value: color }) : null;
}

/**
 * @param {unknown} value
 * @returns {FontRole | null}
 */
function parseFontRole(value) {
  if (!isPlainObject(value)) return null;
  const role = text(value.role);
  const family = text(value.family);
  return role && family ? withKnown(value, { role, family }) : null;
}

/**
 * Parses character.json. Returns null (never throws) when the text is not a JSON object; a missing name becomes ''.
 * @param {string} textValue
 * @returns {CharacterSet | null}
 */
export function parseCharacterSet(textValue) {
  const data = parseJsonObject(textValue);
  if (!data) return null;
  const { name, images, external } = data;
  return withKnown(data, {
    schema: /** @type {const} */ (1),
    name: typeof name === 'string' ? name : '',
    description: text(data.description),
    images: Array.isArray(images) ? parseList(images, parseSetImage) : undefined,
    external: Array.isArray(external) ? parseList(external, parseAssetRef) : undefined,
  });
}

/**
 * Parses visual.json. Returns null (never throws) when the text is not a JSON object; a missing name becomes ''.
 * @param {string} textValue
 * @returns {VisualSet | null}
 */
export function parseVisualSet(textValue) {
  const data = parseJsonObject(textValue);
  if (!data) return null;
  const { name, palette, fonts, images } = data;
  return withKnown(data, {
    schema: /** @type {const} */ (1),
    name: typeof name === 'string' ? name : '',
    description: text(data.description),
    palette: Array.isArray(palette) ? parseList(palette, parsePaletteColor) : undefined,
    fonts: Array.isArray(fonts) ? parseList(fonts, parseFontRole) : undefined,
    images: Array.isArray(images) ? parseList(images, parseSetImage) : undefined,
  });
}

/** @param {CharacterSet} set */
export const serializeCharacterSet = (set) => serializeJson({ ...set, schema: 1 });
/** @param {VisualSet} set */
export const serializeVisualSet = (set) => serializeJson({ ...set, schema: 1 });

/**
 * The text to write for `next`, merged into the character.json read from disk so unknown keys survive.
 * @param {string | null | undefined} existingText
 * @param {CharacterSet} next
 * @returns {string}
 */
export function mergeCharacterSetText(existingText, next) {
  return mergeJsonText(existingText, next, parseCharacterSet, CHARACTER_KEYS);
}

/**
 * The text to write for `next`, merged into the visual.json read from disk so unknown keys survive.
 * @param {string | null | undefined} existingText
 * @param {VisualSet} next
 * @returns {string}
 */
export function mergeVisualSetText(existingText, next) {
  return mergeJsonText(existingText, next, parseVisualSet, VISUAL_KEYS);
}

/**
 * @param {string} name
 * @param {string} [description]
 * @returns {CharacterSet}
 */
export function createCharacterSet(name, description) {
  return { schema: 1, name: name.trim(), ...(description?.trim() ? { description: description.trim() } : {}) };
}

/**
 * @param {string} name
 * @param {string} [description]
 * @returns {VisualSet}
 */
export function createVisualSet(name, description) {
  return { schema: 1, name: name.trim(), ...(description?.trim() ? { description: description.trim() } : {}) };
}

// ---- Images (both kinds) ------------------------------------------------------------------------------------------

/**
 * Adds an image entry, or updates the entry with the same file name (label and note are replaced; empty clears).
 * @template {CharacterSet | VisualSet} S
 * @param {S} set
 * @param {SetImage} image
 * @returns {S}
 */
export function upsertSetImage(set, image) {
  const list = set.images ?? [];
  /** @type {SetImage} */
  const entry = { ...list.find((i) => i.file === image.file), ...image };
  for (const key of /** @type {const} */ (['label', 'note'])) {
    if (!entry[key]?.trim()) delete entry[key];
  }
  const exists = list.some((i) => i.file === image.file);
  return { ...set, images: exists ? list.map((i) => (i.file === image.file ? entry : i)) : [...list, entry] };
}

/**
 * Removes the image entry of a file (the file itself is the caller's to delete).
 * @template {CharacterSet | VisualSet} S
 * @param {S} set
 * @param {string} file
 * @returns {S}
 */
export function removeSetImage(set, file) {
  return withList(set, 'images', (set.images ?? []).filter((i) => i.file !== file));
}

/**
 * `set` with `key` set to `list`, or without the key when the list is empty (optional lists never stay as `[]`).
 * @template {object} S
 * @param {S} set
 * @param {string} key
 * @param {readonly unknown[]} list
 * @returns {S}
 */
function withList(set, key, list) {
  const copy = /** @type {Record<string, unknown>} */ ({ ...set });
  if (list.length) copy[key] = list;
  else delete copy[key];
  return /** @type {S} */ (copy);
}

// ---- Palette and fonts (visual sets) ------------------------------------------------------------------------------

/**
 * @template T
 * @param {readonly T[]} list
 * @param {number} index
 * @param {T} value
 * @returns {T[]}
 */
function replaceAt(list, index, value) {
  return list.map((item, i) => (i === index ? value : item));
}

/**
 * @param {VisualSet} set
 * @param {PaletteColor} color
 * @returns {VisualSet}
 */
export function addPaletteColor(set, color) {
  return { ...set, palette: [...(set.palette ?? []), color] };
}

/**
 * @param {VisualSet} set
 * @param {number} index
 * @param {Partial<PaletteColor>} patch
 * @returns {VisualSet}
 */
export function updatePaletteColor(set, index, patch) {
  const list = set.palette ?? [];
  if (!list[index]) return set;
  return { ...set, palette: replaceAt(list, index, { ...list[index], ...patch }) };
}

/**
 * @param {VisualSet} set
 * @param {number} index
 * @returns {VisualSet}
 */
export function removePaletteColor(set, index) {
  return withList(set, 'palette', (set.palette ?? []).filter((_, i) => i !== index));
}

/**
 * @param {VisualSet} set
 * @param {FontRole} font
 * @returns {VisualSet}
 */
export function addFont(set, font) {
  return { ...set, fonts: [...(set.fonts ?? []), font] };
}

/**
 * @param {VisualSet} set
 * @param {number} index
 * @param {Partial<FontRole>} patch
 * @returns {VisualSet}
 */
export function updateFont(set, index, patch) {
  const list = set.fonts ?? [];
  if (!list[index]) return set;
  return { ...set, fonts: replaceAt(list, index, { ...list[index], ...patch }) };
}

/**
 * @param {VisualSet} set
 * @param {number} index
 * @returns {VisualSet}
 */
export function removeFont(set, index) {
  return withList(set, 'fonts', (set.fonts ?? []).filter((_, i) => i !== index));
}

// ---- External assets (character sets) -----------------------------------------------------------------------------

/**
 * Attaches a reference to a file that is not in the repo (e.g. a large source photo). Same rules as
 * production assets (`upsertAssetRef`): without an id a new one is made, a known id updates that entry
 * (left out = keep, null or "" = clear).
 * @param {CharacterSet} set
 * @param {AssetInput} input
 * @returns {{ ok: true; set: CharacterSet } | Refusal}
 */
export function attachCharacterAsset(set, input) {
  const result = upsertAssetRef(set.external, input);
  if (!result.ok) return result;
  return { ok: true, set: { ...set, external: result.assets } };
}

/**
 * Removes an external asset; removing the last one removes the `external` key.
 * @param {CharacterSet} set
 * @param {string} assetId
 * @returns {CharacterSet}
 */
export function removeCharacterAsset(set, assetId) {
  return withList(set, 'external', (set.external ?? []).filter((a) => a.id !== assetId));
}
