// POST /api/mcp on the real server (startServer): auth, request checks, modern header rules, the Settings routes
// (/api/mcp/config, /api/mcp/token), HQ_MCP=off / read-only, and the content-folder switch.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createAppHandler } from '../app.mjs';
import { createConfigStore } from '../config.mjs';
import { startServer } from '../server.mjs';
import { helloProof } from './http.mjs';

const tempDir = (name) => fs.mkdtempSync(path.join(os.tmpdir(), name));

function appDir() {
  const dir = tempDir('hq-mcp-http-app-');
  fs.mkdirSync(path.join(dir, 'dist'));
  fs.writeFileSync(path.join(dir, 'dist', 'index.html'), '<!doctype html>app');
  fs.mkdirSync(path.join(dir, 'content', 'projects'), { recursive: true });
  return dir;
}

/** A git repo with one project "alpha" (or the given slug). */
function repo(slug = 'alpha') {
  const dir = tempDir('hq-mcp-http-repo-');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const p = path.join(dir, 'content', 'projects', slug);
  fs.mkdirSync(path.join(p, 'notes'), { recursive: true });
  fs.writeFileSync(path.join(p, 'project.json'), JSON.stringify({ schema: 1, name: slug.toUpperCase(), type: 'other', status: 'idea' }));
  fs.writeFileSync(path.join(p, 'notes', 'first.md'), `# First of ${slug}\n`);
  return dir;
}

function request(port, route, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: route, method, headers: { Host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text, json: () => JSON.parse(text) }));
    });
    req.on('error', reject);
    if (body !== undefined) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

const running = [];
afterEach(async () => {
  while (running.length) await running.pop().close();
});

async function start({ env = {}, root, desktop = false } = {}) {
  const projectDir = appDir();
  const config = desktop
    ? createConfigStore({ mode: 'desktop', projectDir, userDataDir: tempDir('hq-mcp-http-ud-') })
    : createConfigStore({ mode: 'web', projectDir, env });
  const s = await startServer({ port: 0, projectDir, root: desktop ? undefined : (root ?? repo()), config });
  running.push(s);
  const mcp = (body, headers = {}) =>
    request(s.port, '/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${config.mcpToken()}`, ...headers },
      body,
    });
  return { s, config, projectDir, mcp };
}

const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } } };
const modernMeta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} };
const modernHeaders = (method, name) => ({ 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': method, ...(name ? { 'Mcp-Name': name } : {}) });

describe('POST /api/mcp', () => {
  it('answers a legacy session: initialize, initialized (202), tools/list, tools/call', async () => {
    const { mcp } = await start();
    const r = await mcp(init);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toMatch(/application\/json/);
    expect(r.headers['mcp-session-id']).toBeUndefined();
    expect(r.json().result.protocolVersion).toBe('2025-11-25');
    const n = await mcp({ jsonrpc: '2.0', method: 'notifications/initialized' }, { 'MCP-Protocol-Version': '2025-11-25' });
    expect(n.status).toBe(202);
    expect(n.text).toBe('');
    const list = await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { 'MCP-Protocol-Version': '2025-11-25', 'Mcp-Session-Id': 'ignored' });
    expect(list.json().result.tools.length).toBe(48); // 20 core + 28 Studio
    const call = await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'note_write', arguments: { project: 'alpha', title: 'From HTTP', text: 'hi' } } });
    expect(call.json().result).toMatchObject({ isError: false, structuredContent: { name: 'from-http', created: true } });
  });

  it('serves modern requests with matching MCP headers, and refuses mismatches', async () => {
    const { mcp } = await start();
    const body = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'project_list', arguments: {}, _meta: modernMeta } };
    const good = await mcp(body, modernHeaders('tools/call', 'project_list'));
    expect(good.status).toBe(200);
    expect(good.json().result).toMatchObject({ resultType: 'complete', isError: false });
    for (const headers of [{}, modernHeaders('tools/list', 'project_list'), modernHeaders('tools/call'), modernHeaders('tools/call', 'other'), { ...modernHeaders('tools/call', 'project_list'), 'MCP-Protocol-Version': '2025-11-25' }]) {
      const bad = await mcp(body, headers);
      expect(bad.status).toBe(400);
      expect(bad.json().error.code).toBe(-32020);
    }
    const encoded = await mcp(body, modernHeaders('tools/call', `=?base64?${Buffer.from('project_list').toString('base64')}?=`));
    expect(encoded.status).toBe(200);
    const unknown = await mcp({ jsonrpc: '2.0', id: 2, method: 'nope', params: { _meta: modernMeta } }, modernHeaders('nope'));
    expect(unknown.status).toBe(404);
    expect(unknown.json().error.code).toBe(-32601);
    const unsupported = await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: { _meta: { ...modernMeta, 'io.modelcontextprotocol/protocolVersion': '2099-01-01' } } }, { 'MCP-Protocol-Version': '2099-01-01' });
    expect(unsupported.status).toBe(400);
    expect(unsupported.json().error.code).toBe(-32022);
    const noMeta = await mcp({ jsonrpc: '2.0', id: 4, method: 'tools/list' }, { 'MCP-Protocol-Version': '2026-07-28' });
    expect(noMeta.status).toBe(400);
    expect(noMeta.json().error.code).toBe(-32602);
    const legacyBadHeader = await mcp({ jsonrpc: '2.0', id: 5, method: 'tools/list' }, { 'MCP-Protocol-Version': '1999-01-01' });
    expect(legacyBadHeader.status).toBe(400);
  });

  it('requires the bearer token', async () => {
    const { mcp, config } = await start();
    const token = config.mcpToken();
    for (const auth of [undefined, '', 'Bearer', 'Bearer wrong-token-value-123', `Basic ${token}`, `Bearer ${token}x`, `Bearer ${token.slice(1)}`]) {
      const headers = { Authorization: auth };
      if (auth === undefined) headers.Authorization = '';
      const r = await mcp(init, headers);
      expect(r.status).toBe(401);
      expect(r.headers['www-authenticate']).toMatch(/Bearer/);
      expect(r.json().error).toBeTruthy();
    }
    expect((await mcp(init, { Authorization: `bearer ${token}` })).status).toBe(200);
  });

  it('puts the request id on HTTP-level refusals (D6) and refuses batches from clients newer than 2025-03-26 (S9)', async () => {
    const { s, mcp, config } = await start();
    const msg = { jsonrpc: '2.0', id: 'req-9', method: 'tools/list' };
    const cases = [
      [{ Authorization: 'Bearer wrong-token-value-123' }, 401],
      [{ 'Content-Type': 'text/plain' }, 415],
      [{ Accept: 'text/html' }, 406],
      [{ Origin: 'https://evil.example' }, 403],
    ];
    for (const [headers, status] of cases) {
      const r = await mcp(msg, headers);
      expect(r.status).toBe(status);
      expect(r.json().id, String(status)).toBe('req-9');
    }
    const batch = [{ jsonrpc: '2.0', id: 1, method: 'ping' }];
    expect((await mcp(batch, { 'MCP-Protocol-Version': '2025-06-18' })).status).toBe(400);
    expect((await mcp(batch, { 'MCP-Protocol-Version': '2025-11-25' })).json().error.message).toMatch(/only allowed in protocol revision 2025-03-26/);
    expect((await mcp(batch, { 'MCP-Protocol-Version': '2025-03-26' })).json()).toEqual([{ jsonrpc: '2.0', id: 1, result: {} }]);
    // the server's own token is never written into content (D11)
    const leak = await mcp({ jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'file_write', arguments: { path: 'projects/alpha/notes/leak.md', text: `token ${config.mcpToken()}` } } });
    expect(leak.json().result.isError).toBe(true);
    expect(leak.json().result.content[0].text).toMatch(/Project HQ MCP token/);
    expect(leak.json().result.content[0].text).not.toContain(config.mcpToken());
    // the hello proves the token without revealing it, bound to this server's port
    const nonce = 'ab'.repeat(16);
    const hello = await request(s.port, `/api/mcp/hello?nonce=${nonce}`);
    expect(hello.status).toBe(200);
    const body = hello.json();
    expect(body.app).toBe('project-hq');
    expect(body.proof).toBe(helloProof(config.mcpToken(), s.port, nonce));
    expect(body.proof).not.toBe(helloProof(config.mcpToken(), s.port + 1, nonce));
    expect(JSON.stringify(body)).not.toContain(config.mcpToken());
    expect((await request(s.port, '/api/mcp/hello?nonce=xyz')).status).toBe(400);
    expect((await request(s.port, `/api/mcp/hello?nonce=${nonce}`, { headers: { Origin: 'https://evil.example' } })).status).toBe(403);
  });

  it('keeps the host and origin checks, refuses GET / DELETE, bad bodies and bad types', async () => {
    const { s, mcp } = await start();
    expect((await mcp(init, { Host: 'evil.example' })).status).toBe(403);
    expect((await mcp(init, { Host: `127.0.0.1:${s.port + 1}` })).status).toBe(403);
    expect((await mcp(init, { Origin: 'http://evil.example' })).status).toBe(403);
    expect((await mcp(init, { Origin: `http://127.0.0.1:${s.port}` })).status).toBe(200);
    expect((await mcp(init, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    const get = await request(s.port, '/api/mcp');
    expect(get.status).toBe(405);
    expect(get.headers.allow).toBe('POST');
    expect((await request(s.port, '/api/mcp', { method: 'DELETE' })).status).toBe(405);
    const parse = await mcp('{not json');
    expect(parse.status).toBe(400);
    expect(parse.json().error.code).toBe(-32700);
    expect((await mcp(init, { 'Content-Type': 'text/plain' })).status).toBe(415);
    expect((await mcp(init, { Accept: 'text/html' })).status).toBe(406);
    expect((await mcp(init, { Accept: '*/*' })).status).toBe(200);
    // D6: 8 MiB for MCP (a 5 MB image as base64 fits), refused above
    const fits = await mcp(JSON.stringify({ ...init, pad: 'x'.repeat(7 * 1024 * 1024) }));
    expect(fits.status).toBe(200);
    const big = await mcp(JSON.stringify({ ...init, pad: 'x'.repeat(8 * 1024 * 1024) }));
    expect(big.status).toBe(413);
    const invalid = await mcp({ id: 1, method: 'ping' });
    expect(invalid.json().error.code).toBe(-32600);
    const batch = await mcp([{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }]);
    expect(batch.json()).toEqual([{ jsonrpc: '2.0', id: 1, result: {} }]);
  });

  it('HQ_MCP=off answers 404 and read-only hides write tools', async () => {
    const off = await start({ env: { HQ_MCP: 'off' } });
    const r = await off.mcp(init);
    expect(r.status).toBe(404);
    expect(r.json().error.data.code).toBe('mcp_disabled');
    expect(r.json().id).toBe(init.id);
    const ro = await start({ env: { HQ_MCP: 'read-only' } });
    const names = (await ro.mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).json().result.tools.map((t) => t.name);
    expect(names).toContain('note_read');
    expect(names).not.toContain('note_write');
    const rw = await start();
    const header = (await rw.mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { 'X-HQ-MCP-Read-Only': '1' })).json().result.tools;
    expect(header.every((t) => t.annotations.readOnlyHint)).toBe(true);
  });
});

describe('MCP settings routes', () => {
  it('GET /api/mcp/config returns what the Settings page needs, same-origin only', async () => {
    const { s, config } = await start();
    const r = await request(s.port, '/api/mcp/config');
    expect(r.status).toBe(200);
    const body = r.json();
    expect(body).toMatchObject({ enabled: true, readOnly: false, http: { url: `http://127.0.0.1:${s.port}/api/mcp` }, token: config.mcpToken() });
    expect(body).toMatchObject({ mode: 'on', modeLocked: false, settingsMode: 'web', demo: false, platform: process.platform });
    expect(body.stdio.command).toBe(process.execPath);
    expect(body.stdio.args[0]).toMatch(/server[\\/]mcp[\\/]stdio\.mjs$/);
    // the folder was pinned at start, so the stdio process is told which one; the port differs from the configured one
    expect(body.stdio.args).toEqual(expect.arrayContaining(['--root', '--content-dir', 'content', '--port', String(s.port)]));
    expect(fs.existsSync(body.stdio.args[0])).toBe(true);
    expect((await request(s.port, '/api/mcp/config', { headers: { Origin: 'http://evil.example' } })).status).toBe(403);
    expect((await request(s.port, '/api/mcp/config', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
    expect((await request(s.port, '/api/mcp/config', { headers: { Host: 'evil.example' } })).status).toBe(403);
    expect((await request(s.port, '/api/mcp/config', { method: 'POST', headers: { 'X-HQ': '1' } })).status).toBe(405);
  });

  it('POST /api/mcp/token regenerates the token (X-HQ required); the old one stops working', async () => {
    const { s, config, projectDir, mcp } = await start();
    fs.appendFileSync(path.join(projectDir, '.env.local'), '# keep me\nOTHER=1\n');
    const old = config.mcpToken();
    expect((await request(s.port, '/api/mcp/token', { method: 'POST' })).status).toBe(403);
    const r = await request(s.port, '/api/mcp/token', { method: 'POST', headers: { 'X-HQ': '1' } });
    expect(r.status).toBe(200);
    const fresh = r.json().token;
    expect(fresh).not.toBe(old);
    expect(config.mcpToken()).toBe(fresh);
    expect((await mcp(init, { Authorization: `Bearer ${old}` })).status).toBe(401);
    expect((await mcp(init, { Authorization: `Bearer ${fresh}` })).status).toBe(200);
    const env = fs.readFileSync(path.join(projectDir, '.env.local'), 'utf8');
    expect(env).toContain('# keep me\nOTHER=1\n');
    expect(env).toContain(`HQ_MCP_TOKEN=${fresh}`);
    expect(fs.statSync(path.join(projectDir, '.env.local')).mode & 0o777).toBe(0o600);
  });

  it('a token set in the environment cannot be regenerated', async () => {
    const { s, mcp } = await start({ env: { HQ_MCP_TOKEN: 'env-token-0123456789abcdef' } });
    expect((await mcp(init, { Authorization: 'Bearer env-token-0123456789abcdef' })).status).toBe(200);
    const r = await request(s.port, '/api/mcp/token', { method: 'POST', headers: { 'X-HQ': '1' } });
    expect(r.status).toBe(409);
    expect(r.json().code).toBe('env_override');
  });
});

describe('PUT /api/mcp/config (mode switch)', () => {
  const put = (port, body, headers = { 'X-HQ': '1', 'Content-Type': 'application/json' }) =>
    request(port, '/api/mcp/config', { method: 'PUT', headers, body });
  const listTools = async (mcp) => (await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).json().result.tools.map((t) => t.name);

  it('needs X-HQ and a same-origin request, and validates the mode', async () => {
    const { s } = await start();
    expect((await put(s.port, { mode: 'off' }, { 'Content-Type': 'application/json' })).status).toBe(403);
    expect((await put(s.port, { mode: 'off' }, { 'X-HQ': '1', Origin: 'http://evil.example' })).status).toBe(403);
    expect((await put(s.port, { mode: 'off' }, { 'X-HQ': '1', 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    for (const mode of ['maybe', 'OFF', '', 1, null]) {
      const r = await put(s.port, { mode });
      expect(r.status).toBe(400);
      expect(r.json().code).toBe('invalid_mcp_mode');
    }
    expect((await put(s.port, 'not json')).status).toBe(400);
  });

  it('web: saves HQ_MCP in .env.local (other lines kept) and takes effect at once', async () => {
    const { s, projectDir, mcp } = await start();
    const file = path.join(projectDir, '.env.local');
    fs.writeFileSync(file, '# mine\nPORT=5000\nHQ_MCP=on\n');
    expect(await listTools(mcp)).toContain('note_write');

    const ro = await put(s.port, { mode: 'read-only' });
    expect(ro.status).toBe(200);
    expect(ro.json()).toMatchObject({ mode: 'read-only', enabled: true, readOnly: true });
    expect(fs.readFileSync(file, 'utf8')).toMatch(/^# mine\nPORT=5000\nHQ_MCP=read-only\nHQ_MCP_TOKEN=\S+\n$/);
    const tools = await listTools(mcp);
    expect(tools).toContain('note_read');
    expect(tools).not.toContain('note_write');

    const off = await put(s.port, { mode: 'off' });
    expect(off.json()).toMatchObject({ mode: 'off', enabled: false });
    expect((await mcp(init)).status).toBe(404);

    expect((await put(s.port, { mode: 'on' })).json()).toMatchObject({ mode: 'on', enabled: true, readOnly: false });
    expect((await mcp(init)).status).toBe(200);
    expect((await request(s.port, '/api/mcp/config')).json().mode).toBe('on');
  });

  it('web: HQ_MCP in the environment wins, so the mode cannot be changed here', async () => {
    const { s, projectDir } = await start({ env: { HQ_MCP: 'read-only' } });
    expect((await request(s.port, '/api/mcp/config')).json()).toMatchObject({ mode: 'read-only', modeLocked: true });
    const r = await put(s.port, { mode: 'on' });
    expect(r.status).toBe(409);
    expect(r.json().code).toBe('env_override');
    expect(fs.readFileSync(path.join(projectDir, '.env.local'), 'utf8')).not.toContain('HQ_MCP=');
  });

  it('desktop: saves "mcp" in settings.json next to the other keys', async () => {
    const { s, config, mcp } = await start({ desktop: true });
    config.remember({ lastPort: 1234 });
    const token = config.mcpToken();
    const before = JSON.parse(fs.readFileSync(config.file, 'utf8'));
    expect(before).toEqual({ lastPort: 1234, mcpToken: token });
    const r = await put(s.port, { mode: 'off' });
    expect(r.status).toBe(200);
    expect(r.json()).toMatchObject({ mode: 'off', modeLocked: false, settingsMode: 'desktop', demo: true });
    expect(JSON.parse(fs.readFileSync(config.file, 'utf8'))).toEqual({ ...before, mcp: 'off' });
    expect(fs.statSync(config.file).mode & 0o777).toBe(0o600);
    expect((await mcp(init)).status).toBe(404);
    await put(s.port, { mode: 'on' });
    expect((await mcp(init)).status).toBe(200);
    const body = (await request(s.port, '/api/mcp/config')).json();
    expect(body.stdio.args).toEqual([expect.stringMatching(/stdio\.mjs$/), '--user-data-dir', path.dirname(config.file)]);
  });

  it('uses the stdio launch the desktop app passes in', async () => {
    const projectDir = appDir();
    const config = createConfigStore({ mode: 'desktop', projectDir, userDataDir: tempDir('hq-mcp-http-ud-') });
    const s = await startServer({ port: 0, projectDir, config, mcpStdio: { command: '/Apps/Project HQ.app/Contents/MacOS/Project HQ', entry: '/Apps/x/app.asar/server/mcp/stdio.mjs', env: { ELECTRON_RUN_AS_NODE: '1' } } });
    running.push(s);
    const body = (await request(s.port, '/api/mcp/config')).json();
    expect(body.stdio).toEqual({
      command: '/Apps/Project HQ.app/Contents/MacOS/Project HQ',
      args: ['/Apps/x/app.asar/server/mcp/stdio.mjs', '--user-data-dir', path.dirname(config.file)],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    });
  });
});

describe('a host that does not tell the app handler its port (Vite dev / preview)', () => {
  /** createAppHandler on a plain HTTP server, created before it listens: `port` is missing or not known yet. */
  async function bare(port) {
    const projectDir = appDir();
    const config = createConfigStore({ mode: 'web', projectDir, env: { PORT: '4173' } });
    const handler = createAppHandler({ config, projectDir, root: repo(), port });
    const server = http.createServer((req, res) => handler(req, res, () => ((res.statusCode = 404), res.end())));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
    running.push({ close: () => new Promise((resolve) => (server.closeAllConnections(), server.close(() => resolve(undefined)))) });
    return { port: /** @type {import('node:net').AddressInfo} */ (server.address()).port, config };
  }

  for (const [label, port] of [['no port', undefined], ['a port not known yet', () => undefined]]) {
    it(`${label}: the hello proof and the stdio --port use the port the client connected to`, async () => {
      const { port: actual, config } = await bare(port);
      const nonce = 'cd'.repeat(16);
      const hello = (await request(actual, `/api/mcp/hello?nonce=${nonce}`)).json();
      expect(hello.proof).toBe(helloProof(config.mcpToken(), actual, nonce));
      const body = (await request(actual, '/api/mcp/config')).json();
      expect(body.stdio.args).toEqual(expect.arrayContaining(['--port', String(actual)]));
      expect(body.http.url).toBe(`http://127.0.0.1:${actual}/api/mcp`);
    });
  }
});

describe('content folder switch', () => {
  it('MCP always works on the folder the app currently serves', async () => {
    const { s, config, mcp } = await start({ desktop: true });
    const read = async () => (await mcp({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'project_list', arguments: {} } })).json().result.structuredContent.projects.map((p) => p.slug);
    expect(await read()).toEqual([]); // demo copy of the (empty) app content
    const a = repo('alpha');
    const b = repo('beta');
    const put = (root) => request(s.port, '/api/settings', { method: 'PUT', headers: { 'X-HQ': '1', 'Content-Type': 'application/json' }, body: { root, contentDir: 'content' } });
    expect((await put(a)).status).toBe(200);
    expect(await read()).toEqual(['alpha']);
    await mcp({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'note_write', arguments: { project: 'alpha', name: 'x', text: '# X' } } });
    expect(fs.existsSync(path.join(a, 'content', 'projects', 'alpha', 'notes', 'x.md'))).toBe(true);
    expect((await put(b)).status).toBe(200);
    expect(await read()).toEqual(['beta']);
    const settings = JSON.parse(fs.readFileSync(config.file, 'utf8'));
    expect(settings.mcpToken).toBe(config.mcpToken());
    expect(fs.statSync(config.file).mode & 0o777).toBe(0o600);
  });
});
