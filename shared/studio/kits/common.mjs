// @ts-check
// Helpers shared by the starter kits: turning a kit's localised text into studio files.

/** @import { StudioConfig, StudioStage } from '../types.mjs' */

import { serializeStudioConfig } from '../config.mjs';
import { emptyLessons, serializeLessons } from '../lessons.mjs';

/**
 * Localised text of one stage.
 * @typedef {{ name: string; description: string; checklist?: string[] }} StageText
 */

/**
 * A stage from its id, text and options.
 * @param {string} id
 * @param {StageText} text
 * @param {{ gate?: boolean; playbook?: string }} [options]
 * @returns {StudioStage}
 */
export function stage(id, text, options = {}) {
  /** @type {StudioStage} */
  const out = { id, name: text.name, description: text.description };
  if (options.gate) out.gate = true;
  if (options.playbook) out.playbook = options.playbook;
  if (text.checklist?.length) out.checklist = [...text.checklist];
  return out;
}

/**
 * The files of a kit: studio.json, an empty lessons.json and the given Markdown docs (studio-relative path -> text).
 * Every Markdown file ends with exactly one newline.
 * @param {StudioConfig} config
 * @param {Record<string, string>} docs
 * @returns {Record<string, string>}
 */
export function kitFiles(config, docs) {
  /** @type {Record<string, string>} */
  const files = { 'studio.json': serializeStudioConfig(config), 'lessons.json': serializeLessons(emptyLessons()) };
  for (const [path, text] of Object.entries(docs)) files[path] = text.trim() + '\n';
  return files;
}
