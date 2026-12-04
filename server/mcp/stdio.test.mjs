// The stdio entry point as a real child process: direct file mode, proxy mode against a running startServer,
// --read-only, the demo refusal and argument errors. Every test uses its own desktop settings folder
// (--user-data-dir), so nothing reads or writes the developer's own .env.local.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { createConfigStore } from '../config.mjs';
import { startServer } from '../server.mjs';

const ENTRY = path.resolve(import.meta.dirname, 'stdio.mjs');
const tempDir = (name) => fs.mkdtempSync(path.join(os.tmpdir(), name));

function repo() {
  const dir = tempDir('hq-mcp-stdio-repo-');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const p = path.join(dir, 'content', 'projects', 'alpha');
  fs.mkdirSync(path.join(p, 'notes'), { recursive: true });
  fs.writeFileSync(path.join(p, 'project.json'), JSON.stringify({ schema: 1, name: 'Alpha', type: 'other', status: 'idea' }));
  return dir;
}

/** settings.json for a fake desktop install. */
function userData(settings = {}) {
  const dir = tempDir('hq-mcp-stdio-ud-');
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(settings));
  return dir;
}

/**
 * Runs stdio.mjs with `messages` on stdin (stdin is then closed) and collects its output.
 * @returns {Promise<{ code: number | null, out: any[], raw: string, err: string }>}
 */
function run(args, messages = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [ENTRY, ...args], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, HQ_ROOT: '', HQ_MCP: '' } });
    let raw = '';
    let err = '';
    child.stdout.on('data', (c) => (raw += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, raw, err, out: raw.split('\n').filter(Boolean).map((l) => JSON.parse(l)) }));
    for (const m of messages) child.stdin.write((typeof m === 'string' ? m : JSON.stringify(m)) + '\n');
    child.stdin.end();
  });
}

/** An interactive stdio session: send() resolves with the next answer line. */
function session(args) {
  const child = spawn(process.execPath, [ENTRY, ...args], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, HQ_ROOT: '', HQ_MCP: '' } });
  let err = '';
  child.stderr.on('data', (c) => (err += c));
  const waiting = [];
  readline.createInterface({ input: child.stdout }).on('line', (line) => waiting.shift()?.(JSON.parse(line)));
  running.push({ close: () => new Promise((resolve) => (child.exitCode !== null ? resolve(undefined) : (child.once('close', resolve), child.stdin.end()))) });
  return {
    send: (message) =>
      new Promise((resolve) => {
        waiting.push(resolve);
        child.stdin.write(JSON.stringify(message) + '\n');
      }),
    stderr: () => err,
  };
}

const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } };
const initialized = { jsonrpc: '2.0', method: 'notifications/initialized' };
const list = { jsonrpc: '2.0', id: 2, method: 'tools/list' };
const write = (name, id = 3) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'note_write', arguments: { project: 'alpha', name, text: `# ${name}` } } });
const modernMeta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} };

const running = [];
afterEach(async () => {
  while (running.length) await running.pop().close();
});

describe('stdio, direct mode', () => {
  it('initialize → tools/list → a write, with only protocol messages on stdout', async () => {
    const root = repo();
    const r = await run(['--user-data-dir', userData({ root }), '--no-proxy'], [init, initialized, list, write('from-stdio'), 'not json', '']);
    expect(r.code).toBe(0);
    expect(r.err).toMatch(/working directly on/);
    expect(r.out.map((m) => m.id)).toEqual([1, 2, 3, null]);
    expect(r.out[0].result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'project-hq' } });
    expect(r.out[1].result.tools.map((t) => t.name)).toContain('note_write');
    expect(r.out[2].result).toMatchObject({ isError: false, structuredContent: { created: true } });
    expect(r.out[3].error.code).toBe(-32700);
    expect(fs.readFileSync(path.join(root, 'content', 'projects', 'alpha', 'notes', 'from-stdio.md'), 'utf8')).toBe('# from-stdio\n');
  });

  it('follows a mode change made in Settings while it runs (off, read-only, on again)', async () => {
    const root = repo();
    const ud = userData({ root });
    const settings = path.join(ud, 'settings.json');
    const setMode = (mcp) => fs.writeFileSync(settings, JSON.stringify({ root, mcp }));
    const names = async (s, id) => (await s.send({ ...list, id })).result.tools.map((t) => t.name);
    const s = session(['--user-data-dir', ud, '--no-proxy']);
    expect((await s.send(init)).result.protocolVersion).toBe('2025-06-18');
    expect(await names(s, 2)).toContain('note_write');

    setMode('read-only');
    const ro = await names(s, 3);
    expect(ro).toContain('note_read');
    expect(ro).not.toContain('note_write');
    const refused = await s.send(write('while-read-only', 4));
    expect(refused.result.isError).toBe(true);
    expect(refused.result.content[0].text).toMatch(/read-only mode/);
    expect(fs.existsSync(path.join(root, 'content', 'projects', 'alpha', 'notes', 'while-read-only.md'))).toBe(false);

    setMode('off');
    const off = await s.send({ ...list, id: 5 });
    expect(off.id).toBe(5);
    expect(off.error.message).toMatch(/turned off in Project HQ \(Settings/);
    expect(off.error.data).toEqual({ code: 'mcp_disabled' });

    setMode('on');
    expect(await names(s, 6)).toContain('note_write');
    expect((await s.send(write('back-on', 7))).result).toMatchObject({ isError: false });
    expect(s.stderr()).toMatch(/MCP mode is now "off"/);
  });

  it('--read-only on the command line wins over a mode switched back to on', async () => {
    const root = repo();
    const ud = userData({ root, mcp: 'read-only' });
    const s = session(['--user-data-dir', ud, '--no-proxy', '--read-only']);
    await s.send(init);
    fs.writeFileSync(path.join(ud, 'settings.json'), JSON.stringify({ root, mcp: 'on' }));
    const names = (await s.send(list)).result.tools.map((t) => t.name);
    expect(names).toContain('note_read');
    expect(names).not.toContain('note_write');
  });

  it('works with --root and modern requests', async () => {
    const root = repo();
    const r = await run(['--root', root, '--no-proxy'], [{ jsonrpc: '2.0', id: 'd', method: 'server/discover', params: { _meta: modernMeta } }, { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'project_list', arguments: {}, _meta: modernMeta } }]);
    expect(r.code).toBe(0);
    expect(r.out[0].result).toMatchObject({ resultType: 'complete', supportedVersions: expect.arrayContaining(['2026-07-28', '2025-11-25']) });
    expect(r.out[1].result.structuredContent.projects[0].slug).toBe('alpha');
  });

  it('--read-only hides and refuses write tools', async () => {
    const root = repo();
    const r = await run(['--root', root, '--no-proxy', '--read-only'], [list, write('nope')]);
    expect(r.out[0].result.tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
    expect(r.out[1].result.isError).toBe(true);
    expect(fs.existsSync(path.join(root, 'content', 'projects', 'alpha', 'notes', 'nope.md'))).toBe(false);
  });

  it('refuses demo mode with a helpful message when no app is running', async () => {
    const r = await run(['--user-data-dir', userData({}), '--no-proxy'], [init]);
    expect(r.code).toBe(1);
    expect(r.raw).toBe('');
    expect(r.err).toMatch(/demo content/);
    expect(r.err).toMatch(/--root/);
  });

  it('refuses when MCP is turned off, a missing folder and unknown flags', async () => {
    const off = await run(['--user-data-dir', userData({ root: repo(), mcp: 'off' })]);
    expect(off.code).toBe(1);
    expect(off.err).toMatch(/turned off/);
    const missing = await run(['--root', path.join(os.tmpdir(), 'hq-no-such-folder-x'), '--no-proxy']);
    expect(missing.code).toBe(1);
    expect(missing.err).toMatch(/not found/);
    const bad = await run(['--frobnicate']);
    expect(bad.code).toBe(2);
    expect(bad.err).toMatch(/Usage/);
  });
});

describe('stdio, proxy mode', () => {
  async function app(settings) {
    const ud = userData(settings);
    const config = createConfigStore({ mode: 'desktop', projectDir: appDir(), userDataDir: ud });
    const s = await startServer({ port: 0, projectDir: appDir(), config });
    running.push(s);
    config.remember({ lastPort: s.port });
    return { ud, s, config };
  }
  function appDir() {
    const dir = tempDir('hq-mcp-stdio-app-');
    fs.mkdirSync(path.join(dir, 'dist'));
    fs.writeFileSync(path.join(dir, 'dist', 'index.html'), 'app');
    fs.mkdirSync(path.join(dir, 'content', 'projects', 'demo-only'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'content', 'projects', 'demo-only', 'project.json'), JSON.stringify({ name: 'Demo only' }));
    return dir;
  }

  it('forwards every message to the running app when it serves the same folder', async () => {
    const root = repo();
    const { ud } = await app({ root });
    const modernList = { jsonrpc: '2.0', id: 4, method: 'tools/list', params: { _meta: modernMeta } };
    const modernCall = { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'note_read', arguments: { project: 'alpha', name: 'proxied' }, _meta: modernMeta } };
    const r = await run(['--user-data-dir', ud], [init, initialized, list, write('proxied'), modernList, modernCall]);
    expect(r.code).toBe(0);
    expect(r.err).toMatch(/forwarding to the running app/);
    expect(r.out.map((m) => m.id)).toEqual([1, 2, 3, 4, 5]);
    expect(r.out[2].result.isError).toBe(false);
    expect(r.out[3].result.resultType).toBe('complete');
    expect(r.out[4].result.structuredContent.text).toBe('# proxied\n');
    expect(fs.existsSync(path.join(root, 'content', 'projects', 'alpha', 'notes', 'proxied.md'))).toBe(true);
  });

  it('read-only is enforced through the proxy too', async () => {
    const { ud } = await app({ root: repo() });
    const r = await run(['--user-data-dir', ud, '--read-only'], [list, write('x')]);
    expect(r.err).toMatch(/forwarding/);
    expect(r.out[0].result.tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
    expect(r.out[1].result.isError).toBe(true);
  });

  it('works on the app\'s demo copy only by proxying', async () => {
    const { ud, s } = await app({});
    const r = await run(['--user-data-dir', ud], [{ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'project_list', arguments: {} } }, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'note_write', arguments: { project: 'demo-only', name: 'n', text: '# n' } } }]);
    expect(r.code).toBe(0);
    expect(r.out[0].result.structuredContent.projects.map((p) => p.slug)).toEqual(['demo-only']);
    expect(fs.existsSync(path.join(s.current().root, 'content', 'projects', 'demo-only', 'notes', 'n.md'))).toBe(true);
  });

  it('works directly when the app shows another folder', async () => {
    const { ud, config } = await app({ root: repo() });
    const other = repo();
    fs.writeFileSync(config.file, JSON.stringify({ ...JSON.parse(fs.readFileSync(config.file, 'utf8')), root: other }));
    const r = await run(['--user-data-dir', ud], [write('direct')]);
    expect(r.err).toMatch(/working directly/);
    expect(fs.existsSync(path.join(other, 'content', 'projects', 'alpha', 'notes', 'direct.md'))).toBe(true);
  });
});
