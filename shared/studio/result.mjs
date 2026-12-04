// @ts-check
// Result helpers of the Studio operations: a refusal is `{ ok: false, code, message }` with a stable code the UI
// translates and an English message MCP returns as is.

/** @import { Refusal, RefusalCode } from './types.mjs' */

/**
 * A typed refusal.
 * @param {RefusalCode} code
 * @param {string} message
 * @returns {Refusal}
 */
export function refuse(code, message) {
  return { ok: false, code, message };
}
