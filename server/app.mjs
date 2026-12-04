// The complete local API of one running app: the content API (api.mjs) for the configured folder, plus the
// settings routes the Settings page uses to show, test and change that folder. Changing it swaps the content
// API in place, so no restart is needed. Used by `startServer` (npm start, Electron) and the Vite plugin.
//
//   GET  /api/settings        { mode, root, contentDir, demo, file, envOverride }
//   PUT  /api/settings        { root, contentDir } → saves (".env.local" or settings.json) and switches folders
//   POST /api/settings/test   { root, contentDir } → RepoCheck (git found? folder? repo? branch, remote, content)
//
// It also mounts the built-in MCP server (server/mcp/), always bound to the folder currently served:
//   POST /api/mcp             MCP Streamable HTTP endpoint (bearer token; see mcp/http.mjs)
//   GET  /api/mcp/config      { enabled, readOnly, mode, modeLocked, settingsMode, file, demo, platform,
//                               http: { url }, stdio: { command, args, env }, token } for Settings
//   PUT  /api/mcp/config      { mode: 'on' | 'read-only' | 'off' } → saves it (effective at once) → same body
//   POST /api/mcp/token       regenerates the token → same body as GET /api/mcp/config
//   GET  /api/mcp/hello       ?nonce=<hex> → { app, proof, demo, contentPath? } (stdio proxy peer check; mcp/http.mjs)
// The config routes are protected exactly like /api/settings (same-origin checks; X-HQ for PUT / POST).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiHandler, crossSiteReason, CODES, HttpError, readJson, redactCredentials, send } from './api.mjs';
import { ConfigError, cleanContentDir } from './config.mjs';
import { prepareDemoRoot } from './demo.mjs';
import { createMcpHttpHandler, helloProof, isHelloNonce } from './mcp/http.mjs';
import { checkLocalRepo } from './repo-check.mjs';

/** The stdio entry point, wherever the app is installed (also inside an Electron asar archive). */
const STDIO_ENTRY = fileURLToPath(new URL('./mcp/stdio.mjs', import.meta.url));

/**
 * How an MCP client starts the stdio server of this app: a program, the entry script and extra environment.
 * The desktop app passes its own (electron/main.mjs: the app binary with `ELECTRON_RUN_AS_NODE=1` and the entry
 * inside `app.asar`); without one, the Node.js running this server by its absolute path (GUI clients such as
 * Claude Desktop often start programs without the shell's PATH, so a bare `node` may not be found).
 * @typedef {{ command: string, entry: string, env?: Record<string, string> }} McpStdioLaunch
 */

/** @returns {McpStdioLaunch} */
function defaultStdioLaunch() {
  if (process.versions.electron) return { command: process.execPath, entry: STDIO_ENTRY, env: { ELECTRON_RUN_AS_NODE: '1' } };
  return { command: process.execPath, entry: STDIO_ENTRY, env: {} };
}

/**
 * @param {{
 *   config: import('./config.mjs').ConfigStore,
 *   projectDir: string,
 *   port?: number | (() => number | undefined),
 *   root?: string,
 *   contentDir?: string,
 *   onChange?: (info: { root: string, contentDir: string, demo: boolean }) => void,
 *   mcpStdio?: McpStdioLaunch,
 * }} options `root` / `contentDir` pin the folder (tests, scripts): then the settings cannot change it.
 *   `mcpStdio` says how MCP clients start the stdio server (default: this Node.js or Electron binary).
 */
export function createAppHandler({ config, projectDir, port, root: pinnedRoot, contentDir: pinnedContentDir, onChange, mcpStdio = defaultStdioLaunch() }) {
  const currentPort = () => (typeof port === 'function' ? port() : port);
  /**
   * The port this request really arrived on: the socket's local port, else the configured / bound one. Every host
   * (npm start, desktop, Vite dev and preview) answers with the port the client connected to, even when the handler
   * was created before the server listened or never learned its port.
   * @param {import('node:http').IncomingMessage} req
   */
  const requestPort = (req) => {
    const local = req?.socket?.localPort;
    return Number.isInteger(local) && local > 0 ? local : currentPort();
  };
  /** @type {string | undefined} one demo copy per process, reused when switching back to the demo */
  let demoRoot;
  /** @type {{ root: string, contentDir: string, demo: boolean, handler: ReturnType<typeof createApiHandler> }} */
  let active;

  function build() {
    const c = config.load();
    const contentDir = pinnedContentDir ?? c.contentDir;
    const demo = pinnedRoot ? false : c.demo;
    let root = pinnedRoot ? path.resolve(pinnedRoot) : c.root;
    if (demo) root = demoRoot ??= prepareDemoRoot({ projectDir, contentDir });
    const handler = createApiHandler({ root, contentDir, demo, watchIntervalMs: c.watchIntervalMs, port });
    active = { root, contentDir, demo, handler };
    onChange?.({ root, contentDir, demo });
  }
  build();

  function settingsBody() {
    const c = config.load();
    return {
      mode: config.mode,
      root: active.demo ? '' : active.root,
      contentDir: active.contentDir,
      demo: active.demo,
      file: c.file,
      envOverride: c.envOverride,
      pinned: Boolean(pinnedRoot),
    };
  }

  /** @param {{ root?: unknown, contentDir?: unknown }} body */
  function target(body) {
    if (typeof body.root !== 'string' || !body.root.trim()) throw new HttpError(400, 'folder required', 'invalid_root');
    try {
      return { root: path.resolve(projectDir, body.root.trim()), contentDir: cleanContentDir(body.contentDir) };
    } catch (e) {
      if (e instanceof ConfigError) throw new HttpError(400, e.message, e.code);
      throw e;
    }
  }

  async function handleSettings(req, res, route) {
    const method = (req.method || 'GET').toUpperCase();
    const crossSite = crossSiteReason(req, currentPort());
    if (crossSite) throw new HttpError(403, crossSite, CODES.forbidden);
    if (method !== 'GET' && req.headers['x-hq'] !== '1') throw new HttpError(403, 'missing X-HQ header', CODES.forbidden);

    if (route === '/api/settings') {
      if (method === 'GET') return send(res, 200, settingsBody());
      if (method !== 'PUT') throw new HttpError(405, 'method not allowed', CODES.methodNotAllowed);
      if (pinnedRoot) throw new HttpError(409, 'the content folder was set when the server started', 'pinned');
      const body = await readJson(req);
      try {
        config.save({ root: body.root, contentDir: body.contentDir });
      } catch (e) {
        if (e instanceof ConfigError) throw new HttpError(e.code === 'env_override' ? 409 : 400, e.message, e.code);
        throw e;
      }
      build();
      return send(res, 200, settingsBody());
    }
    // /api/settings/test
    if (method !== 'POST') throw new HttpError(405, 'method not allowed', CODES.methodNotAllowed);
    const { root, contentDir } = target(await readJson(req));
    return send(res, 200, await checkLocalRepo({ root, contentDir }));
  }

  const mcp = createMcpHttpHandler({ config, port: currentPort, getApi: () => active.handler });

  /**
   * The stdio command for MCP clients. Desktop: the app's settings folder (it follows folder switches). Web: the
   * app folder's `.env.local`, plus the values the stdio process could not see by itself: a folder that comes
   * from the environment or was pinned at start, a read-only mode set in the environment, and the port when this
   * server is not on the configured one (so the stdio server can forward to it).
   */
  /** @param {import('node:http').IncomingMessage} req */
  function stdioCommand(req) {
    const c = config.load();
    const args = [mcpStdio.entry];
    if (config.mode === 'desktop') args.push('--user-data-dir', path.dirname(config.file));
    else {
      if (!active.demo && (pinnedRoot || c.envOverride)) args.push('--root', active.root, '--content-dir', active.contentDir);
      if (c.mcpEnvOverride && c.mcp === 'read-only') args.push('--read-only');
      const p = requestPort(req);
      if (p && p !== c.port) args.push('--port', String(p));
    }
    return { command: mcpStdio.command, args, env: { ...(mcpStdio.env ?? {}) } };
  }

  /** What the Settings page needs to show MCP connection snippets. */
  function mcpConfigBody(req) {
    const c = config.load();
    const host = String(req.headers.host ?? `127.0.0.1:${requestPort(req) ?? ''}`);
    return {
      enabled: c.mcp !== 'off',
      readOnly: c.mcp === 'read-only',
      mode: c.mcp,
      /** web: HQ_MCP is set in the environment, so the Settings page cannot change the mode */
      modeLocked: c.mcpEnvOverride,
      settingsMode: config.mode,
      file: c.file,
      demo: active.demo,
      platform: process.platform,
      http: { url: `http://${host}/api/mcp` },
      stdio: stdioCommand(req),
      token: config.mcpToken(),
    };
  }

  async function handleMcpConfig(req, res, route) {
    const method = (req.method || 'GET').toUpperCase();
    const crossSite = crossSiteReason(req, currentPort());
    if (crossSite) throw new HttpError(403, crossSite, CODES.forbidden);
    if (method !== 'GET' && req.headers['x-hq'] !== '1') throw new HttpError(403, 'missing X-HQ header', CODES.forbidden);
    if (route === '/api/mcp/config') {
      if (method === 'GET') return send(res, 200, mcpConfigBody(req));
      if (method !== 'PUT') throw new HttpError(405, 'method not allowed', CODES.methodNotAllowed);
      const body = await readJson(req);
      try {
        config.setMcpMode(body?.mode);
      } catch (e) {
        if (e instanceof ConfigError) throw new HttpError(e.code === 'env_override' ? 409 : 400, e.message, e.code);
        throw e;
      }
      return send(res, 200, mcpConfigBody(req));
    }
    // /api/mcp/token
    if (method !== 'POST') throw new HttpError(405, 'method not allowed', CODES.methodNotAllowed);
    await readJson(req);
    try {
      config.regenerateMcpToken();
    } catch (e) {
      if (e instanceof ConfigError) throw new HttpError(409, e.message, e.code);
      throw e;
    }
    return send(res, 200, mcpConfigBody(req));
  }

  /**
   * GET /api/mcp/hello?nonce=<hex>: proves to the stdio proxy that this server holds the MCP token (helloProof over
   * the nonce and the port the request arrived on) and tells it which folder is served. Same cross-site rules as the config
   * routes; the token itself is never sent.
   */
  function handleMcpHello(req, res) {
    const crossSite = crossSiteReason(req, currentPort());
    if (crossSite) return send(res, 403, { error: crossSite, code: CODES.forbidden });
    if ((req.method || 'GET').toUpperCase() !== 'GET') return send(res, 405, { error: 'method not allowed', code: CODES.methodNotAllowed });
    if (config.load().mcp === 'off') return send(res, 404, { error: 'The MCP server is turned off.', code: 'mcp_disabled' });
    const nonce = new URL(req.url || '/', 'http://localhost').searchParams.get('nonce');
    if (!isHelloNonce(nonce)) return send(res, 400, { error: 'nonce must be 32 to 128 lower-case hex characters', code: 'invalid_nonce' });
    const token = config.mcpToken();
    return send(res, 200, {
      app: 'project-hq',
      proof: helloProof(token, requestPort(req), /** @type {string} */ (nonce)),
      demo: active.demo,
      ...(active.demo ? {} : { contentPath: path.resolve(active.root, active.contentDir) }),
    });
  }

  /** @type {import('node:http').RequestListener & ((req: any, res: any, next?: (err?: unknown) => void) => void)} */
  const handler = (req, res, next) => {
    const route = (req.url || '/').split('?')[0];
    if (route === '/api/mcp') return mcp(req, res);
    if (route === '/api/mcp/hello') return handleMcpHello(req, res);
    if (route === '/api/settings' || route === '/api/settings/test' || route === '/api/mcp/config' || route === '/api/mcp/token') {
      const run = route.startsWith('/api/mcp/') ? handleMcpConfig : handleSettings;
      run(req, res, route).catch((err) => {
        const status = err instanceof HttpError ? err.status : 500;
        if (status === 500) console.error('[project-hq api]', err);
        const code = err instanceof HttpError ? err.code : CODES.serverError;
        if (!res.headersSent) send(res, status, { error: redactCredentials(err instanceof Error ? err.message : String(err)), code });
        else res.end();
      });
      return;
    }
    active.handler(req, res, next);
  };

  return Object.assign(handler, {
    /** The folder currently served. */
    current: () => ({ root: active.root, contentDir: active.contentDir, demo: active.demo }),
  });
}
