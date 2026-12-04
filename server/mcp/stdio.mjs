// `node server/mcp/stdio.mjs` (npm run mcp): the Project HQ MCP server over stdio, for Claude Desktop, Claude Code
// and other MCP clients that start a local process. One JSON-RPC message per line on stdin and stdout; stdout
// carries nothing but protocol messages (every log goes to stderr).
//
// Content folder: `--root <dir>` [`--content-dir <name>`], else the app's own configuration: the desktop app's
// settings.json with `--user-data-dir <dir>`, otherwise the web config (.env.local / environment) of this app folder.
// When the Project HQ app is running on the configured port (or `--port`) and shows the same folder, every message
// is forwarded to its `POST /api/mcp` with the token (proxy mode), so writes share the app's queue and the open app
// sees them at once. Otherwise the server works on the files directly. Demo content is refused unless proxying
// (a separate process would edit its own throw-away copy). `--read-only` hides and refuses every write tool.
// The MCP mode (on / read-only / off, changed in Settings) is re-read before each request whenever the config file
// changed (one stat per request): `off` answers every request with an error, `read-only` hides and refuses the write
// tools. `--read-only` on the command line always wins. The tool list is declared without `listChanged`, so no
// notification is sent: clients see the new list on their next tools/list, and a refused call says why.
//
// Proxy rules: the app is identified with GET /api/mcp/hello (an HMAC of a random nonce keyed with the token, so
// the token never goes to a process that does not already hold it); the check is repeated every few seconds and
// before each write in direct mode, so a session started before the app picks it up later (and the other way
// round). Any non-JSON-RPC answer (401, 403, 404, 413, 415, 5xx) becomes a JSON-RPC error for the original id. A
// write that may have reached the app (timeout, connection lost mid-request) is never replayed: the model gets an
// error result telling it to re-read the state first. Reads and requests that never reached the app run directly.
//
// Runs under plain Node and under Electron's run-as-node (`ELECTRON_RUN_AS_NODE=1 <app binary> <asar>/server/mcp/
// stdio.mjs`): only `node:` built-ins and relative imports, and no use of process.argv[1] as a file path.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import readline from 'node:readline';
import { parseArgs } from 'node:util';
import { createApiHandler } from '../api.mjs';
import { cleanContentDir, createConfigStore } from '../config.mjs';
import { PROJECT_DIR } from '../env.mjs';
import { createToolContext } from './context.mjs';
import { helloProof, READ_ONLY_HEADER, sameSecret } from './http.mjs';
import { createProjectHqMcp } from './index.mjs';
import { declaredVersion, ERR, errorResponse, MODERN_VERSIONS } from './protocol.mjs';

// stdout is the protocol channel: anything else that logs goes to stderr.
for (const name of /** @type {const} */ (['log', 'info', 'debug', 'warn'])) console[name] = console.error.bind(console);

const USAGE = `Project HQ MCP server (stdio)

Usage: node server/mcp/stdio.mjs [options]

  --root <dir>            content repository folder (default: the app's configured folder)
  --content-dir <name>    content sub-folder of the root (default: content)
  --user-data-dir <dir>   use the desktop app's settings.json in this folder
  --read-only             offer read-only tools only
  --port <n>              port of a running Project HQ app to forward to (default: the configured port)
  --no-proxy              never forward to a running app; work on the files directly
  -h, --help              show this help`;

/** @param {string} message */
function die(message, code = 1) {
  process.stderr.write(`[project-hq mcp] ${message}\n`);
  process.exit(code);
}

let args;
try {
  ({ values: args } = parseArgs({
    args: process.argv.slice(2),
    options: {
      root: { type: 'string' },
      'content-dir': { type: 'string' },
      'user-data-dir': { type: 'string' },
      'read-only': { type: 'boolean' },
      port: { type: 'string' },
      'no-proxy': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
  }));
} catch (e) {
  die(`${e instanceof Error ? e.message : e}\n\n${USAGE}`, 2);
}
if (args.help) {
  process.stderr.write(USAGE + '\n');
  process.exit(0);
}

const store = args['user-data-dir']
  ? createConfigStore({ mode: 'desktop', projectDir: PROJECT_DIR, userDataDir: path.resolve(args['user-data-dir']) })
  : createConfigStore({ mode: 'web', projectDir: PROJECT_DIR });
const config = store.load();
if (config.mcp === 'off') die(`The MCP server is turned off in ${config.file} (HQ_MCP=off / "mcp": "off").`);

let contentDir;
try {
  contentDir = cleanContentDir(args['content-dir'] ?? (args.root ? 'content' : config.contentDir));
} catch (e) {
  die(`Invalid --content-dir: ${e instanceof Error ? e.message : e}`, 2);
}
const demo = args.root ? false : config.demo;
const root = args.root ? path.resolve(args.root) : config.root;
const contentAbs = path.resolve(root, contentDir);
/** Stat of the config file, to notice a mode change cheaply. @returns {string} */
const configStamp = () => {
  try {
    const st = fs.statSync(config.file);
    return `${st.ino}:${st.size}:${st.mtimeMs}`;
  } catch {
    return 'missing';
  }
};
let modeStamp = configStamp();
let liveMode = config.mcp;
/**
 * The MCP mode as set right now (Settings may change it while this process runs): re-read only when the config
 * file changed since the last request. @returns {'on' | 'read-only' | 'off'}
 */
function currentMode() {
  const stamp = configStamp();
  if (stamp !== modeStamp) {
    modeStamp = stamp;
    try {
      const next = store.load().mcp;
      if (next !== liveMode) process.stderr.write(`[project-hq mcp] MCP mode is now "${next}" (${config.file})\n`);
      liveMode = next;
    } catch {
      // a half-written or unreadable file: keep the last known mode
    }
  }
  return liveMode;
}
/** `--read-only` always wins; otherwise the current mode decides. */
const isReadOnly = () => Boolean(args['read-only']) || currentMode() === 'read-only';
const port = args.port !== undefined ? Number(args.port) : config.port;
if (args.port !== undefined && !(Number.isInteger(port) && port > 0 && port < 65536)) die(`Invalid --port: ${args.port}`, 2);
if (!demo) {
  try {
    if (!fs.statSync(root).isDirectory()) throw new Error('not a folder');
  } catch {
    die(`Content repository folder not found: ${root}`);
  }
}

/** Test hook: a positive integer from the environment, else the default. @param {string} name @param {number} fallback */
const envMs = (name, fallback) => {
  const v = Number(process.env[name]);
  return Number.isInteger(v) && v > 0 ? v : fallback;
};
/** How long a "the app is (not) running" answer is trusted before the next check (ms; HQ_MCP_PROBE_MS in tests). */
const PROBE_INTERVAL_MS = envMs('HQ_MCP_PROBE_MS', 3000);
/** How long one forwarded request may take (ms). A timed-out write is never replayed (it may have been applied). */
const PROXY_TIMEOUT_MS = envMs('HQ_MCP_PROXY_TIMEOUT_MS', 120_000);

/** A failed request to the app. `sent`: the request may have reached the app (so it may have been applied). */
class ProxyError extends Error {
  /** @param {string} message @param {boolean} sent */
  constructor(message, sent) {
    super(message);
    this.sent = sent;
  }
}

/**
 * One HTTP request to the running app. @param {string} method @param {string} route
 * @param {{ headers?: Record<string, string>, body?: string, timeoutMs?: number }} [opts]
 * @returns {Promise<{ status: number, text: string }>} rejects with a ProxyError
 */
function request(method, route, opts = {}) {
  return new Promise((resolve, reject) => {
    let connected = false;
    const req = http.request({ host: '127.0.0.1', port, path: route, method, headers: opts.headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', (e) => reject(new ProxyError(e.message, true)));
    });
    req.on('socket', (socket) => {
      if (!socket.connecting) connected = true;
      else socket.once('connect', () => (connected = true));
    });
    req.setTimeout(opts.timeoutMs ?? PROXY_TIMEOUT_MS, () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    req.on('error', (e) => reject(new ProxyError(e.message, connected)));
    req.end(opts.body);
  });
}

const sameDir = (a, b) => {
  try {
    return fs.realpathSync(a) === fs.realpathSync(b);
  } catch {
    return path.resolve(a) === path.resolve(b);
  }
};

/**
 * True when the Project HQ app answers on `port`, proves it holds the same MCP token (GET /api/mcp/hello: an HMAC of
 * our random nonce, bound to the port; the token itself is never sent to an unverified peer) and shows our folder
 * (or, for demo, its demo copy).
 */
async function appIsServingUs() {
  if (args['no-proxy'] || !(port > 0)) return false;
  try {
    const nonce = randomBytes(32).toString('hex');
    const r = await request('GET', `/api/mcp/hello?nonce=${nonce}`, { timeoutMs: 1500 });
    if (r.status !== 200) return false;
    const hello = JSON.parse(r.text);
    if (hello?.app !== 'project-hq' || typeof hello.proof !== 'string') return false;
    const token = store.mcpToken();
    if (!token || !sameSecret(hello.proof, helloProof(token, port, nonce))) return false;
    if (demo) return hello.demo === true;
    return !hello.demo && typeof hello.contentPath === 'string' && sameDir(hello.contentPath, contentAbs);
  } catch {
    return false;
  }
}

/** @param {unknown} message */
function write(message) {
  process.stdout.write(JSON.stringify(message) + '\n');
}

// ---------- direct mode ----------
const mcpServer = createProjectHqMcp();
/** Names of the tools that change nothing: safe to run again after a failed forward. */
const READ_ONLY_TOOLS = new Set(mcpServer.registry.list(false).filter((t) => t.annotations.readOnlyHint).map((t) => t.name));
/** @type {((message: unknown) => Promise<any>) | undefined} */
let direct;
function directHandler() {
  if (direct) return direct;
  const api = createApiHandler({ root, contentDir });
  direct = async (message) => {
    const ro = isReadOnly();
    const opts = { readOnly: ro, getContext: () => createToolContext({ api, readOnly: ro, secrets: () => [store.mcpToken({ create: false })] }) };
    return (await mcpServer.handle(message, opts)).response;
  };
  return direct;
}

// ---------- proxy mode ----------
/** Protocol version negotiated by a legacy `initialize` (sent as MCP-Protocol-Version; decides batch support). */
let legacyVersion;

/** ASCII-safe MCP header value (base64 sentinel otherwise). @param {unknown} value */
function mcpHeader(value) {
  const s = String(value ?? '');
  return /^[\x21-\x7e]([\x20-\x7e]*[\x21-\x7e])?$/.test(s) && !/^=\?base64\?.*\?=$/.test(s) ? s : `=?base64?${Buffer.from(s, 'utf8').toString('base64')}?=`;
}

/** What an HTTP status of the app means, for an error the client and the model can act on. @param {number} status */
function explainStatus(status) {
  if (status === 401) return 'Project HQ rejected the MCP token (it may have been regenerated in Settings > Claude (MCP)). Copy the connection command again from there, or restart this MCP server.';
  if (status === 403) return 'Project HQ refused the request (forbidden).';
  if (status === 404) return 'The MCP server is turned off in Project HQ (Settings > Claude (MCP)).';
  if (status === 413) return 'The request is too large for Project HQ (8 MB at most; images up to 5 MB). Link bigger files with studio_asset_attach.';
  if (status === 405 || status === 406 || status === 415) return `Project HQ refused the request format (HTTP ${status}).`;
  if (status >= 500) return `Project HQ had an internal error (HTTP ${status}); see its log.`;
  return `Project HQ answered HTTP ${status}.`;
}

/** @param {any} message */
const idOf = (message) => (message && typeof message === 'object' && !Array.isArray(message) && 'id' in message ? message.id : undefined);

/**
 * Forwards one message to the app and returns its answer, always as a JSON-RPC message for the ORIGINAL id (a
 * transport-level refusal such as 401 or 413 becomes a JSON-RPC error), or null for notifications. Throws a
 * ProxyError when the app could not be reached or did not answer.
 * @param {any} message
 */
async function proxy(message) {
  const token = store.mcpToken();
  /** @type {Record<string, string>} */
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${token}`,
  };
  if (isReadOnly()) headers[READ_ONLY_HEADER] = '1';
  const version = declaredVersion(message);
  if (version && MODERN_VERSIONS.includes(version)) {
    headers['MCP-Protocol-Version'] = version;
    headers['Mcp-Method'] = mcpHeader(message.method);
    const field = message.method === 'resources/read' ? 'uri' : ['tools/call', 'prompts/get'].includes(message.method) ? 'name' : null;
    if (field && message.params?.[field] !== undefined) headers['Mcp-Name'] = mcpHeader(message.params[field]);
  } else if (legacyVersion && message?.method !== 'initialize') {
    headers['MCP-Protocol-Version'] = legacyVersion;
  }
  const r = await request('POST', '/api/mcp', { headers, body: JSON.stringify(message) });
  const id = idOf(message);
  let body = null;
  try {
    body = r.text ? JSON.parse(r.text) : null;
  } catch {
    body = null;
  }
  const rpc = body && typeof body === 'object' && !Array.isArray(body) && body.jsonrpc === '2.0' ? body : null;
  if (id === undefined) return null; // a notification: nothing to answer, whatever happened
  if (rpc && rpc.id === id && r.status < 300) return rpc;
  if (rpc && rpc.id === id && rpc.error) return rpc; // a protocol error the core answered for this request
  const detail = rpc?.error?.message ?? (typeof body?.error === 'string' ? body.error : '');
  return errorResponse(id, typeof rpc?.error?.code === 'number' ? rpc.error.code : ERR.internal, `${explainStatus(r.status)}${detail ? ` (${detail})` : ''}`);
}

// ---------- main ----------
let proxying = await appIsServingUs();
let lastProbe = Date.now();
if (demo && !proxying) {
  die(
    'No content folder is configured, so Project HQ shows its demo content, and the demo copy lives only inside the running app. ' +
      'Either choose your own content folder (`npm run setup`, or Settings > Local repository in the app) or start the app first ' +
      '(`npm start` or the desktop app) so this server can forward to it. You can also pass --root <your content repo>.',
  );
}
const describeMode = () => (proxying ? `forwarding to the running app on port ${port}` : `working directly on ${contentAbs}`);
process.stderr.write(`[project-hq mcp] ${describeMode()}${isReadOnly() ? ' (read-only)' : ''}\n`);

/** Whether a message changes files: a tools/call of a tool that is not read-only. @param {any} message */
const isWrite = (message) => message?.method === 'tools/call' && !READ_ONLY_TOOLS.has(message.params?.name);

/**
 * Re-checks whether the app serves our folder: when `force`, or when the last answer is older than
 * PROBE_INTERVAL_MS. So a session started before the app picks it up later, and the other way round.
 */
async function refreshMode(force = false) {
  if (args['no-proxy']) return false;
  if (force || Date.now() - lastProbe > PROBE_INTERVAL_MS) {
    const before = proxying;
    proxying = await appIsServingUs();
    lastProbe = Date.now();
    if (before !== proxying) process.stderr.write(`[project-hq mcp] now ${describeMode()}\n`);
  }
  return proxying;
}

/** A tool result telling the model that a write may or may not have happened. @param {unknown} id @param {string} why */
function outcomeUnknown(id, why) {
  const text = `The request was sent to Project HQ but no answer arrived (${why}); it MAY have been applied. Do not repeat it blindly: read the current state first (for example studio_production_get, file_read or note_read), then retry only what is missing.`;
  return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], structuredContent: { error: text, code: 'outcome_unknown' }, isError: true } };
}

/** The answer while MCP is turned off in Settings. @param {unknown} id */
const turnedOff = (id) =>
  errorResponse(id, ERR.invalidRequest, `The MCP server was turned off in Project HQ (Settings > Claude (MCP)), saved in ${config.file}. Ask the user to turn it on again.`, { code: 'mcp_disabled' });

/** @param {any} message */
async function handleOne(message) {
  const id = idOf(message);
  if (currentMode() === 'off') return id === undefined ? null : turnedOff(id);
  // a write in direct mode checks right away whether the app has started (so it never writes behind the app's back)
  if (await refreshMode(!proxying && isWrite(message))) {
    try {
      const response = await proxy(message);
      if (message?.method === 'initialize' && typeof response?.result?.protocolVersion === 'string') legacyVersion = response.result.protocolVersion;
      return response;
    } catch (e) {
      const err = /** @type {ProxyError} */ (e);
      process.stderr.write(`[project-hq mcp] forwarding failed (${err.message})\n`);
      lastProbe = 0;
      if (err.sent && isWrite(message)) return id === undefined ? null : outcomeUnknown(id, err.message);
      if (demo) return id === undefined ? null : errorResponse(id, ERR.internal, `The Project HQ app stopped (${err.message}); start it again.`);
      // a write that never reached the app runs directly only when the app is really gone (never behind its back);
      // reads are safe to run directly either way
      if (isWrite(message) && (await refreshMode(true))) return id === undefined ? null : errorResponse(id, ERR.internal, `Project HQ did not answer (${err.message}); try again.`);
    }
  }
  if (demo) return id === undefined ? null : errorResponse(id, ERR.internal, 'The Project HQ app is not running; start it again (demo content lives only inside the app).');
  const response = await directHandler()(message);
  if (message?.method === 'initialize' && typeof response?.result?.protocolVersion === 'string') legacyVersion = response.result.protocolVersion;
  return response;
}

/** @param {unknown} message */
async function handle(message) {
  if (!Array.isArray(message)) return handleOne(message);
  // JSON-RPC batches were allowed only in revision 2025-03-26 (removed in 2025-06-18)
  if (!message.length) return errorResponse(null, ERR.invalidRequest, 'Invalid Request: empty batch.');
  if (legacyVersion && legacyVersion !== '2025-03-26') {
    return errorResponse(null, ERR.invalidRequest, `Invalid Request: JSON-RPC batches are not allowed in protocol revision ${legacyVersion}; send one message per line.`);
  }
  const out = [];
  for (const m of message) {
    const r = await handleOne(m);
    if (r) out.push(r);
  }
  return out.length ? out : null;
}
let chain = Promise.resolve();
const lines = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on('line', (line) => {
  if (!line.trim()) return;
  chain = chain.then(async () => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      write(errorResponse(null, ERR.parse, 'Parse error: each line must be one JSON-RPC message'));
      return;
    }
    try {
      const response = await handle(message);
      if (response) write(response);
    } catch (e) {
      process.stderr.write(`[project-hq mcp] ${e instanceof Error ? e.stack : e}\n`);
      const id = message && typeof message === 'object' && !Array.isArray(message) ? message.id : undefined;
      if (id !== undefined) write(errorResponse(id, ERR.internal, 'Internal error'));
    }
  });
});
lines.on('close', () => {
  // stdin ended: finish the messages in flight, flush stdout (asynchronous for pipes on some systems), exit.
  void chain.finally(() => process.stdout.write('', () => process.exit(0)));
});
process.stdout.on('error', () => process.exit(0));
