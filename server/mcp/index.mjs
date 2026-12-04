// The Project HQ MCP server with every registered tool, prompt and resource (see tools/index.mjs).
import { createMcpServer } from './protocol.mjs';
import { PROMPTS, RESOURCE_TEMPLATES, RESOURCES, TOOLS } from './tools/index.mjs';

/** A protocol core wired to all of Project HQ's tools, prompts and resources. */
export function createProjectHqMcp() {
  return createMcpServer({ tools: TOOLS, prompts: PROMPTS, resources: RESOURCES, resourceTemplates: RESOURCE_TEMPLATES });
}
