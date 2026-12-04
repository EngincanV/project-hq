// Pure helpers for Settings > Claude (MCP): the connection snippets built from GET /api/mcp/config. Nothing here
// hard-codes a path; every command and file name comes from the server, which knows how this installation runs.
//
// Syntax checked against the Claude Code docs (`claude mcp add [options] <name> -- <command> [args...]`; `--env`
// needs another option between it and the name; `--transport http <name> <url> --header "…"`) and the MCP docs
// for `claude_desktop_config.json` (`mcpServers.<name>.command / args / env`).
import type { McpStdio } from './mcpServices';

/** Name the server gets in the client's configuration. */
export const MCP_SERVER_NAME = 'project-hq';

/** Characters that never need quoting in a POSIX shell word. */
const POSIX_SAFE = /^[A-Za-z0-9_\-./:=@%+,]+$/;

/** One word for a POSIX shell (sh, bash, zsh): quoted with single quotes when needed. */
export function posixQuote(word: string): string {
  if (word !== '' && POSIX_SAFE.test(word)) return word;
  return `'${word.replace(/'/g, `'\\''`)}'`;
}

/**
 * One word for Windows PowerShell and cmd.exe: double quotes when it has spaces or shell characters. Windows
 * paths cannot contain `"`, so no escaping is needed for the values this page shows.
 */
export function windowsQuote(word: string): string {
  if (word !== '' && /^[A-Za-z0-9_\-./:=@\\]+$/.test(word)) return word;
  return `"${word.replace(/"/g, '\\"')}"`;
}

export type ShellKind = 'posix' | 'windows';

/** Which shell the snippets are written for, from the server's `process.platform`. */
export function shellFor(platform: string): ShellKind {
  return platform === 'win32' ? 'windows' : 'posix';
}

function quoter(shell: ShellKind) {
  return shell === 'windows' ? windowsQuote : posixQuote;
}

/**
 * `claude mcp add` for the stdio server, user scope (available in every project). Environment variables go first,
 * with `--transport stdio` between them and the name, as the docs require.
 */
export function claudeCodeStdioCommand(stdio: McpStdio, shell: ShellKind): string {
  const q = quoter(shell);
  const envPairs = Object.entries(stdio.env ?? {}).map(([k, v]) => `--env ${q(`${k}=${v}`)}`);
  return ['claude mcp add', ...envPairs, '--transport stdio --scope user', MCP_SERVER_NAME, '--', q(stdio.command), ...stdio.args.map(q)].join(' ');
}

/** `claude mcp add` for the HTTP endpoint with the bearer token header. */
export function claudeCodeHttpCommand(url: string, token: string, shell: ShellKind): string {
  const q = quoter(shell);
  return ['claude mcp add --transport http --scope user', MCP_SERVER_NAME, q(url), '--header', q(authHeader(token))].join(' ');
}

/** The `mcpServers` block for `claude_desktop_config.json`. */
export function claudeDesktopConfig(stdio: McpStdio): string {
  const server: { command: string; args: string[]; env?: Record<string, string> } = { command: stdio.command, args: stdio.args };
  if (stdio.env && Object.keys(stdio.env).length) server.env = stdio.env;
  return JSON.stringify({ mcpServers: { [MCP_SERVER_NAME]: server } }, null, 2);
}

export function authHeader(token: string): string {
  return `Authorization: Bearer ${token}`;
}

/** What the page shows instead of the token: bullets and the last four characters. */
export function maskToken(token: string): string {
  return `••••${token.slice(-4)}`;
}

/** The last four characters, for the accessible name of the masked token. */
export function tokenTail(token: string): string {
  return token.slice(-4);
}
