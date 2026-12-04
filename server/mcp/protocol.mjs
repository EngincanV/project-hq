// Hand-rolled JSON-RPC 2.0 + Model Context Protocol server core (no SDK, no dependencies). Transport-agnostic:
// http.mjs and stdio.mjs feed it one parsed message at a time and send back what it returns.
//
// Dual-era, as the MCP versioning rules describe:
// - modern revision 2026-07-28: stateless; every request carries `_meta["io.modelcontextprotocol/protocolVersion"]`
//   and `clientCapabilities`; `server/discover` advertises versions; results carry `resultType` and serverInfo.
// - legacy revisions 2025-11-25, 2025-06-18, 2025-03-26: `initialize` handshake with version negotiation (the
//   client's version when supported, else our latest legacy one), `notifications/initialized`, `ping`. Requests
//   are not refused before `initialize` (each HTTP POST is independent and no session ids are issued).
// Supported methods: initialize, server/discover, ping, tools/list, tools/call, prompts/list, prompts/get,
// resources/list, resources/templates/list, resources/read. Anything else: -32601.
import { readFileSync } from 'node:fs';
import { ToolError } from './context.mjs';
import { createToolRegistry, errorResult } from './registry.mjs';
import { serverInstructions } from './instructions.mjs';

export const MODERN_VERSIONS = ['2026-07-28'];
export const LEGACY_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
export const SUPPORTED_VERSIONS = [...MODERN_VERSIONS, ...LEGACY_VERSIONS];

export const META = {
  protocolVersion: 'io.modelcontextprotocol/protocolVersion',
  clientCapabilities: 'io.modelcontextprotocol/clientCapabilities',
  serverInfo: 'io.modelcontextprotocol/serverInfo',
};

/** JSON-RPC / MCP error codes used here. */
export const ERR = {
  parse: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internal: -32603,
  resourceNotFoundLegacy: -32002,
  headerMismatch: -32020,
  unsupportedVersion: -32022,
};

/** How long clients may cache list results (ms); the lists only change when the server restarts. */
const LIST_TTL_MS = 5 * 60 * 1000;

function packageVersion() {
  try {
    return JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export const SERVER_INFO = Object.freeze({ name: 'project-hq', title: 'Project HQ', version: packageVersion() });

/** A JSON-RPC error with an optional HTTP status hint for the HTTP transport. */
export class RpcError extends Error {
  /** @param {number} code @param {string} message @param {unknown} [data] @param {number} [httpStatus] */
  constructor(code, message, data, httpStatus) {
    super(message);
    this.code = code;
    this.data = data;
    this.httpStatus = httpStatus;
  }
}

/** @param {unknown} id @param {number} code @param {string} message @param {unknown} [data] */
export function errorResponse(id, code, message, data) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data !== undefined ? { data } : {}) } };
}

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isId = (v) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));

/**
 * The protocol version a request declares in `_meta` (modern era), or undefined (legacy era / none).
 * @param {any} message
 */
export function declaredVersion(message) {
  const v = message?.params?._meta?.[META.protocolVersion];
  return typeof v === 'string' ? v : undefined;
}

/**
 * @typedef {object} PromptDef
 * @property {string} name
 * @property {string} title
 * @property {string} description
 * @property {{ name: string, description: string, required?: boolean }[]} [arguments]
 * @property {(args: Record<string, string>, ctx: import('./context.mjs').ToolContext) => Promise<{ description?: string, messages: unknown[] }>} get
 *
 * @typedef {object} ResourceDef
 * @property {string} uri
 * @property {string} name
 * @property {string} title
 * @property {string} description
 * @property {string} mimeType
 * @property {(ctx: import('./context.mjs').ToolContext) => Promise<string>} read the resource text
 *
 * @typedef {object} ResourceTemplateDef
 * @property {string} uriTemplate RFC 6570 level-1 template, e.g. `hq://projects/{slug}`
 * @property {string} name
 * @property {string} title
 * @property {string} description
 * @property {string} mimeType
 * @property {(uri: string) => Record<string, string> | null} match parameters when `uri` belongs to this template
 * @property {(params: Record<string, string>, ctx: import('./context.mjs').ToolContext) => Promise<string | null>} read null = not found
 */

/**
 * @param {{
 *   tools: import('./registry.mjs').ToolDef[],
 *   prompts?: PromptDef[],
 *   resources?: ResourceDef[],
 *   resourceTemplates?: ResourceTemplateDef[],
 *   instructions?: () => string,
 * }} options
 */
export function createMcpServer({ tools, prompts = [], resources = [], resourceTemplates = [], instructions = serverInstructions }) {
  const registry = createToolRegistry(tools);
  const capabilities = {
    tools: { listChanged: false },
    prompts: { listChanged: false },
    resources: { subscribe: false, listChanged: false },
  };

  /**
   * Handles one parsed JSON-RPC message (not a batch).
   * @param {unknown} message
   * @param {{ getContext: () => import('./context.mjs').ToolContext | Promise<import('./context.mjs').ToolContext>, readOnly?: boolean }} opts
   * @returns {Promise<{ response: object | null, httpStatus: number, modern: boolean }>}
   *   `response` null for notifications and client responses; `httpStatus` what the HTTP transport should send
   */
  async function handle(message, opts) {
    const readOnly = Boolean(opts.readOnly);
    if (!isObject(message) || message.jsonrpc !== '2.0') {
      return { response: errorResponse(isObject(message) && isId(message.id) ? message.id : null, ERR.invalidRequest, 'Invalid Request: expected a JSON-RPC 2.0 object'), httpStatus: 400, modern: false };
    }
    const msg = /** @type {Record<string, any>} */ (message);
    // A response from the client (to a server request we never send): accept and ignore.
    if (msg.method === undefined && ('result' in msg || 'error' in msg)) return { response: null, httpStatus: 202, modern: false };
    if (typeof msg.method !== 'string') {
      return { response: errorResponse(isId(msg.id) ? msg.id : null, ERR.invalidRequest, 'Invalid Request: method must be a string'), httpStatus: 400, modern: false };
    }
    if (msg.params !== undefined && !isObject(msg.params)) {
      if (!('id' in msg)) return { response: null, httpStatus: 202, modern: false };
      return { response: errorResponse(isId(msg.id) ? msg.id : null, ERR.invalidRequest, 'Invalid Request: params must be an object'), httpStatus: 400, modern: false };
    }
    // Notifications (no id): initialized, cancelled... nothing to do, never answered.
    if (!('id' in msg)) return { response: null, httpStatus: 202, modern: false };
    if (!isId(msg.id)) {
      return { response: errorResponse(null, ERR.invalidRequest, 'Invalid Request: id must be a string or a number'), httpStatus: 400, modern: false };
    }

    const version = declaredVersion(msg);
    const modern = version !== undefined && msg.method !== 'initialize' && !LEGACY_VERSIONS.includes(version);
    try {
      if (version !== undefined && !SUPPORTED_VERSIONS.includes(version)) {
        throw new RpcError(ERR.unsupportedVersion, 'Unsupported protocol version', { supported: SUPPORTED_VERSIONS, requested: version }, 400);
      }
      if (modern && !isObject(msg.params?._meta?.[META.clientCapabilities])) {
        throw new RpcError(ERR.invalidParams, `Invalid params: _meta["${META.clientCapabilities}"] is required`, undefined, 400);
      }
      const result = await dispatch(msg.method, msg.params ?? {}, { ...opts, readOnly, modern });
      const decorated = modern ? { resultType: 'complete', ...result, _meta: { ...(result._meta ?? {}), [META.serverInfo]: SERVER_INFO } } : result;
      return { response: { jsonrpc: '2.0', id: msg.id, result: decorated }, httpStatus: 200, modern };
    } catch (err) {
      if (err instanceof RpcError) {
        const status = err.httpStatus ?? (modern && err.code === ERR.methodNotFound ? 404 : 200);
        return { response: errorResponse(msg.id, err.code, err.message, err.data), httpStatus: status, modern };
      }
      if (err instanceof ToolError) {
        // A ToolError outside tools/call (prompts/get, resources/read: unknown project, Studio not set up...) is
        // something the client can fix: an invalid-params error with the message, not an internal error.
        return { response: errorResponse(msg.id, ERR.invalidParams, err.message, { code: err.code }), httpStatus: 200, modern };
      }
      console.error('[project-hq mcp]', err);
      return { response: errorResponse(msg.id, ERR.internal, `Internal error: ${err instanceof Error ? err.message : String(err)}`), httpStatus: modern ? 500 : 200, modern };
    }
  }

  const cacheable = (modern, ttlMs = LIST_TTL_MS) => (modern ? { ttlMs, cacheScope: 'private' } : {});

  /** @param {unknown} cursor */
  function noCursor(cursor) {
    // Every list fits in one page, so no cursor is ever issued; any cursor is one we did not issue.
    if (cursor !== undefined && cursor !== null) throw new RpcError(ERR.invalidParams, 'Invalid params: unknown cursor');
  }

  /**
   * @param {string} method @param {Record<string, any>} params
   * @param {{ getContext: () => any, readOnly: boolean, modern: boolean }} opts
   */
  async function dispatch(method, params, opts) {
    switch (method) {
      case 'initialize': {
        const requested = params.protocolVersion;
        const protocolVersion = LEGACY_VERSIONS.includes(requested) ? requested : LEGACY_VERSIONS[0];
        return { protocolVersion, capabilities, serverInfo: SERVER_INFO, instructions: instructions() };
      }
      case 'server/discover':
        return {
          supportedVersions: SUPPORTED_VERSIONS,
          capabilities,
          instructions: instructions(),
          ...(opts.modern ? {} : { serverInfo: SERVER_INFO }),
          ...cacheable(opts.modern),
        };
      case 'ping':
        return {};
      case 'tools/list':
        noCursor(params.cursor);
        return { tools: registry.list(opts.readOnly), ...cacheable(opts.modern) };
      case 'tools/call': {
        if (typeof params.name !== 'string') throw new RpcError(ERR.invalidParams, 'Invalid params: name must be a string');
        if (!registry.has(params.name)) throw new RpcError(ERR.invalidParams, `Unknown tool: ${params.name}`);
        const args = params.arguments ?? {};
        if (!isObject(args)) return errorResult(`Invalid arguments for ${params.name}: arguments must be an object.`);
        return registry.call(params.name, args, opts.getContext, opts.readOnly);
      }
      case 'prompts/list':
        noCursor(params.cursor);
        return {
          prompts: prompts.map((p) => ({ name: p.name, title: p.title, description: p.description, arguments: p.arguments ?? [] })),
          ...cacheable(opts.modern),
        };
      case 'prompts/get': {
        const prompt = prompts.find((p) => p.name === params.name);
        if (!prompt) throw new RpcError(ERR.invalidParams, `Unknown prompt: ${String(params.name)}`);
        const args = isObject(params.arguments) ? params.arguments : {};
        for (const a of prompt.arguments ?? []) {
          if (a.required && (typeof args[a.name] !== 'string' || !args[a.name].trim())) {
            throw new RpcError(ERR.invalidParams, `Invalid params: prompt argument "${a.name}" is required`);
          }
        }
        for (const [k, v] of Object.entries(args)) {
          if (typeof v !== 'string') throw new RpcError(ERR.invalidParams, `Invalid params: prompt argument "${k}" must be a string`);
        }
        return prompt.get(args, await opts.getContext());
      }
      case 'resources/list':
        noCursor(params.cursor);
        return {
          resources: resources.map((r) => ({ uri: r.uri, name: r.name, title: r.title, description: r.description, mimeType: r.mimeType })),
          ...cacheable(opts.modern),
        };
      case 'resources/templates/list':
        noCursor(params.cursor);
        return {
          resourceTemplates: resourceTemplates.map((t) => ({ uriTemplate: t.uriTemplate, name: t.name, title: t.title, description: t.description, mimeType: t.mimeType })),
          ...cacheable(opts.modern),
        };
      case 'resources/read': {
        const uri = params.uri;
        if (typeof uri !== 'string') throw new RpcError(ERR.invalidParams, 'Invalid params: uri must be a string');
        const notFound = () =>
          new RpcError(opts.modern ? ERR.invalidParams : ERR.resourceNotFoundLegacy, `Resource not found: ${uri}`, { uri });
        const ctx = await opts.getContext();
        const fixed = resources.find((r) => r.uri === uri);
        if (fixed) return { contents: [{ uri, mimeType: fixed.mimeType, text: await fixed.read(ctx) }], ...cacheable(opts.modern, 0) };
        for (const t of resourceTemplates) {
          const match = t.match(uri);
          if (!match) continue;
          const text = await t.read(match, ctx);
          if (text === null) throw notFound();
          return { contents: [{ uri, mimeType: t.mimeType, text }], ...cacheable(opts.modern, 0) };
        }
        throw notFound();
      }
      default:
        throw new RpcError(ERR.methodNotFound, `Method not found: ${method}`);
    }
  }

  return { handle, registry, capabilities };
}

/** @typedef {ReturnType<typeof createMcpServer>} McpServer */
