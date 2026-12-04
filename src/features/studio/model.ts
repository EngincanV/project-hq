// The shared Studio model (types, paths, limits, parse / serialise, pure operations) as the one import for the app.
// The code lives in shared/studio so the local server and MCP use exactly the same rules. The starter kits are
// re-exported by the barrel too, but the app never imports them from here: "Set up Studio" loads them on demand
// (kit.ts), and the bundler leaves the unused re-export out, so they stay out of the Studio chunk.
export * from '../../../shared/studio/index.mjs';
