// Every MCP tool, prompt and resource the server offers, in the order `tools/list` shows them.
//
// Extension point: a new area (e.g. Studio) adds one module under tools/ exporting a ToolDef[] (see registry.mjs)
// and registers it here with one import and one spread in TOOLS. Prompts and resources are registered the same
// way in PROMPTS, RESOURCES and RESOURCE_TEMPLATES (definitions: see protocol.mjs typedefs).
import { fileTools } from './files.mjs';
import { noteTools } from './notes.mjs';
import { overviewTools } from './overview.mjs';
import { planTools } from './plan.mjs';
import { projectTools } from './projects.mjs';
import { roadmapTools } from './roadmap.mjs';
import { searchTools } from './search.mjs';
import { studioTools } from './studio.mjs';
import { corePrompts } from '../prompts.mjs';
import { coreResources, coreResourceTemplates } from '../resources.mjs';
import { studioPrompts } from '../studio-prompts.mjs';
import { studioResourceTemplates } from '../studio-resources.mjs';

/** @type {import('../registry.mjs').ToolDef[]} */
export const TOOLS = [
  ...overviewTools,
  ...projectTools,
  ...noteTools,
  ...roadmapTools,
  ...planTools,
  ...searchTools,
  ...fileTools,
  ...studioTools,
];

/** @type {import('../protocol.mjs').PromptDef[]} */
export const PROMPTS = [...corePrompts, ...studioPrompts];

/** @type {import('../protocol.mjs').ResourceDef[]} */
export const RESOURCES = [...coreResources];

/** @type {import('../protocol.mjs').ResourceTemplateDef[]} */
export const RESOURCE_TEMPLATES = [...coreResourceTemplates, ...studioResourceTemplates];
