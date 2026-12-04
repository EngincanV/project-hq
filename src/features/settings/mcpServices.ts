// What Settings > Claude (MCP) does to the outside world: the local server's MCP settings routes
// (server/app.mjs). Injected so tests can replace it.

export type McpMode = 'on' | 'read-only' | 'off';

/** How an MCP client starts the stdio server. */
export interface McpStdio {
  command: string;
  args: string[];
  env: Record<string, string>;
}

/** `GET /api/mcp/config`. */
export interface McpConfig {
  enabled: boolean;
  readOnly: boolean;
  mode: McpMode;
  /** `HQ_MCP` is set in the environment, so the mode cannot be changed here. */
  modeLocked: boolean;
  /** Where settings are saved: `.env.local` (web) or the desktop app's `settings.json`. */
  settingsMode: 'web' | 'desktop';
  file: string;
  /** The app shows its temporary demo content. */
  demo: boolean;
  /** `process.platform` of the computer the app runs on (also where the MCP client runs). */
  platform: string;
  http: { url: string };
  stdio: McpStdio;
  /** The bearer token for `POST /api/mcp`. Shown masked; copied only on request. */
  token: string;
}

/** An API error with its stable code (`env_override`, `invalid_mcp_mode`, …). */
export class McpSettingsError extends Error {
  constructor(
    message: string,
    readonly code: string | undefined,
  ) {
    super(message);
  }
}

export interface McpServices {
  load(): Promise<McpConfig>;
  setMode(mode: McpMode): Promise<McpConfig>;
  /** Replaces the token; clients that use HTTP must be updated. */
  regenerateToken(): Promise<McpConfig>;
}

async function call(method: string, route: string, body?: unknown): Promise<McpConfig> {
  const res = await fetch(`./api/mcp${route}`, {
    method,
    cache: 'no-store',
    headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json', 'X-HQ': '1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!res.ok) throw new McpSettingsError(data.error ?? `HTTP ${res.status}`, data.code);
  return data as McpConfig;
}

export function createMcpServices(): McpServices {
  return {
    load: () => call('GET', '/config'),
    setMode: (mode) => call('PUT', '/config', { mode }),
    regenerateToken: () => call('POST', '/token', {}),
  };
}
