// @ts-check
// Studio model shared by the app (src/) and the local server (server/, MCP): types, paths, limits, parse /
// serialise, pure operations and starter kits. Plain ESM with no dependencies and no Node or DOM APIs, so it runs
// unchanged in the browser, in Node and in the packaged desktop app. Types come from types.d.mts and JSDoc.

export * from './types.mjs';
export * from './paths.mjs';
export * from './limits.mjs';
export { isDateString, isIsoTime } from './json.mjs';
export * from './result.mjs';
export * from './config.mjs';
export * from './production.mjs';
export * from './stages.mjs';
export * from './gates.mjs';
export * from './production-ops.mjs';
export * from './lessons.mjs';
export * from './sets.mjs';
export * from './css.mjs';
export * from './templates.mjs';
export { KIT_IDS, listKits, buildKit } from './kits/index.mjs';
