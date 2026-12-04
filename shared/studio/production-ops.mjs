// @ts-check
// Edits of a production other than its stages: deliverables, asset references (pointers to files that are not in
// the repo), the log and the plain fields. Pure functions; callers pass `today` / `now`.

/**
 * @import {
 *   AssetInput, AssetRef, DeliverablePatch, DeliverableProgress, FieldsOptions, LogEntry, LogInput, Production,
 *   ProductionFieldsPatch, ProductionLink, ProductionResult, Refusal, StudioFormat, TouchOptions
 * } from './types.mjs'
 */

import { isDateString } from './json.mjs';
import { LOG_LIMIT } from './limits.mjs';
import { isStudioName } from './paths.mjs';
import { isProductionStatus, PRODUCTION_STATUSES, touchProduction as touch } from './production.mjs';
import { refuse } from './result.mjs';
import { isStagePassed } from './stages.mjs';

/**
 * Updates the progress of a deliverable of the format.
 * @param {Production} production
 * @param {StudioFormat | undefined} format
 * @param {string} deliverableId
 * @param {DeliverablePatch} patch
 * @param {TouchOptions} [options]
 * @returns {ProductionResult}
 */
export function setDeliverable(production, format, deliverableId, patch, { today } = {}) {
  if (!format) return refuse('unknown_format', `The production's format "${production.format}" does not exist.`);
  if (!format.deliverables?.some((d) => d.id === deliverableId)) {
    return refuse('unknown_deliverable', `The format "${format.name}" has no deliverable "${deliverableId}".`);
  }
  /** @type {DeliverableProgress} */
  const progress = { ...production.deliverables?.[deliverableId] };
  if (patch.done !== undefined) progress.done = patch.done === true;
  for (const key of /** @type {const} */ (['url', 'note'])) {
    const value = patch[key];
    if (value === undefined) continue;
    if (value && value.trim()) progress[key] = value.trim();
    else delete progress[key];
  }
  return {
    ok: true,
    production: touch({ ...production, deliverables: { ...production.deliverables, [deliverableId]: progress } }, today),
  };
}

/**
 * The next free asset id, "a-<n>".
 * @param {readonly { id: string }[] | undefined} assets
 * @returns {string}
 */
export function nextAssetId(assets) {
  let max = 0;
  for (const a of assets ?? []) {
    const m = /^a-(\d+)$/.exec(a.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `a-${max + 1}`;
}

/**
 * Validates an asset input and builds the AssetRef of a NEW entry (shared with character sets).
 * @param {readonly AssetRef[] | undefined} assets existing assets (for the id)
 * @param {AssetInput} input
 * @returns {{ ok: true; asset: AssetRef } | Refusal}
 */
export function buildAssetRef(assets, input) {
  const uri = input.uri?.trim() ?? '';
  if (!uri) return refuse('invalid_asset', 'An asset needs a uri: an https URL or a path where the file lives.');
  if (/^data:/i.test(uri) || uri.length > 2048) {
    return refuse('invalid_asset', 'An asset uri must point at the file (URL or path); the file itself is not stored.');
  }
  if (input.id !== undefined && !isStudioName(input.id)) {
    return refuse('invalid_id', `"${input.id}" is not a valid asset id (lower-case letters, digits and dashes).`);
  }
  /** @type {AssetRef} */
  const asset = {
    id: input.id ?? nextAssetId(assets),
    kind: input.kind?.trim() || 'other',
    label: input.label?.trim() || uri,
    uri,
  };
  if (input.size?.trim()) asset.size = input.size.trim();
  if (input.note?.trim()) asset.note = input.note.trim();
  return { ok: true, asset };
}

/**
 * Adds an asset to a list, or updates the entry with the same id. The update rule for the optional fields:
 * a field that is `undefined` (left out) keeps the stored value; `null` or a blank string clears it (`size`,
 * `note`) or resets it to its default (`kind` -> "other", `label` -> the uri). `uri` is always required.
 * Keys of the stored entry the app does not know survive.
 * @param {readonly AssetRef[] | undefined} assets
 * @param {AssetInput} input
 * @returns {{ ok: true; assets: AssetRef[] } | Refusal}
 */
export function upsertAssetRef(assets, input) {
  const built = buildAssetRef(assets, input);
  if (!built.ok) return built;
  const list = assets ?? [];
  const index = list.findIndex((a) => a.id === built.asset.id);
  if (index < 0) return { ok: true, assets: [...list, built.asset] };
  /** @type {AssetRef} */
  const entry = { ...list[index], uri: built.asset.uri };
  for (const key of /** @type {const} */ (['kind', 'label', 'size', 'note'])) {
    if (input[key] === undefined) continue;
    if (built.asset[key] === undefined) delete entry[key];
    else entry[key] = /** @type {string} */ (built.asset[key]);
  }
  return { ok: true, assets: list.map((a, i) => (i === index ? entry : a)) };
}

/**
 * Attaches an asset reference (a pointer to a file that is not in the repo). Without an id a new one is made; with
 * the id of an attached asset, that entry is updated in place by the rule of `upsertAssetRef` (left out = keep,
 * null or "" = clear).
 * @param {Production} production
 * @param {AssetInput} input
 * @param {TouchOptions} [options]
 * @returns {ProductionResult}
 */
export function attachAsset(production, input, { today } = {}) {
  const result = upsertAssetRef(production.assets, input);
  if (!result.ok) return result;
  return { ok: true, production: touch({ ...production, assets: result.assets }, today) };
}

/**
 * Removes an asset reference (no-op for an unknown id). Removing the last one removes the `assets` key.
 * @param {Production} production
 * @param {string} assetId
 * @param {TouchOptions} [options]
 * @returns {Production}
 */
export function removeAsset(production, assetId, { today } = {}) {
  if (!production.assets?.some((a) => a.id === assetId)) return production;
  /** @type {Production} */
  const next = { ...production, assets: production.assets.filter((a) => a.id !== assetId) };
  if (!next.assets?.length) delete next.assets;
  return touch(next, today);
}

/**
 * Appends a log entry (newest last); the log keeps its newest LOG_LIMIT entries.
 * @param {Production} production
 * @param {LogInput} input
 * @returns {ProductionResult}
 */
export function addLog(production, { by, text: body, now, today }) {
  const t = body?.trim();
  if (!t) return refuse('invalid_log', 'A log entry needs text.');
  /** @type {LogEntry} */
  const entry = { at: now, by: by === 'user' ? 'user' : 'agent', text: t };
  const log = [...(production.log ?? []), entry].slice(-LOG_LIMIT);
  return { ok: true, production: touch({ ...production, log }, today ?? now.slice(0, 10)) };
}

/**
 * Edits the plain fields of a production. Dates must be YYYY-MM-DD, `visual` and `characters` set ids, links need
 * a url. Refusals (nothing is changed): invalid_field; gate_pending when `status: 'done'` is asked while a gated
 * stage of `format` (when given) is not approved or skipped, for anyone.
 * @param {Production} production
 * @param {ProductionFieldsPatch} patch
 * @param {FieldsOptions} [options]
 * @returns {ProductionResult}
 */
export function updateProductionFields(production, patch, { today, format } = {}) {
  /** @type {Record<string, unknown>} */
  const next = { ...production };
  if (patch.title !== undefined) {
    if (!patch.title.trim()) return refuse('invalid_field', 'The title cannot be empty.');
    next.title = patch.title.trim();
  }
  if (patch.status !== undefined) {
    if (!isProductionStatus(patch.status)) {
      return refuse('invalid_field', `"${patch.status}" is not a status (use ${PRODUCTION_STATUSES.join(', ')}).`);
    }
    if (patch.status === 'done' && format && production.status !== 'done') {
      const open = format.stages.filter((s) => s.gate && !isStagePassed(production, s));
      if (open.length) {
        return refuse(
          'gate_pending',
          `"${production.title}" cannot be marked done: the gated stage(s) ${open.map((s) => `"${s.name}"`).join(', ')} are not approved. Ask the user to approve them.`,
        );
      }
    }
    next.status = patch.status;
  }
  if (patch.summary !== undefined) next.summary = patch.summary?.trim() || undefined;
  for (const key of /** @type {const} */ (['due', 'published'])) {
    const value = patch[key];
    if (value === undefined) continue;
    if (value && !isDateString(value)) return refuse('invalid_field', `${key} must be a date written as YYYY-MM-DD.`);
    next[key] = value || undefined;
  }
  if (patch.visual !== undefined) {
    if (patch.visual && !isStudioName(patch.visual)) return refuse('invalid_field', `"${patch.visual}" is not a visual set id.`);
    next.visual = patch.visual || undefined;
  }
  if (patch.characters !== undefined) {
    const list = patch.characters ?? [];
    const bad = list.find((c) => !isStudioName(c));
    if (bad !== undefined) return refuse('invalid_field', `"${bad}" is not a character set id.`);
    next.characters = list.length ? [...new Set(list)] : undefined;
  }
  if (patch.links !== undefined) {
    const list = patch.links ?? [];
    /** @type {ProductionLink[]} */
    const links = [];
    for (const link of list) {
      const url = link?.url?.trim();
      if (!url) return refuse('invalid_field', 'Every link needs a url.');
      links.push({ ...link, label: link.label?.trim() || url, url });
    }
    next.links = links.length ? links : undefined;
  }
  for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
  return { ok: true, production: touch(/** @type {Production} */ (/** @type {unknown} */ (next)), today) };
}
