// The one place that decides where the local server's settings come from and where they are saved.
//
// - `web` mode (`npm start`, `npm run dev`): environment variables first, then the git-ignored `.env.local` at
//   the app folder (KEY=VALUE lines), then defaults. Saving writes `HQ_ROOT` / `HQ_CONTENT_DIR` into `.env.local`
//   without touching other lines.
// - `desktop` mode (Electron): a JSON file in Electron's `userData` folder (`settings.json`). The environment is
//   not read, so a shell variable can never point the installed app somewhere unexpected.
//
// Both modes resolve to the same shape, so the API, the Settings page and the local repository form work the same.
//
// The MCP server (server/mcp/) adds two settings: whether it is on (`HQ_MCP` = on | off | read-only; desktop:
// `"mcp"` in settings.json) and its bearer token (`HQ_MCP_TOKEN`; desktop: `"mcpToken"`), generated on first need
// and saved in the same file. The Settings page changes the mode through `setMcpMode`.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_WATCH_INTERVAL_MS, hqRootValue, loadServerConfig, mergeEnvLine, parseEnvFile, PROJECT_DIR } from './env.mjs';

export const SETTINGS_FILE = 'settings.json';

/** Error with a stable `code` the API sends to the UI. */
export class ConfigError extends Error {
  /** @param {string} message @param {string} code */
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

/**
 * @typedef {object} ResolvedConfig
 * @property {'web' | 'desktop'} mode
 * @property {string} root absolute content repository root (the app folder in demo mode)
 * @property {string} contentDir sub-folder of `root` that holds the content
 * @property {number} port preferred port (web: `PORT`; desktop: the port used last time, 0 = any)
 * @property {boolean} demo no content location configured: serve a throw-away copy of the demo content
 * @property {number} watchIntervalMs how often the UI polls for outside changes (0 = off)
 * @property {string} file where settings are saved (`.env.local` or `settings.json`)
 * @property {boolean} envOverride web mode: `HQ_ROOT` comes from the environment, so saving cannot change it
 * @property {McpMode} mcp whether the MCP server answers (`off` = disabled; `read-only` = no write tools)
 * @property {boolean} mcpEnvOverride web mode: `HQ_MCP` comes from the environment, so saving cannot change it
 */

/** @typedef {'on' | 'off' | 'read-only'} McpMode */

/** The values `setMcpMode` accepts (what the Settings page sends). */
export const MCP_MODES = /** @type {const} */ (['on', 'read-only', 'off']);

/**
 * `HQ_MCP` / settings.json `mcp`: `off` (also `false`, `0`, `no`, `disabled`), `read-only`, anything else = `on`.
 * @param {unknown} raw
 * @returns {McpMode}
 */
export function mcpMode(raw) {
  if (raw === false) return 'off';
  const v = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (['off', 'false', '0', 'no', 'disabled'].includes(v)) return 'off';
  if (['read-only', 'readonly', 'ro'].includes(v)) return 'read-only';
  return 'on';
}

/** A new random MCP bearer token (256 bits, URL-safe). */
export function newMcpToken() {
  return randomBytes(32).toString('base64url');
}

/** A usable stored token: 16 to 200 visible ASCII characters. */
const isToken = (value) => typeof value === 'string' && /^[\x21-\x7e]{16,200}$/.test(value);

/** @param {unknown} raw */
function watchInterval(raw) {
  const n = raw === undefined || raw === null || raw === '' ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : DEFAULT_WATCH_INTERVAL_MS;
}

/**
 * Validates a content folder (relative to the root, POSIX or native separators, `.` = the root itself).
 * @param {unknown} value
 * @returns {string}
 */
export function cleanContentDir(value) {
  if (value === undefined || value === null || value === '') return 'content';
  if (typeof value !== 'string' || value.includes('\0')) throw new ConfigError('invalid content folder', 'invalid_content_dir');
  const s = value.trim().replace(/\\/g, '/').replace(/\/+$/, '') || '.';
  if (s.startsWith('/') || /^[a-zA-Z]:/.test(s) || s.split('/').includes('..')) {
    throw new ConfigError('the content folder must be inside the repository folder', 'invalid_content_dir');
  }
  return s;
}

/**
 * Validates a repository folder chosen in the UI: an existing directory. Relative paths are resolved against
 * `base` (the app folder in web mode). An empty value means "no folder" (demo mode).
 * @param {unknown} value
 * @param {string} base
 * @returns {string} absolute path, or '' for none
 */
export function cleanRoot(value, base) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.includes('\0')) throw new ConfigError('invalid folder', 'invalid_root');
  const s = value.trim();
  if (!s) return '';
  const abs = path.resolve(base, s);
  let st;
  try {
    st = fs.statSync(abs);
  } catch {
    throw new ConfigError(`folder not found: ${abs}`, 'root_not_found');
  }
  if (!st.isDirectory()) throw new ConfigError(`not a folder: ${abs}`, 'root_not_directory');
  return abs;
}

/** @param {string} file */
function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

/** Write through a temp file + rename, so a crash never leaves half a settings file. */
function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  fs.renameSync(tmp, file);
}

/**
 * @param {{ mode?: 'web' | 'desktop', projectDir?: string, userDataDir?: string, env?: NodeJS.ProcessEnv }} [options]
 */
export function createConfigStore({ mode = 'web', projectDir = PROJECT_DIR, userDataDir, env = process.env } = {}) {
  if (mode === 'desktop' && !userDataDir) throw new Error('desktop mode needs userDataDir');
  const file = mode === 'desktop' ? path.join(/** @type {string} */ (userDataDir), SETTINGS_FILE) : path.join(projectDir, '.env.local');

  /** Desktop settings file as an object ({} when missing or unreadable). */
  function readJson() {
    try {
      const v = JSON.parse(readText(file) || '{}');
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch {
      return {};
    }
  }

  /** @returns {ResolvedConfig} */
  function load() {
    if (mode === 'desktop') {
      const data = readJson();
      const root = typeof data.root === 'string' && data.root ? path.resolve(data.root) : '';
      let contentDir = 'content';
      try {
        contentDir = cleanContentDir(data.contentDir);
      } catch {
        // keep the default: a hand-edited bad value must not stop the app from starting
      }
      const port = Number.isInteger(data.lastPort) && data.lastPort > 0 && data.lastPort < 65536 ? data.lastPort : 0;
      return { mode, root: root || projectDir, contentDir, port, demo: !root, watchIntervalMs: watchInterval(data.watchIntervalMs), file, envOverride: false, mcp: mcpMode(data.mcp), mcpEnvOverride: false };
    }
    return {
      mode,
      ...loadServerConfig({ env, projectDir }),
      file,
      envOverride: Boolean(env.HQ_ROOT),
      mcp: mcpMode(env.HQ_MCP || parseEnvFile(readText(file)).HQ_MCP),
      mcpEnvOverride: Boolean(env.HQ_MCP),
    };
  }

  /**
   * The MCP bearer token. Read fresh on every call (another process, e.g. the stdio MCP server, may have created
   * it). With `create` (default) a missing token is generated and saved: desktop `settings.json` `mcpToken`, web
   * `.env.local` `HQ_MCP_TOKEN` (other lines untouched). In web mode `HQ_MCP_TOKEN` in the environment wins.
   * @param {{ create?: boolean }} [options]
   * @returns {string | undefined}
   */
  function mcpToken({ create = true } = {}) {
    if (mode === 'desktop') {
      const data = readJson();
      if (isToken(data.mcpToken)) return data.mcpToken;
      if (!create) return undefined;
      const token = newMcpToken();
      writeAtomic(file, JSON.stringify({ ...data, mcpToken: token }, null, 2) + '\n');
      return token;
    }
    if (isToken(env.HQ_MCP_TOKEN)) return env.HQ_MCP_TOKEN;
    const text = readText(file);
    const stored = parseEnvFile(text).HQ_MCP_TOKEN;
    if (isToken(stored)) return stored;
    if (!create) return undefined;
    const token = newMcpToken();
    writeAtomic(file, mergeEnvLine(text, 'HQ_MCP_TOKEN', token));
    return token;
  }

  /**
   * Replaces the MCP token with a new random one (clients configured with the old one stop working).
   * @returns {string}
   */
  function regenerateMcpToken() {
    const token = newMcpToken();
    if (mode === 'desktop') {
      writeAtomic(file, JSON.stringify({ ...readJson(), mcpToken: token }, null, 2) + '\n');
      return token;
    }
    if (env.HQ_MCP_TOKEN) throw new ConfigError('HQ_MCP_TOKEN is set in the environment, which wins over .env.local', 'env_override');
    writeAtomic(file, mergeEnvLine(readText(file), 'HQ_MCP_TOKEN', token));
    return token;
  }

  /**
   * Turns the MCP server on, read-only or off (the Settings page). Desktop: `"mcp"` in settings.json; web: the
   * `HQ_MCP=` line of `.env.local`, other lines untouched. Takes effect at once: every MCP request reads the mode.
   * @param {unknown} value one of MCP_MODES
   * @returns {McpMode}
   */
  function setMcpMode(value) {
    if (typeof value !== 'string' || !MCP_MODES.includes(/** @type {McpMode} */ (value))) {
      throw new ConfigError(`mode must be one of ${MCP_MODES.join(', ')}`, 'invalid_mcp_mode');
    }
    const next = /** @type {McpMode} */ (value);
    if (mode === 'desktop') {
      writeAtomic(file, JSON.stringify({ ...readJson(), mcp: next }, null, 2) + '\n');
      return next;
    }
    if (env.HQ_MCP) throw new ConfigError('HQ_MCP is set in the environment, which wins over .env.local', 'env_override');
    writeAtomic(file, mergeEnvLine(readText(file), 'HQ_MCP', next));
    return next;
  }

  /**
   * Saves the content location chosen in the UI and returns the new configuration. `root: ''` goes back to the
   * demo content.
   * @param {{ root?: unknown, contentDir?: unknown }} input
   * @returns {ResolvedConfig}
   */
  function save(input) {
    const root = cleanRoot(input.root, projectDir);
    const contentDir = cleanContentDir(input.contentDir);
    if (root) {
      const contentAbs = path.resolve(root, contentDir);
      if (contentAbs !== root && !contentAbs.startsWith(root + path.sep)) {
        throw new ConfigError('the content folder must be inside the repository folder', 'invalid_content_dir');
      }
    }
    if (mode === 'desktop') {
      const data = readJson();
      writeAtomic(file, JSON.stringify({ ...data, root, contentDir }, null, 2) + '\n');
      return load();
    }
    if (env.HQ_ROOT || (env.HQ_CONTENT_DIR && env.HQ_CONTENT_DIR !== contentDir)) {
      throw new ConfigError('HQ_ROOT / HQ_CONTENT_DIR are set in the environment, which wins over .env.local', 'env_override');
    }
    let text = readText(file);
    text = mergeEnvLine(text, 'HQ_ROOT', root ? hqRootValue(root, projectDir) : '');
    text = mergeEnvLine(text, 'HQ_CONTENT_DIR', contentDir);
    writeAtomic(file, text);
    return load();
  }

  /**
   * Remembers values the app manages itself (desktop: `lastPort`). No-op in web mode.
   * @param {{ lastPort?: number }} patch
   */
  function remember(patch) {
    if (mode !== 'desktop') return;
    writeAtomic(file, JSON.stringify({ ...readJson(), ...patch }, null, 2) + '\n');
  }

  return { mode, file, load, save, remember, mcpToken, regenerateMcpToken, setMcpMode };
}

/** @typedef {ReturnType<typeof createConfigStore>} ConfigStore */
