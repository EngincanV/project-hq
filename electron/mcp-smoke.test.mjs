// The MCP part of the desktop smoke test, run against the stdio server under plain Node.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkStdioServer, runStdioSession } from './mcp-smoke.mjs';

const ENTRY = fileURLToPath(new URL('../server/mcp/stdio.mjs', import.meta.url));

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-mcp-smoke-'));
  fs.mkdirSync(path.join(dir, 'content', 'projects', 'alpha', 'notes'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'content', 'projects', 'alpha', 'project.json'), JSON.stringify({ schema: 1, name: 'Alpha', type: 'other', status: 'idea' }));
  return dir;
}

describe('checkStdioServer', () => {
  it('passes for a working server and reports direct mode; the write lands', async () => {
    const root = repo();
    const result = await checkStdioServer({ command: process.execPath, args: [ENTRY, '--root', root, '--no-proxy'], env: {} }, { project: 'alpha', write: { name: 'hello', text: '# Hello\n' } });
    expect(result).toMatchObject({ mode: 'direct', serverName: 'project-hq' });
    expect(result.tools).toBeGreaterThan(5);
    expect(fs.readFileSync(path.join(root, 'content', 'projects', 'alpha', 'notes', 'hello.md'), 'utf8')).toBe('# Hello\n');
  });

  it('fails with a readable reason when the project is missing or the server cannot start', async () => {
    const root = repo();
    await expect(checkStdioServer({ command: process.execPath, args: [ENTRY, '--root', root, '--no-proxy'] }, { project: 'beta' })).rejects.toThrow(/project_list did not list "beta"/);
    await expect(checkStdioServer({ command: process.execPath, args: [ENTRY, '--root', path.join(root, 'nope'), '--no-proxy'] }, { project: 'alpha' })).rejects.toThrow(/exited/);
  });

  it('runStdioSession rejects output that is not JSON', async () => {
    await expect(runStdioSession({ command: process.execPath, args: ['-e', 'console.log("hello")'], messages: [{ jsonrpc: '2.0', id: 1, method: 'ping' }] })).rejects.toThrow(/not JSON/);
  });
});
