// `POST /api/mcp`: the MCP Streamable HTTP transport in its simplest form. One JSON-RPC message per POST, answered
// with one `application/json` body (202 without a body for notifications and client responses). No SSE stream is
// offered (GET / DELETE → 405) and no session ids are issued (an `Mcp-Session-Id` header is ignored).
//
// Checks, in order: MCP turned on (HQ_MCP / settings.json `mcp`; off → 404), the API's Host / Origin /
// Sec-Fetch-Site rules (crossSiteReason, DNS rebinding and other sites → 403), POST only, `Authorization: Bearer
// <token>` compared in constant time (401), JSON body of at most 8 MiB (a 5 MB image as base64; every other route
// keeps its own cap), `Accept` that allows JSON, and for modern (2026-07-28) requests the MCP-Protocol-Version /
// Mcp-Method / Mcp-Name headers matching the body (400). Every HTTP-level refusal carries the JSON-RPC `id` when the
// body could be read far enough (a small peek, so a client can match the error to its request). JSON-RPC batches
// are answered only for clients of revision 2025-03-26 (the only one that allowed them). Unlike the content API it
// does not need `X-HQ`: the token is the proof that the caller is configured by the user.
//
// `GET /api/mcp/hello?nonce=<hex>` (helloProof) lets the stdio proxy check that the server on the port is the
// user's Project HQ before it sends the token: only a holder of the same token can answer with the HMAC of the
// nonce, bound to the port it listens on (so a process on another port cannot relay the question here).
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { crossSiteReason, HttpError, readBody, send } from '../api.mjs';
import { createToolContext } from './context.mjs';
import { createProjectHqMcp } from './index.mjs';
import { declaredVersion, ERR, errorResponse, LEGACY_VERSIONS, MODERN_VERSIONS, SUPPORTED_VERSIONS } from './protocol.mjs';

/** Largest MCP request body: 8 MiB (studio_image_add takes up to 5 MB of image as base64). */
export const MCP_BODY_LIMIT = 8 * 1024 * 1024;

/** How much of a refused request's body is read to find its JSON-RPC id. */
const PEEK_LIMIT = 64 * 1024;

/** The only revision that allowed JSON-RPC batches (removed in 2025-06-18). */
const BATCH_VERSION = '2025-03-26';

/**
 * The proof a Project HQ server gives for a hello nonce: HMAC-SHA256 keyed with the MCP token over the nonce and the
 * port the server listens on. Hex.
 * @param {string} token @param {number | undefined} port @param {string} nonce
 */
export function helloProof(token, port, nonce) {
  return createHmac('sha256', token).update(`project-hq-mcp-hello\n${port ?? 0}\n${nonce}`).digest('hex');
}

/** A hello nonce: 32 to 128 hex characters. @param {unknown} nonce */
export const isHelloNonce = (nonce) => typeof nonce === 'string' && /^[0-9a-f]{32,128}$/.test(nonce);

/** Header a local proxy (stdio.mjs --read-only) sets to restrict a request to read-only tools. */
export const READ_ONLY_HEADER = 'x-hq-mcp-read-only';

/** Constant-time comparison of two strings (hashed first, so lengths never leak). */
export function sameSecret(a, b) {
  const ha = createHash('sha256').update(String(a)).digest();
  const hb = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

/** The bearer token of an Authorization header, or undefined. */
function bearer(req) {
  const m = /^Bearer[ \t]+(\S+)[ \t]*$/i.exec(String(req.headers.authorization ?? ''));
  return m ? m[1] : undefined;
}

/** Decodes the `=?base64?…?=` sentinel form of MCP header values. @param {string} value */
function headerValue(value) {
  const m = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(value);
  return m ? Buffer.from(m[1], 'base64').toString('utf8') : value;
}

/** JSON-RPC error body with an HTTP status; `id` when the request's id is known. */
function fail(res, status, code, message, headers = {}, data, id = null) {
  send(res, status, errorResponse(id, code, message, data), headers);
}

/** The JSON-RPC id of a request that is being refused, from a small peek at its body (null when unknown). */
async function peekId(req) {
  try {
    const body = await readBody(req, PEEK_LIMIT);
    const msg = JSON.parse(body.toString('utf8'));
    const id = msg && typeof msg === 'object' && !Array.isArray(msg) ? msg.id : undefined;
    return typeof id === 'string' || (typeof id === 'number' && Number.isFinite(id)) ? id : null;
  } catch {
    return null;
  }
}

/** Does the Accept header allow a JSON answer? A missing header does. */
function acceptsJson(req) {
  const accept = req.headers.accept;
  if (!accept) return true;
  return String(accept)
    .split(',')
    .map((p) => p.split(';')[0].trim().toLowerCase())
    .some((t) => t === 'application/json' || t === 'application/*' || t === '*/*');
}

/**
 * Modern (2026-07-28) requests mirror body fields in headers; they must match.
 * @returns {string | null} the problem, or null
 */
function headerProblem(req, msg, version) {
  const header = req.headers['mcp-protocol-version'];
  if (header !== version) return `MCP-Protocol-Version header ${header ? `"${header}"` : 'missing'}; the body declares "${version}"`;
  const method = req.headers['mcp-method'];
  if (method !== msg.method) return `Mcp-Method header ${method ? `"${method}"` : 'missing'}; the body has "${msg.method}"`;
  const nameField = msg.method === 'tools/call' || msg.method === 'prompts/get' ? 'name' : msg.method === 'resources/read' ? 'uri' : null;
  if (nameField) {
    const raw = req.headers['mcp-name'];
    const value = typeof raw === 'string' ? headerValue(raw) : undefined;
    if (value !== msg.params?.[nameField]) return `Mcp-Name header ${value === undefined ? 'missing' : `"${value}"`}; the body has "${msg.params?.[nameField]}"`;
  }
  return null;
}

/**
 * @param {{
 *   config: import('../config.mjs').ConfigStore,
 *   getApi: () => import('../api.mjs').ApiHandler,
 *   port?: () => number | undefined,
 *   mcp?: import('./protocol.mjs').McpServer,
 * }} options
 */
export function createMcpHttpHandler({ config, getApi, port = () => undefined, mcp = createProjectHqMcp() }) {
  /** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res */
  async function handle(req, res) {
    const mode = config.load().mcp;
    const isPost = (req.method || 'GET').toUpperCase() === 'POST';
    const refuse = async (status, message, headers = {}, data) => fail(res, status, ERR.invalidRequest, message, headers, data, isPost ? await peekId(req) : null);
    if (mode === 'off') return refuse(404, 'The MCP server is turned off in Project HQ (Settings > Claude (MCP), or HQ_MCP=off).', {}, { code: 'mcp_disabled' });
    const crossSite = crossSiteReason(req, port());
    if (crossSite) return refuse(403, `Forbidden: ${crossSite}`);
    if (!isPost) {
      return fail(res, 405, ERR.invalidRequest, 'Method not allowed: send JSON-RPC messages with POST (no SSE stream is offered).', { Allow: 'POST' });
    }
    const token = config.mcpToken();
    const given = bearer(req);
    if (!given || !token || !sameSecret(given, token)) {
      return refuse(401, 'Unauthorized: send "Authorization: Bearer <token>" with the token from Project HQ Settings > Claude (MCP).', {
        'WWW-Authenticate': 'Bearer realm="project-hq"',
      });
    }
    if (!/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) {
      return refuse(415, 'Content-Type must be application/json.');
    }
    if (!acceptsJson(req)) return refuse(406, 'Not acceptable: this server answers with application/json.');

    let body;
    try {
      body = await readBody(req, MCP_BODY_LIMIT);
    } catch (e) {
      if (e instanceof HttpError && e.status === 413) return fail(res, 413, ERR.invalidRequest, `Request too large (limit ${MCP_BODY_LIMIT / 1024 / 1024} MB). Images up to 5 MB fit; link bigger files with studio_asset_attach.`);
      throw e;
    }
    let message;
    try {
      message = JSON.parse(body.toString('utf8'));
    } catch {
      return fail(res, 400, ERR.parse, 'Parse error: the body is not valid JSON.');
    }

    const readOnly = mode === 'read-only' || req.headers[READ_ONLY_HEADER] === '1';
    const secrets = () => [config.mcpToken({ create: false })];
    const opts = { readOnly, getContext: () => createToolContext({ api: getApi(), readOnly, secrets }) };

    // JSON-RPC batches: only revision 2025-03-26 allowed them. A client that says (header or _meta) it speaks a
    // later revision gets a refusal; one without a version header is a 2025-03-26 client (later ones must send it).
    if (Array.isArray(message)) {
      if (!message.length) return fail(res, 400, ERR.invalidRequest, 'Invalid Request: empty batch.');
      const header = req.headers['mcp-protocol-version'];
      const declared = message.map((m) => declaredVersion(m)).find((v) => v !== undefined);
      if ((typeof header === 'string' && header !== BATCH_VERSION) || (declared !== undefined && declared !== BATCH_VERSION)) {
        return fail(res, 400, ERR.invalidRequest, `Invalid Request: JSON-RPC batches are only allowed in protocol revision ${BATCH_VERSION}; send one message per request.`);
      }
      const out = [];
      for (const m of message) {
        const r = await mcp.handle(m, opts);
        if (r.response) out.push(r.response);
      }
      if (!out.length) return void ((res.statusCode = 202), res.end());
      return send(res, 200, out);
    }

    const version = declaredVersion(message);
    const header = req.headers['mcp-protocol-version'];
    const isInitialize = message && typeof message === 'object' && message.method === 'initialize';
    if (version !== undefined && !isInitialize) {
      // An unsupported version is answered by the core (-32022, 400); a modern one must mirror its headers.
      if (MODERN_VERSIONS.includes(version)) {
        const problem = headerProblem(req, message, version);
        if (problem) return send(res, 400, errorResponse(message.id, ERR.headerMismatch, `Header mismatch: ${problem}`));
      }
    } else if (typeof header === 'string' && !isInitialize) {
      if (MODERN_VERSIONS.includes(header) && version === undefined && message && 'id' in message) {
        return send(res, 400, errorResponse(message.id, ERR.invalidParams, 'Invalid params: _meta["io.modelcontextprotocol/protocolVersion"] is required'));
      }
      if (!SUPPORTED_VERSIONS.includes(header)) {
        return send(res, 400, errorResponse(message?.id, ERR.invalidRequest, `Unsupported MCP-Protocol-Version "${header}". Supported: ${LEGACY_VERSIONS.join(', ')}.`));
      }
    }

    const result = await mcp.handle(message, opts);
    if (!result.response) {
      res.statusCode = 202;
      res.setHeader('Cache-Control', 'no-store');
      return void res.end();
    }
    return send(res, result.httpStatus, result.response);
  }

  return function mcpHandler(req, res) {
    handle(req, res).catch((err) => {
      console.error('[project-hq mcp]', err);
      if (!res.headersSent) fail(res, 500, ERR.internal, 'Internal error');
      else res.end();
    });
  };
}
