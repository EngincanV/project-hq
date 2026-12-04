// Tool registry: definitions in, `tools/list` entries and `tools/call` results out.
//
// A tool module exports an array of definitions (see ToolDef) and is added in tools/index.mjs: one import and one
// entry in the TOOLS list. A handler gets the validated arguments and the ToolContext (context.mjs) and returns
// `{ text, data }`: `text` is the concise human-readable result the model reads, `data` the structured result.
// Throw a ToolError for anything the model can fix (unknown project, hash mismatch...): it becomes a result with
// `isError: true` instead of a protocol error.
import { HttpError } from '../content-fs.mjs';
import { ToolError } from './context.mjs';
import { validate } from './schema.mjs';

/**
 * @typedef {object} ToolDef
 * @property {string} name snake_case, unique
 * @property {string} title short human-readable name
 * @property {string} description written for a model: when to use it, what it returns
 * @property {Record<string, any>} inputSchema JSON Schema (type object, additionalProperties false; subset of schema.mjs)
 * @property {Record<string, any>} [outputSchema]
 * @property {{ readOnlyHint: boolean, destructiveHint?: boolean, idempotentHint?: boolean, openWorldHint?: boolean }} annotations
 *   `readOnlyHint: false` marks a write tool: hidden and refused in read-only mode
 * @property {(args: Record<string, any>, ctx: import('./context.mjs').ToolContext) => Promise<{ text: string, data: Record<string, unknown> }>} handler
 */

/** Name rule for tools, prompts: lower-case snake_case (prompts may use hyphens). */
const NAME = /^[a-z][a-z0-9_-]{0,63}$/;

/**
 * @param {ToolDef[]} defs
 */
export function createToolRegistry(defs) {
  /** @type {Map<string, ToolDef>} */
  const byName = new Map();
  for (const def of defs) {
    if (!NAME.test(def.name)) throw new Error(`invalid tool name: ${def.name}`);
    if (byName.has(def.name)) throw new Error(`duplicate tool: ${def.name}`);
    if (def.inputSchema?.type !== 'object') throw new Error(`tool ${def.name}: inputSchema must be an object schema`);
    if (typeof def.annotations?.readOnlyHint !== 'boolean') throw new Error(`tool ${def.name}: annotations.readOnlyHint is required`);
    byName.set(def.name, def);
  }

  const visible = (def, readOnly) => !readOnly || def.annotations.readOnlyHint;

  return {
    /** `tools/list` entries, in registration order. @param {boolean} readOnly */
    list(readOnly) {
      return [...byName.values()]
        .filter((d) => visible(d, readOnly))
        .map((d) => ({
          name: d.name,
          title: d.title,
          description: d.description,
          inputSchema: d.inputSchema,
          ...(d.outputSchema ? { outputSchema: d.outputSchema } : {}),
          annotations: { title: d.title, openWorldHint: false, ...d.annotations },
        }));
    },
    /** @param {string} name */
    has(name) {
      return byName.has(name);
    },
    /**
     * Runs a tool. Unknown tools are the caller's problem (protocol error); everything else becomes a result.
     * @param {string} name @param {Record<string, unknown>} args
     * @param {() => import('./context.mjs').ToolContext | Promise<import('./context.mjs').ToolContext>} getContext
     * @param {boolean} readOnly
     */
    async call(name, args, getContext, readOnly) {
      const def = /** @type {ToolDef} */ (byName.get(name));
      if (!visible(def, readOnly)) {
        return errorResult(`${name} is not available: the MCP server is in read-only mode, so nothing can be written.`);
      }
      const problems = validate(def.inputSchema, args);
      if (problems.length) {
        return errorResult(`Invalid arguments for ${name}: ${problems.join('; ')}.`);
      }
      try {
        const ctx = await getContext();
        const { text, data } = await def.handler(args, ctx);
        return { content: [{ type: 'text', text }], structuredContent: data, isError: false };
      } catch (err) {
        if (err instanceof ToolError) return errorResult(err.message, err.code);
        if (err instanceof HttpError) return errorResult(err.message, err.code);
        console.error(`[project-hq mcp] ${name} failed:`, err);
        return errorResult(`${name} failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
  };
}

/** A tool result reporting a failure the model can act on. */
export function errorResult(message, code = 'tool_error') {
  return { content: [{ type: 'text', text: message }], structuredContent: { error: message, code }, isError: true };
}

/** @typedef {ReturnType<typeof createToolRegistry>} ToolRegistry */
