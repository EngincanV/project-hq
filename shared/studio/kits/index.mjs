// @ts-check
// Starter kits offered by "Set up Studio": Blank, Video channel and Writing, in English and Turkish. A kit is a set
// of studio files (paths relative to projects/<slug>/studio/) the app or MCP writes into an empty studio folder.

/** @import { StarterKit, StarterKitInfo, StudioLang } from '../types.mjs' */

import { blankKitInfo, buildBlankKit } from './blank.mjs';
import { buildVideoKit, videoKitInfo } from './video.mjs';
import { buildWritingKit, writingKitInfo } from './writing.mjs';

const KITS = Object.freeze({
  blank: { info: blankKitInfo, build: buildBlankKit },
  video: { info: videoKitInfo, build: buildVideoKit },
  writing: { info: writingKitInfo, build: buildWritingKit },
});

/** Ids of the starter kits, in the order they are offered. */
export const KIT_IDS = Object.freeze(/** @type {(keyof typeof KITS)[]} */ (Object.keys(KITS)));

/**
 * @param {unknown} lang
 * @returns {StudioLang}
 */
function toLang(lang) {
  return lang === 'tr' ? 'tr' : 'en';
}

/**
 * The starter kits with their localised name and description (unknown languages fall back to English).
 * @param {StudioLang} lang
 * @returns {StarterKitInfo[]}
 */
export function listKits(lang) {
  return KIT_IDS.map((id) => KITS[id].info(toLang(lang)));
}

/**
 * The files of a starter kit in a language, or null for an unknown kit id.
 * @param {string} kitId
 * @param {StudioLang} lang
 * @returns {StarterKit | null}
 */
export function buildKit(kitId, lang) {
  if (!Object.hasOwn(KITS, kitId)) return null;
  return { files: KITS[/** @type {keyof typeof KITS} */ (kitId)].build(toLang(lang)) };
}
