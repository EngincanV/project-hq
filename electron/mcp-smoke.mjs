// MCP part of the desktop smoke test (`electron . --smoke-test`): starts the stdio MCP server exactly the way the
// Settings page tells Claude Desktop / Claude Code to (the command, arguments and environment of GET
// /api/mcp/config: the app binary in run-as-node mode with the entry inside app.asar), speaks a short session and
// checks the answers. No Electron import, so it also runs under plain Node (tests).
import { spawn } from 'node:child_process';

/**
 * Runs one stdio session: writes each message as a JSON line, collects the answers by id and closes stdin when
 * every request was answered.
 * @param {{ command: string, args: string[], env?: Record<string, string>, messages: object[], timeoutMs?: number }} options
 * @returns {Promise<{ responses: Map<unknown, any>, stderr: string, code: number | null }>}
 */
export function runStdioSession({ command, args, env = {}, messages, timeoutMs = 30_000 }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const waiting = new Set(messages.filter((m) => 'id' in m).map((m) => /** @type {any} */ (m).id));
    const responses = new Map();
    let stderr = '';
    let buffer = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`no answer within ${timeoutMs} ms; stderr: ${stderr.trim()}`));
    }, timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.stderr.on('data', (c) => (stderr += c));
    child.stdout.on('data', (c) => {
      buffer += c;
      let nl;
      while ((nl = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        if (!line.trim()) continue;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          child.kill();
          clearTimeout(timer);
          reject(new Error(`stdout carried something that is not JSON: ${line.slice(0, 200)}`));
          return;
        }
        responses.set(msg.id, msg);
        waiting.delete(msg.id);
        if (!waiting.size) child.stdin.end();
      }
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (waiting.size) reject(new Error(`the server exited (${code}) before answering; stderr: ${stderr.trim()}`));
      else resolve({ responses, stderr, code });
    });
    for (const m of messages) child.stdin.write(JSON.stringify(m) + '\n');
    if (!waiting.size) child.stdin.end();
  });
}

const INIT = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'project-hq-smoke', version: '1' } },
};

/**
 * initialize + tools/list + project_list (+ one note_write when `write` is set) through the stdio server.
 * Throws with a readable reason when an answer is not what a working server gives.
 * @param {{ command: string, args: string[], env?: Record<string, string> }} stdio from GET /api/mcp/config
 * @param {{ project: string, write?: { name: string, text: string } }} expect
 * @returns {Promise<{ tools: number, mode: string, serverName: string }>}
 */
export async function checkStdioServer(stdio, { project, write }) {
  const messages = [
    INIT,
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'project_list', arguments: {} } },
  ];
  if (write) messages.push({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'note_write', arguments: { project, ...write } } });
  const { responses, stderr } = await runStdioSession({ ...stdio, messages });
  const init = responses.get(1);
  if (!init?.result?.serverInfo?.name || typeof init.result.protocolVersion !== 'string') throw new Error(`bad initialize answer: ${JSON.stringify(init)}`);
  const tools = responses.get(2)?.result?.tools;
  if (!Array.isArray(tools) || !tools.some((t) => t.name === 'project_list')) throw new Error(`bad tools/list answer: ${JSON.stringify(responses.get(2))}`);
  const list = responses.get(3)?.result;
  const slugs = list?.structuredContent?.projects?.map((p) => p.slug);
  if (list?.isError || !Array.isArray(slugs) || !slugs.includes(project)) throw new Error(`project_list did not list "${project}": ${JSON.stringify(list)}`);
  if (write) {
    const w = responses.get(4)?.result;
    if (!w || w.isError) throw new Error(`note_write failed: ${JSON.stringify(responses.get(4))}`);
  }
  const mode = /forwarding to the running app/.test(stderr) ? 'proxy' : /working directly/.test(stderr) ? 'direct' : 'unknown';
  return { tools: tools.length, mode, serverName: init.result.serverInfo.name };
}
