// Shared pieces of the Studio MCP tools: argument schemas, loading studio.json / productions / sets, the storage
// budget, refusal wording and the one helper every production mutation goes through (changeProduction: read the
// production and studio.json in one queue slot, apply a shared operation as `by: 'agent'`, append a log entry,
// merge-save). All Studio logic (parsing, the gate rule, limits, kits) comes from shared/studio.
import {
  addLog,
  charactersDir,
  classifyStudioPath,
  findFormat,
  isGuidanceLocked,
  isStudioName,
  KIT_IDS,
  mergeProductionText,
  parseCharacterSet,
  parseProduction,
  parseStudioConfig,
  parseVisualSet,
  productionDir,
  productionPath,
  productionsDir,
  STUDIO_BUDGET_BYTES,
  studioConfigPath,
  studioDir,
  studioUsage,
  touchProduction,
  visualsDir,
  CHARACTER_FILE,
  VISUAL_FILE,
} from '../../../shared/studio/index.mjs';
import { ToolError } from '../context.mjs';

/** Limits the tools enforce that tests may lower (the budget would otherwise need 100 MB of fixtures). */
export const STUDIO_LIMITS = { budget: STUDIO_BUDGET_BYTES };

export const STUDIO_NAME = '^[a-z0-9][a-z0-9-]{0,59}$';

/** @param {string} what @param {string} [extra] */
export const nameArg = (what, extra = '') => ({
  type: 'string',
  pattern: STUDIO_NAME,
  description: `${what}: lower-case letters, digits and dashes (the slug rule).${extra ? ' ' + extra : ''}`,
});

export const productionArg = nameArg('Production id', 'As returned by studio_production_list or studio_production_create.');
export const stageArg = nameArg('Stage id', 'As listed under the format in studio_overview or studio_production_get. Default: the production\'s current stage.');

/** A file inside a production folder: up to 4 plain segments, e.g. "script.md" or "voice/lines.tsv". */
export const ARTIFACT_FILE = '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}(?:/[A-Za-z0-9][A-Za-z0-9._-]{0,99}){0,3}$';

/** Builds the agent's options for a shared operation (time from the context's clock). @param {import('../context.mjs').ToolContext} ctx */
export const agentAct = (ctx) => ({ by: /** @type {const} */ ('agent'), now: ctx.now(), today: ctx.today() });

/** Message of a project without Studio. @param {string} slug */
export function notSetUp(slug) {
  return new ToolError(
    `Studio is not set up in project "${slug}". Call studio_setup first (kits: ${KIT_IDS.join(', ')}), or ask the user to set it up in Project HQ (Studio tab).`,
    'studio_not_set_up',
  );
}

/**
 * studio.json of a project, parsed. Throws when Studio is not set up or the file is unreadable.
 * @param {import('../context.mjs').ToolContext} ctx @param {string} slug
 */
export async function loadStudio(ctx, slug) {
  const file = await ctx.readText(studioConfigPath(slug));
  if (!file) throw notSetUp(slug);
  return { config: parseConfigOrThrow(file.text, slug), text: file.text, hash: file.hash };
}

/** @param {string | null} text @param {string} slug */
export function parseConfigOrThrow(text, slug) {
  if (text === null) throw notSetUp(slug);
  const config = parseStudioConfig(text);
  if (!config) {
    throw new ToolError(`${studioConfigPath(slug)} is not a JSON object. Ask the user to fix it in Project HQ (Studio > Setup) or in the file.`, 'invalid_config');
  }
  return config;
}

/** The ids of the folders under `dir` that hold `file`. @param {string[]} files @param {string} dir @param {string} file */
function idsWith(files, dir, file) {
  const out = [];
  for (const f of files) {
    if (!f.startsWith(dir + '/')) continue;
    const parts = f.slice(dir.length + 1).split('/');
    if (parts.length === 2 && parts[1] === file && isStudioName(parts[0])) out.push(parts[0]);
  }
  return out;
}

/**
 * Names of the folders under `dir` that hold `file` but break the slug rule: listed as invalid names (D13), never
 * opened. @param {string[]} files @param {string} dir @param {string} file
 */
function invalidIdsWith(files, dir, file) {
  const out = [];
  for (const f of files) {
    if (!f.startsWith(dir + '/')) continue;
    const parts = f.slice(dir.length + 1).split('/');
    if (parts.length === 2 && parts[1] === file && !isStudioName(parts[0])) out.push(parts[0]);
  }
  return out;
}

/** Folders under productions/ with a production.json whose name breaks the slug rule. */
export async function invalidProductionIds(ctx, slug) {
  const dir = productionsDir(slug);
  return invalidIdsWith(await ctx.list(dir), dir, 'production.json');
}

/** Folders under characters/ or visuals/ with their JSON whose name breaks the slug rule. @param {'character' | 'visual'} kind */
export async function invalidSetIds(ctx, slug, kind) {
  const dir = kind === 'character' ? charactersDir(slug) : visualsDir(slug);
  return invalidIdsWith(await ctx.list(dir), dir, kind === 'character' ? CHARACTER_FILE : VISUAL_FILE);
}

/** Every folder name under productions/ (any content), lower-cased: names a new production must not take. */
export async function takenProductionFolders(ctx, slug) {
  const dir = productionsDir(slug);
  const names = new Set();
  for (const f of await ctx.list(dir)) if (f.startsWith(dir + '/')) names.add(f.slice(dir.length + 1).split('/')[0].toLowerCase());
  return [...names];
}

/** One line about folders the tools skip because of their name. @param {string} what @param {string[]} names */
export function invalidNamesLine(what, names) {
  return names.length
    ? `\nINVALID NAMES (not opened by the tools; ids use lower-case letters, digits and dashes, at most 60): ${names.map((n) => `${what}/${n}`).join(', ')}. Ask the user to rename them.`
    : '';
}

/** Production ids of a project (folders with a production.json). */
export async function productionIds(ctx, slug) {
  const dir = productionsDir(slug);
  return idsWith(await ctx.list(dir), dir, 'production.json');
}

/** Every parsed production of a project: [{id, production, hash}] (unreadable files skipped). */
export async function loadProductions(ctx, slug) {
  const out = [];
  for (const id of await productionIds(ctx, slug)) {
    const file = await ctx.readText(productionPath(slug, id));
    const production = file && parseProduction(file.text);
    if (production) out.push({ id, production, hash: file.hash });
  }
  return out;
}

/** Character or visual set ids with their names. @param {'character' | 'visual'} kind */
export async function loadSets(ctx, slug, kind) {
  const dir = kind === 'character' ? charactersDir(slug) : visualsDir(slug);
  const json = kind === 'character' ? CHARACTER_FILE : VISUAL_FILE;
  const parse = kind === 'character' ? parseCharacterSet : parseVisualSet;
  const files = await ctx.list(dir);
  const out = [];
  for (const id of idsWith(files, dir, json)) {
    const file = await ctx.readText(`${dir}/${id}/${json}`);
    const set = file && parse(file.text);
    if (!set) continue;
    out.push({ id, set, hash: file.hash, files: files.filter((f) => f.startsWith(`${dir}/${id}/`)).map((f) => f.slice(dir.length + id.length + 2)) });
  }
  return out;
}

/** Storage used by a project's studio folder against the budget. */
export async function studioUsageOf(ctx, slug) {
  const files = await ctx.list(studioDir(slug));
  const sized = [];
  for (const path of files) sized.push({ path, size: (await ctx.fs.size(path)) ?? 0 });
  return studioUsage(sized, STUDIO_LIMITS.budget);
}

/** "12.3 MB" @param {number} bytes */
export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** One line about the studio's storage. @param {import('../../../shared/studio/types.mjs').StudioUsage} u */
export function usageLine(u) {
  const pct = Math.round(u.ratio * 100);
  const note = u.level === 'over' ? ' OVER BUDGET: image writes are refused; link heavy files with studio_asset_attach' : u.level === 'warn' ? ' (near the budget: prefer asset links)' : '';
  return `storage: ${formatBytes(u.bytes)} of ${formatBytes(u.budget)} (${pct}%, ${u.files} files)${note}`;
}

/** Where the user acts on a production in the app. @param {string} title */
export const appPlace = (title) => `Project HQ (Studio > "${title}")`;

/**
 * Turns a refusal of a shared operation into a ToolError that says what to do instead.
 * @param {{ code: string, message: string }} refusal @param {{ title?: string }} [production]
 */
export function refusalError(refusal, production) {
  const place = appPlace(production?.title || 'the production');
  const hints = {
    gate_pending: `Ask the user to approve that stage in ${place}, then continue. Until then you may improve drafts of the current work, but not start later stages.`,
    agent_cannot_approve: `If it is not in review yet, set it there with studio_stage_update {action: "request_approval"}; then tell the user it is ready and wait for their approval in ${place}.`,
    gate_needs_approval: `If it is not in review yet, set it there with studio_stage_update {action: "request_approval"}; then tell the user it is ready and wait for their approval in ${place}.`,
    agent_cannot_skip_gate: `Only the user can skip it, in ${place}.`,
    agent_cannot_reopen_approved: `Tell the user what should change; they can reopen it in ${place}. Meanwhile keep the approved work as it is.`,
    weakens_gate: 'Tell the user what you would change; they can do it in Project HQ (Studio > Setup).',
    unknown_stage: 'Call studio_production_get to see the stages of its format.',
    unknown_deliverable: 'Call studio_production_get to see the deliverables of its format.',
    unknown_format: 'Call studio_overview to see the formats.',
  };
  const hint = /** @type {Record<string, string>} */ (hints)[refusal.code];
  // The shared messages end with a generic "ask the user" sentence; the hint replaces it with the concrete place.
  const base = hint ? refusal.message.replace(/\s+(?:Ask the user[^.]*|Set it to review[^.]*)\.$/, '') : refusal.message;
  return new ToolError(hint ? `${base} ${hint}` : base, refusal.code);
}

/** Throws the refusal of a failed shared operation; returns the success value otherwise. @template T */
export function must(/** @type {T} */ result, production) {
  const r = /** @type {any} */ (result);
  if (r && r.ok === false) throw refusalError(r, production);
  return result;
}

/** Throws a ToolError listing the productions when `id` does not exist. */
export async function unknownProduction(ctx, slug, id) {
  const ids = await productionIds(ctx, slug);
  return new ToolError(`No production "${id}" in ${slug}. Productions: ${ids.join(', ') || '(none yet; create one with studio_production_create)'}.`, 'unknown_production');
}

/**
 * Reads, changes and saves a production in one queue slot (with studio.json and any `extra` files read in the same
 * slot). `fn` gets the parsed production, its format, the config and the current texts, and returns the next
 * production, optional extra file texts to write and the log line (always written as `by: 'agent'`).
 * @param {import('../context.mjs').ToolContext} ctx @param {string} slug @param {string} id
 * @param {(p: import('../../../shared/studio/types.mjs').Production, format: import('../../../shared/studio/types.mjs').StudioFormat | undefined, config: import('../../../shared/studio/types.mjs').StudioConfig, current: Record<string, string | null>) => Promise<{ production?: any, files?: Record<string, string | null>, log?: string }> | { production?: any, files?: Record<string, string | null>, log?: string }} fn
 * @param {{ extra?: string[], expectedHashes?: Record<string, string | undefined> }} [opts]
 */
export async function changeProduction(ctx, slug, id, fn, opts = {}) {
  const prodRel = productionPath(slug, id);
  const cfgRel = studioConfigPath(slug);
  let saved = /** @type {any} */ (null);
  let before = /** @type {any} */ (null);
  const written = await ctx.updateTexts(
    [prodRel, cfgRel, ...(opts.extra ?? [])],
    async (cur) => {
      const config = parseConfigOrThrow(cur[cfgRel], slug);
      if (cur[prodRel] === null) throw await unknownProduction(ctx, slug, id);
      const production = parseProduction(/** @type {string} */ (cur[prodRel]));
      if (!production) throw new ToolError(`${prodRel} is not a JSON object; ask the user to fix it.`, 'invalid_production');
      before = production;
      const format = findFormat(config, production.format);
      const r = await fn(production, format, config, cur);
      let next = r.production ?? production;
      if (r.log) {
        const logged = addLog(next, { by: 'agent', text: r.log, now: ctx.now() });
        if (logged.ok) next = touchProduction(logged.production, ctx.today());
      }
      saved = next;
      /** @type {Record<string, string | null>} */
      const out = { ...(r.files ?? {}) };
      if (r.production || r.log) out[prodRel] = mergeProductionText(cur[prodRel], next);
      return out;
    },
    { expectedHashes: opts.expectedHashes },
  );
  return { production: /** @type {import('../../../shared/studio/types.mjs').Production} */ (saved ?? before), hash: written[prodRel]?.hash, written, path: prodRel };
}

/** Path of a file inside a production folder after validating each segment. */
export function productionFile(slug, id, file) {
  if (file.split('/').some((seg) => seg.includes('..'))) throw new ToolError(`Invalid file name "${file}".`, 'invalid_path');
  return productionDir(slug, id, file);
}

// ---- Guidance lock (D4) -------------------------------------------------------------------------------------------

/** Refusal text while instructions and pinned context are locked for agents. */
export const GUIDANCE_LOCKED_MESSAGE =
  "Instructions and pinned context are locked. The user can allow edits in Project HQ: Studio > Setup > 'Let the assistant edit instructions and pinned context', or make the change themselves. You can still propose a lesson.";

/** @param {string} [what] what was refused, e.g. 'instructions.md' */
export function guidanceLocked(what) {
  return new ToolError(`${what ? `${what} was not changed. ` : ''}${GUIDANCE_LOCKED_MESSAGE}`, 'guidance_locked');
}

/**
 * The studio config of a project for the lock check: parsed, or null when there is none / it is unreadable (both
 * count as locked).
 * @param {import('../context.mjs').ToolContext} ctx @param {string} slug
 */
async function configForLock(ctx, slug) {
  const file = await ctx.readText(studioConfigPath(slug));
  return file ? parseStudioConfig(file.text) : null;
}

/**
 * Throws `guidance_locked` when `rel` (content-relative, compared folded) is instructions.md or a pinned context doc
 * of a studio whose guidance is locked. Other paths pass.
 * @param {import('../context.mjs').ToolContext} ctx @param {string} rel
 */
export async function requireGuidanceWritable(ctx, rel) {
  const info = classifyStudioPath(rel.normalize('NFKC').toUpperCase().toLowerCase());
  if (!info || (info.kind !== 'instructions' && info.kind !== 'context')) return;
  const config = await configForLock(ctx, info.slug);
  if (!isGuidanceLocked(config)) return;
  if (info.kind === 'instructions') throw guidanceLocked(rel);
  if (info.name && (config?.pinned ?? []).includes(info.name)) throw guidanceLocked(rel);
}
