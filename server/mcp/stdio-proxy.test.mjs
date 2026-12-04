// The stdio proxy under failure (fix round D6 / D7, C2, I2, L-5, L-6): transport refusals become JSON-RPC errors for
// the original id, the peer must prove it holds the token before the token is sent, a write that may have been
// applied is never replayed, and a session started before the app picks the app up later. Each test uses its own
// desktop settings folder and temp repo; fake servers listen on loopback only.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { createConfigStore } from '../config.mjs';
import { startServer } from '../server.mjs';
import { helloProof } from './http.mjs';

const ENTRY = path.resolve(import.meta.dirname, 'stdio.mjs');
const TOKEN = 'proxy-test-token-0123456789abcdefghij';
const tempDir = (name) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const cleanups = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()();
});

function repo() {
  const dir = tempDir('hq-mcp-proxy-repo-');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const p = path.join(dir, 'content', 'projects', 'alpha');
  fs.mkdirSync(path.join(p, 'notes'), { recursive: true });
  fs.writeFileSync(path.join(p, 'project.json'), JSON.stringify({ schema: 1, name: 'Alpha', type: 'other', status: 'idea' }));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function userData(settings) {
  const dir = tempDir('hq-mcp-proxy-ud-');
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ mcpToken: TOKEN, ...settings }));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** An interactive stdio session: send() resolves with the next answer line. */
function session(args, env = {}) {
  const child = spawn(process.execPath, [ENTRY, ...args], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, HQ_ROOT: '', HQ_MCP: '', ...env } });
  let err = '';
  child.stderr.on('data', (c) => (err += c));
  const waiting = [];
  readline.createInterface({ input: child.stdout }).on('line', (line) => waiting.shift()?.(JSON.parse(line)));
  cleanups.push(() => new Promise((resolve) => (child.exitCode !== null ? resolve() : (child.once('close', resolve), child.stdin.end()))));
  return {
    send: (message) =>
      new Promise((resolve) => {
        waiting.push(resolve);
        child.stdin.write(JSON.stringify(message) + '\n');
      }),
    stderr: () => err,
  };
}

/**
 * A fake "app" on loopback: answers the hello like Project HQ when `prove` (else with a wrong proof) and calls
 * `onMcp(req, res, body)` for POST /api/mcp. Records every Authorization header it sees.
 */
async function fakeApp({ root, prove = true, onMcp }) {
  const seen = { auth: [], hello: 0 };
  const server = http.createServer((req, res) => {
    if (req.headers.authorization) seen.auth.push(req.headers.authorization);
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/mcp/hello') {
      seen.hello++;
      const nonce = url.searchParams.get('nonce');
      const proof = prove ? helloProof(TOKEN, server.address().port, nonce) : helloProof('some-other-token-0000000000000', server.address().port, nonce);
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ app: 'project-hq', proof, demo: false, contentPath: path.join(root, 'content') }));
    }
    if (url.pathname === '/api/health') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ app: 'project-hq', contentPath: path.join(root, 'content') }));
    }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => onMcp(req, res, Buffer.concat(chunks).toString('utf8')));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  cleanups.push(() => new Promise((r) => (server.closeAllConnections?.(), server.close(() => r()))));
  return { port: server.address().port, seen, server };
}

const call = (id, name, args) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
const noteWrite = (id, name) => call(id, 'note_write', { project: 'alpha', name, text: `# ${name}` });
const notePath = (root, name) => path.join(root, 'content', 'projects', 'alpha', 'notes', `${name}.md`);

describe('stdio proxy: transport refusals keep the request id (C2, D6)', () => {
  it('turns 401, 413, 404 and a 500 text body into JSON-RPC errors for the original id', async () => {
    const root = repo();
    const answers = [
      [401, '{"jsonrpc":"2.0","id":null,"error":{"code":-32600,"message":"Unauthorized"}}'],
      [413, '{"jsonrpc":"2.0","id":null,"error":{"code":-32600,"message":"Request too large (limit 8 MB)."}}'],
      [404, '{"error":"The MCP server is turned off.","code":"mcp_disabled"}'],
      [500, 'Internal Server Error'],
    ];
    const app = await fakeApp({
      root,
      onMcp: (_req, res) => {
        const [status, body] = answers.shift();
        res.statusCode = status;
        res.end(body);
      },
    });
    const s = session(['--user-data-dir', userData({ root }), '--port', String(app.port)]);
    const r401 = await s.send({ jsonrpc: '2.0', id: 'a', method: 'tools/list' });
    expect(r401).toMatchObject({ id: 'a', error: { code: -32600 } });
    expect(r401.error.message).toMatch(/rejected the MCP token.*Settings > Claude \(MCP\)/);
    const r413 = await s.send({ jsonrpc: '2.0', id: 7, method: 'tools/list' });
    expect(r413.id).toBe(7);
    expect(r413.error.message).toMatch(/too large.*8 MB/);
    const r404 = await s.send({ jsonrpc: '2.0', id: 8, method: 'ping' });
    expect(r404).toMatchObject({ id: 8, error: { code: -32603 } });
    expect(r404.error.message).toMatch(/turned off/);
    const r500 = await s.send({ jsonrpc: '2.0', id: 9, method: 'ping' });
    expect(r500.id).toBe(9);
    expect(r500.error.message).toMatch(/internal error \(HTTP 500\)/);
    expect(app.seen.auth.every((h) => h === `Bearer ${TOKEN}`)).toBe(true);
  });

  it('carries an image of several MB through the real app (8 MiB body cap)', async () => {
    const root = repo();
    const ud = userData({ root });
    const config = createConfigStore({ mode: 'desktop', projectDir: root, userDataDir: ud });
    const app = await startServer({ port: 0, projectDir: root, config });
    cleanups.push(() => app.close());
    const s = session(['--user-data-dir', ud, '--port', String(app.port)]);
    // 3 MB of text in one call: far over the old 1 MB body cap; the tool itself answers (text limit), same id
    const r = await s.send(call(42, 'file_write', { path: 'projects/alpha/notes/big.md', text: 'x'.repeat(3 * 1024 * 1024) }));
    expect(r.id).toBe(42);
    expect(r.result.isError).toBe(true);
    expect(r.result.content[0].text).toMatch(/1 MB|1048576|limited/);
    expect(s.stderr()).toMatch(/forwarding to the running app/);
  });
});

describe('stdio proxy: the peer proves it holds the token before the token is sent (L-6, D7)', () => {
  it('never sends the token to a server that cannot answer the hello, and works directly instead', async () => {
    const root = repo();
    const app = await fakeApp({ root, prove: false, onMcp: (_req, res) => res.end('{}') });
    const s = session(['--user-data-dir', userData({ root }), '--port', String(app.port)]);
    const r = await s.send(noteWrite(1, 'direct'));
    expect(r.result.isError).toBe(false);
    expect(fs.existsSync(notePath(root, 'direct'))).toBe(true);
    expect(app.seen.hello).toBeGreaterThan(0);
    expect(app.seen.auth).toEqual([]);
  });
});

describe('stdio proxy: no replay of a write that may have been applied (L-5, I2, D7)', () => {
  it('answers a lost write with an "outcome unknown" error result, and replays a lost read directly', async () => {
    const root = repo();
    const app = await fakeApp({ root, onMcp: (req) => req.socket.destroy() });
    const s = session(['--user-data-dir', userData({ root }), '--port', String(app.port)]);
    const w = await s.send(noteWrite(3, 'lost'));
    expect(w.id).toBe(3);
    expect(w.result.isError).toBe(true);
    expect(w.result.structuredContent.code).toBe('outcome_unknown');
    expect(w.result.content[0].text).toMatch(/MAY have been applied.*read the current state first/);
    expect(fs.existsSync(notePath(root, 'lost'))).toBe(false);
    const read = await s.send(call(4, 'project_list', {}));
    expect(read.id).toBe(4);
    expect(read.result.structuredContent.projects[0].slug).toBe('alpha');
  });

  it('does not replay a write that timed out', async () => {
    const root = repo();
    const app = await fakeApp({ root, onMcp: () => {} });
    const s = session(['--user-data-dir', userData({ root }), '--port', String(app.port)], { HQ_MCP_PROXY_TIMEOUT_MS: '300' });
    const w = await s.send(noteWrite(5, 'slow'));
    expect(w.result.structuredContent.code).toBe('outcome_unknown');
    expect(fs.existsSync(notePath(root, 'slow'))).toBe(false);
  });
});

describe('stdio proxy: re-checks for the app (I2, D7)', () => {
  it('a session started before the app forwards to it once it runs', async () => {
    const root = repo();
    const ud = userData({ root });
    const config = createConfigStore({ mode: 'desktop', projectDir: root, userDataDir: ud });
    const first = await startServer({ port: 0, projectDir: root, config });
    const port = first.port;
    await first.close();
    const s = session(['--user-data-dir', ud, '--port', String(port)], { HQ_MCP_PROBE_MS: '50' });
    const before = await s.send({ jsonrpc: '2.0', id: 1, method: 'ping' });
    expect(before.result).toEqual({});
    expect(s.stderr()).toMatch(/working directly/);
    const app = await startServer({ port, projectDir: root, config });
    cleanups.push(() => app.close());
    await new Promise((r) => setTimeout(r, 120));
    const w = await s.send(noteWrite(2, 'later'));
    expect(w.result.isError).toBe(false);
    expect(s.stderr()).toMatch(/now forwarding to the running app/);
    expect(fs.existsSync(notePath(root, 'later'))).toBe(true);
  });
});

describe('stdio batches (S9)', () => {
  it('refuses a batch after a 2025-06-18 initialize, answers it for 2025-03-26', async () => {
    const root = repo();
    const newer = session(['--root', root, '--no-proxy']);
    await newer.send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
    const refused = await newer.send([{ jsonrpc: '2.0', id: 2, method: 'ping' }]);
    expect(refused.error.message).toMatch(/batches are not allowed in protocol revision 2025-06-18/);
    const older = session(['--root', root, '--no-proxy']);
    await older.send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
    expect(await older.send([{ jsonrpc: '2.0', id: 2, method: 'ping' }])).toEqual([{ jsonrpc: '2.0', id: 2, result: {} }]);
  });
});
