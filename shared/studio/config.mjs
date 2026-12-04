// @ts-check
// studio.json (StudioConfig): parse, serialise, merge-on-save, pure editing operations for formats, stages and the
// pinned list, and validation. Parsing never throws: invalid entries are dropped, unknown keys are kept at every level.
// Duplicate ids are kept by the parser (so nothing is lost) and reported by validateStudioConfig.

/** @import { AgentGuidance, ArtifactSpec, ConfigProblem, DeliverableSpec, StudioConfig, StudioFormat, StudioStage } from './types.mjs' */

import { isPlainObject, mergeJsonText, parseJsonObject, parseList, serializeJson, stringList, text, withKnown } from './json.mjs';
import { checkStudioFile } from './limits.mjs';
import { isStudioFileName, isStudioName, PRODUCTION_FILE } from './paths.mjs';

const CONFIG_KEYS = Object.freeze(['schema', 'kit', 'pinned', 'formats', 'agentGuidance']);

/**
 * @param {unknown} value
 * @returns {StudioStage | null}
 */
function parseStage(value) {
  if (!isPlainObject(value)) return null;
  const id = text(value.id);
  if (!id) return null;
  const { name, description, gate, playbook, checklist } = value;
  return withKnown(value, {
    id,
    name: text(name) ?? id,
    description: text(description),
    gate: gate === true ? /** @type {const} */ (true) : undefined,
    playbook: text(playbook),
    checklist: Array.isArray(checklist) ? stringList(checklist) : undefined,
  });
}

/**
 * @param {unknown} value
 * @returns {ArtifactSpec | null}
 */
function parseArtifact(value) {
  if (!isPlainObject(value)) return null;
  const file = text(value.file);
  if (!file) return null;
  return withKnown(value, {
    file,
    title: text(value.title) ?? file,
    template: text(value.template),
    stage: text(value.stage),
  });
}

/**
 * @param {unknown} value
 * @returns {DeliverableSpec | null}
 */
function parseDeliverable(value) {
  if (!isPlainObject(value)) return null;
  const id = text(value.id);
  if (!id) return null;
  return withKnown(value, { id, name: text(value.name) ?? id, spec: text(value.spec) });
}

/**
 * @param {unknown} value
 * @returns {StudioFormat | null}
 */
function parseFormat(value) {
  if (!isPlainObject(value)) return null;
  const id = text(value.id);
  if (!id) return null;
  const { name, description, stages, artifacts, deliverables } = value;
  return withKnown(value, {
    id,
    name: text(name) ?? id,
    description: text(description),
    stages: parseList(stages, parseStage),
    artifacts: Array.isArray(artifacts) ? parseList(artifacts, parseArtifact) : undefined,
    deliverables: Array.isArray(deliverables) ? parseList(deliverables, parseDeliverable) : undefined,
  });
}

/**
 * Parses studio.json. Returns null (never throws) when the text is not a JSON object.
 * @param {string} textValue
 * @returns {StudioConfig | null}
 */
export function parseStudioConfig(textValue) {
  const data = parseJsonObject(textValue);
  if (!data) return null;
  return withKnown(data, {
    schema: /** @type {const} */ (1),
    kit: text(data.kit),
    pinned: Array.isArray(data.pinned) ? stringList(data.pinned) : undefined,
    formats: parseList(data.formats, parseFormat),
    agentGuidance: parseAgentGuidance(data.agentGuidance),
  });
}

/**
 * Only the exact value 'open' unlocks; 'locked' is kept as written; anything else (missing, typo, other type) parses
 * to undefined, which means locked. The raw invalid value is not kept: saving writes the known key back as parsed.
 * @param {unknown} value
 * @returns {AgentGuidance | undefined}
 */
function parseAgentGuidance(value) {
  return value === 'open' || value === 'locked' ? value : undefined;
}

/**
 * true unless the config says `agentGuidance: 'open'`. While locked, agents (MCP) may not edit instructions.md, the
 * pinned context docs or the pinned list, and nobody can change `agentGuidance` through MCP in either state.
 * @param {StudioConfig | null | undefined} config
 * @returns {boolean}
 */
export function isGuidanceLocked(config) {
  return config?.agentGuidance !== 'open';
}

/**
 * @param {StudioConfig} config
 * @returns {string}
 */
export function serializeStudioConfig(config) {
  return serializeJson({ ...config, schema: 1 });
}

/**
 * The text to write for `next`, merged into the studio.json read from disk so unknown keys survive.
 * @param {string | null | undefined} existingText
 * @param {StudioConfig} next
 * @returns {string}
 */
export function mergeStudioConfigText(existingText, next) {
  return mergeJsonText(existingText, next, parseStudioConfig, CONFIG_KEYS);
}

// ---- Operations ---------------------------------------------------------------------------------------------------

/**
 * @param {StudioConfig} config
 * @param {string} formatId
 * @param {(format: StudioFormat) => StudioFormat} fn
 * @returns {StudioConfig}
 */
function mapFormat(config, formatId, fn) {
  return { ...config, formats: config.formats.map((f) => (f.id === formatId ? fn(f) : f)) };
}

/**
 * @template T
 * @param {readonly T[]} list
 * @param {number} from
 * @param {number} to
 * @returns {T[]}
 */
function moveItem(list, from, to) {
  if (from < 0 || from >= list.length) return [...list];
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(to, out.length)), 0, item);
  return out;
}

/**
 * The format with this id, if any.
 * @param {StudioConfig | null | undefined} config
 * @param {string} formatId
 * @returns {StudioFormat | undefined}
 */
export function findFormat(config, formatId) {
  return config?.formats.find((f) => f.id === formatId);
}

/**
 * Adds a format at the end (or at `index`).
 * @param {StudioConfig} config
 * @param {StudioFormat} format
 * @param {number} [index]
 * @returns {StudioConfig}
 */
export function addFormat(config, format, index = config.formats.length) {
  const formats = [...config.formats];
  formats.splice(Math.max(0, Math.min(index, formats.length)), 0, format);
  return { ...config, formats };
}

/**
 * Changes fields of a format (an `undefined` value clears an optional field). Renaming the id is allowed; productions
 * that use the old id then show no stages until they are moved.
 * @param {StudioConfig} config
 * @param {string} formatId
 * @param {Partial<StudioFormat>} patch
 * @returns {StudioConfig}
 */
export function updateFormat(config, formatId, patch) {
  return mapFormat(config, formatId, (f) => stripUndefined({ ...f, ...patch }));
}

/**
 * @param {StudioConfig} config
 * @param {string} formatId
 * @returns {StudioConfig}
 */
export function removeFormat(config, formatId) {
  return { ...config, formats: config.formats.filter((f) => f.id !== formatId) };
}

/**
 * Moves a format to position `toIndex` (clamped).
 * @param {StudioConfig} config
 * @param {string} formatId
 * @param {number} toIndex
 * @returns {StudioConfig}
 */
export function moveFormat(config, formatId, toIndex) {
  const from = config.formats.findIndex((f) => f.id === formatId);
  return { ...config, formats: moveItem(config.formats, from, toIndex) };
}

/**
 * Adds a stage to a format, at the end or at `index`.
 * @param {StudioConfig} config
 * @param {string} formatId
 * @param {StudioStage} stage
 * @param {number} [index]
 * @returns {StudioConfig}
 */
export function addStage(config, formatId, stage, index) {
  return mapFormat(config, formatId, (f) => {
    const stages = [...f.stages];
    stages.splice(index === undefined ? stages.length : Math.max(0, Math.min(index, stages.length)), 0, stage);
    return { ...f, stages };
  });
}

/**
 * Changes fields of a stage (an `undefined` value clears an optional field, e.g. `{gate: undefined}`).
 * @param {StudioConfig} config
 * @param {string} formatId
 * @param {string} stageId
 * @param {Partial<StudioStage>} patch
 * @returns {StudioConfig}
 */
export function updateStage(config, formatId, stageId, patch) {
  return mapFormat(config, formatId, (f) => ({
    ...f,
    stages: f.stages.map((s) => (s.id === stageId ? stripUndefined({ ...s, ...patch }) : s)),
  }));
}

/**
 * Removes a stage and clears the `stage` of artefacts that pointed at it, so the config stays valid.
 * @param {StudioConfig} config
 * @param {string} formatId
 * @param {string} stageId
 * @returns {StudioConfig}
 */
export function removeStage(config, formatId, stageId) {
  return mapFormat(config, formatId, (f) => {
    /** @type {StudioFormat} */
    const next = { ...f, stages: f.stages.filter((s) => s.id !== stageId) };
    if (f.artifacts?.some((a) => a.stage === stageId)) {
      next.artifacts = f.artifacts.map((a) => {
        if (a.stage !== stageId) return a;
        const copy = { ...a };
        delete copy.stage;
        return copy;
      });
    }
    return next;
  });
}

/**
 * Moves a stage to position `toIndex` (clamped) within its format.
 * @param {StudioConfig} config
 * @param {string} formatId
 * @param {string} stageId
 * @param {number} toIndex
 * @returns {StudioConfig}
 */
export function moveStage(config, formatId, stageId, toIndex) {
  return mapFormat(config, formatId, (f) => ({
    ...f,
    stages: moveItem(
      f.stages,
      f.stages.findIndex((s) => s.id === stageId),
      toIndex,
    ),
  }));
}

/**
 * Sets the pinned context docs (order kept, duplicates and invalid names dropped; an empty list clears the key).
 * @param {StudioConfig} config
 * @param {readonly string[]} names
 * @returns {StudioConfig}
 */
export function setPinned(config, names) {
  const pinned = [...new Set(names.filter((n) => isStudioName(n)))];
  const { pinned: _old, ...rest } = config;
  return pinned.length ? { ...rest, pinned } : rest;
}

/**
 * @template {object} T
 * @param {T} obj
 * @returns {T}
 */
function stripUndefined(obj) {
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[k] = v;
  return /** @type {T} */ (out);
}

// ---- Validation ---------------------------------------------------------------------------------------------------

/**
 * Problems that should block saving a config edited in the app or through MCP. An empty list = valid.
 *
 * Checks: at least one format; every format has at least one stage; format, stage and deliverable ids follow the
 * slug rule and are unique in their list; names are not empty; artefact file names are plain text-file names
 * (not production.json), unique per format, and their `stage` is a stage of the format; playbook, template and
 * pinned references are valid doc names (they do not have to exist yet).
 *
 * @param {StudioConfig} config
 * @returns {ConfigProblem[]}
 */
export function validateStudioConfig(config) {
  /** @type {ConfigProblem[]} */
  const problems = [];
  /** @param {ConfigProblem['code']} code @param {string} path @param {string} message */
  const add = (code, path, message) => problems.push({ code, path, message });

  if (!config.formats.length) add('no_formats', 'formats', 'Add at least one format.');

  /**
   * @param {readonly { id: string; name: string }[]} list
   * @param {string} base
   * @param {string} what
   */
  const checkIds = (list, base, what) => {
    const seen = new Set();
    list.forEach((item, i) => {
      const path = `${base}[${i}]`;
      if (!isStudioName(item.id)) {
        add('invalid_id', `${path}.id`, `The ${what} id "${item.id}" must be lower-case letters, digits and dashes.`);
      } else if (seen.has(item.id)) {
        add('duplicate_id', `${path}.id`, `The ${what} id "${item.id}" is used twice.`);
      }
      seen.add(item.id);
      if (!item.name.trim()) add('empty_name', `${path}.name`, `The ${what} "${item.id}" needs a name.`);
    });
  };
  /** @param {string | undefined} name @param {string} path @param {string} what */
  const checkDocName = (name, path, what) => {
    if (name !== undefined && !isStudioName(name)) {
      add('invalid_doc_name', path, `The ${what} name "${name}" must be lower-case letters, digits and dashes.`);
    }
  };

  checkIds(config.formats, 'formats', 'format');
  config.formats.forEach((format, fi) => {
    const base = `formats[${fi}]`;
    if (!format.stages.length) add('no_stages', `${base}.stages`, `The format "${format.name}" needs at least one stage.`);
    checkIds(format.stages, `${base}.stages`, 'stage');
    format.stages.forEach((stage, si) => checkDocName(stage.playbook, `${base}.stages[${si}].playbook`, 'playbook'));
    checkIds(format.deliverables ?? [], `${base}.deliverables`, 'deliverable');
    const stageIds = new Set(format.stages.map((s) => s.id));
    const files = new Set();
    (format.artifacts ?? []).forEach((artifact, ai) => {
      const path = `${base}.artifacts[${ai}]`;
      const check = checkStudioFile(artifact.file, 0);
      if (!isStudioFileName(artifact.file) || !check.ok || check.type !== 'text' || artifact.file === PRODUCTION_FILE) {
        add(
          'invalid_artifact_file',
          `${path}.file`,
          `The artefact file "${artifact.file}" must be a plain text file name such as "script.md".`,
        );
      } else if (files.has(artifact.file)) {
        add('duplicate_id', `${path}.file`, `The artefact file "${artifact.file}" is listed twice.`);
      }
      files.add(artifact.file);
      if (!artifact.title.trim()) add('empty_name', `${path}.title`, `The artefact "${artifact.file}" needs a title.`);
      checkDocName(artifact.template, `${path}.template`, 'template');
      if (artifact.stage !== undefined && !stageIds.has(artifact.stage)) {
        add('unknown_artifact_stage', `${path}.stage`, `The artefact "${artifact.file}" points at an unknown stage "${artifact.stage}".`);
      }
    });
  });
  (config.pinned ?? []).forEach((name, i) => checkDocName(name, `pinned[${i}]`, 'pinned doc'));
  return problems;
}
