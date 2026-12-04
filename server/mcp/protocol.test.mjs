// MCP protocol core: lifecycle and version negotiation (legacy initialize + modern per-request _meta), JSON-RPC
// error handling, prompts, resources and read-only mode. Runs the core in-process against a temp content repo.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApiHandler } from '../api.mjs';
import { createToolContext, ToolError } from './context.mjs';
import { createProjectHqMcp } from './index.mjs';
import { createMcpServer, LEGACY_VERSIONS, SUPPORTED_VERSIONS } from './protocol.mjs';

let root;
let api;
const mcp = createProjectHqMcp();

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-mcp-proto-'));
  fs.cpSync(path.resolve(import.meta.dirname, '../../content'), path.join(root, 'content'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  api = createApiHandler({ root, contentDir: 'content' });
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

const now = () => new Date(2026, 10, 23, 12);
const opts = (readOnly = false) => ({ readOnly, getContext: () => createToolContext({ api, readOnly, now }) });
const meta = (version = '2026-07-28') => ({
  'io.modelcontextprotocol/protocolVersion': version,
  'io.modelcontextprotocol/clientCapabilities': {},
  'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' },
});
let nextId = 1;
const rpc = (method, params, o) => mcp.handle({ jsonrpc: '2.0', id: nextId++, method, ...(params ? { params } : {}) }, o ?? opts());
const modern = (method, params = {}, o) => rpc(method, { ...params, _meta: meta() }, o);

describe('lifecycle and version negotiation', () => {
  it('legacy initialize echoes a supported version and returns capabilities, serverInfo and instructions', async () => {
    for (const v of LEGACY_VERSIONS) {
      const { response } = await rpc('initialize', { protocolVersion: v, capabilities: {}, clientInfo: { name: 't', version: '1' } });
      expect(response.result).toMatchObject({ protocolVersion: v, serverInfo: { name: 'project-hq' }, capabilities: { tools: {}, prompts: {}, resources: {} } });
      expect(response.result.instructions.split('\n').length).toBeGreaterThanOrEqual(10);
      expect(response.result.instructions).toMatch(/hq_overview/);
      expect(response.result.resultType).toBeUndefined();
    }
  });

  it('legacy initialize with an unknown version answers with the latest legacy version', async () => {
    for (const v of ['2024-11-05', '2026-07-28', 'x', undefined]) {
      const { response } = await rpc('initialize', { protocolVersion: v, capabilities: {} });
      expect(response.result.protocolVersion).toBe(LEGACY_VERSIONS[0]);
    }
  });

  it('notifications get no answer', async () => {
    expect((await mcp.handle({ jsonrpc: '2.0', method: 'notifications/initialized' }, opts())).response).toBeNull();
    expect((await mcp.handle({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 1 } }, opts())).response).toBeNull();
    expect((await mcp.handle({ jsonrpc: '2.0', id: 5, result: {} }, opts())).response).toBeNull();
  });

  it('ping answers an empty result', async () => {
    expect((await rpc('ping')).response.result).toEqual({});
  });

  it('modern server/discover lists the supported versions with resultType, serverInfo and cache hints', async () => {
    const { response, httpStatus } = await modern('server/discover');
    expect(httpStatus).toBe(200);
    expect(response.result).toMatchObject({
      resultType: 'complete',
      supportedVersions: SUPPORTED_VERSIONS,
      capabilities: { tools: {} },
      ttlMs: expect.any(Number),
      cacheScope: 'private',
      _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'project-hq' } },
    });
    expect(response.result.instructions).toMatch(/expected_hash/);
  });

  it('modern requests are served statelessly, without initialize', async () => {
    const { response } = await modern('tools/list');
    expect(response.result.resultType).toBe('complete');
    expect(response.result.tools.map((t) => t.name)).toContain('hq_overview');
    const call = await modern('tools/call', { name: 'project_list', arguments: {} });
    expect(call.response.result).toMatchObject({ resultType: 'complete', isError: false });
  });

  it('refuses an unsupported protocol version with -32022 and the supported list', async () => {
    const { response, httpStatus } = await rpc('tools/list', { _meta: meta('1900-01-01') });
    expect(httpStatus).toBe(400);
    expect(response.error).toMatchObject({ code: -32022, data: { supported: SUPPORTED_VERSIONS, requested: '1900-01-01' } });
  });

  it('refuses a modern request without clientCapabilities (-32602, HTTP 400)', async () => {
    const { response, httpStatus } = await rpc('tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } });
    expect(httpStatus).toBe(400);
    expect(response.error.code).toBe(-32602);
  });
});

describe('JSON-RPC errors', () => {
  it('unknown method → -32601 (404 for modern requests)', async () => {
    expect((await rpc('nope/nothing')).response.error.code).toBe(-32601);
    const m = await modern('logging/setLevel', { level: 'info' });
    expect(m.response.error.code).toBe(-32601);
    expect(m.httpStatus).toBe(404);
  });

  it.each([
    ['not an object', 'hello'],
    ['an array item that is not an object', 42],
    ['no jsonrpc', { id: 1, method: 'ping' }],
    ['wrong jsonrpc', { jsonrpc: '1.0', id: 1, method: 'ping' }],
    ['method not a string', { jsonrpc: '2.0', id: 1, method: 7 }],
    ['null id', { jsonrpc: '2.0', id: null, method: 'ping' }],
    ['params not an object', { jsonrpc: '2.0', id: 1, method: 'ping', params: [1] }],
  ])('invalid request: %s → -32600', async (_name, message) => {
    const { response } = await mcp.handle(message, opts());
    expect(response.error.code).toBe(-32600);
  });

  it('unknown tool → -32602 protocol error', async () => {
    const { response } = await rpc('tools/call', { name: 'does_not_exist', arguments: {} });
    expect(response.error).toMatchObject({ code: -32602, message: expect.stringMatching(/Unknown tool/) });
  });

  it('schema violations are tool errors the model can fix', async () => {
    const cases = [
      [{ name: 'project_get', arguments: {} }, /project is required/],
      [{ name: 'project_get', arguments: { project: 'a', extra: 1 } }, /extra is not a known argument/],
      [{ name: 'project_get', arguments: { project: '../etc' } }, /must match/],
      [{ name: 'plan_get', arguments: { from: 20261101 } }, /must be string/],
      [{ name: 'search', arguments: { query: 'x', limit: 999 } }, /<= 200/],
      [{ name: 'project_create', arguments: { name: 'X', type: 'rocket' } }, /must be one of/],
      [{ name: 'project_list', arguments: 'nope' }, /must be an object/],
    ];
    for (const [params, message] of cases) {
      const { response } = await rpc('tools/call', params);
      expect(response.result.isError).toBe(true);
      expect(response.result.content[0].text).toMatch(message);
    }
  });

  it('refuses a cursor it never issued', async () => {
    expect((await rpc('tools/list', { cursor: 'abc' })).response.error.code).toBe(-32602);
  });
});

describe('tools/list', () => {
  it('every tool has a title, a description, a strict object schema and annotations', async () => {
    const { tools } = (await rpc('tools/list')).response.result;
    expect(tools.length).toBe(48); // 20 core + 28 Studio
    for (const t of tools) {
      expect(t.name).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(t.title).toBeTruthy();
      expect(t.description.length).toBeGreaterThan(40);
      expect(t.inputSchema).toMatchObject({ type: 'object', additionalProperties: false });
      expect(typeof t.annotations.readOnlyHint).toBe('boolean');
      expect(typeof t.annotations.destructiveHint).toBe('boolean');
      expect(typeof t.annotations.idempotentHint).toBe('boolean');
    }
  });

  it('read-only mode hides and refuses write tools', async () => {
    const { tools } = (await rpc('tools/list', undefined, opts(true))).response.result;
    const names = tools.map((t) => t.name);
    expect(names).toContain('note_read');
    expect(names).not.toContain('note_write');
    expect(tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
    const { response } = await rpc('tools/call', { name: 'note_write', arguments: { project: 'plantpal', text: '# x' } }, opts(true));
    expect(response.result.isError).toBe(true);
    expect(response.result.content[0].text).toMatch(/read-only/);
  });

  it('read-only mode refuses every write path of the tool context, binary writes included', async () => {
    const ctx = createToolContext({ api, readOnly: true, now });
    const refused = { code: 'read_only', message: expect.stringMatching(/read-only/) };
    await expect(ctx.writeText('projects/plantpal/notes/x.md', '# x')).rejects.toMatchObject(refused);
    await expect(ctx.updateTexts(['projects/plantpal/notes/x.md'], () => ({}))).rejects.toMatchObject(refused);
    await expect(ctx.remove('projects/plantpal/notes/welcome.md')).rejects.toMatchObject(refused);
    await expect(ctx.fs.write('projects/plantpal/studio/assets/x.png', Buffer.from([1]))).rejects.toMatchObject(refused);
    await expect(ctx.fs.remove('projects/plantpal/notes/welcome.md')).rejects.toMatchObject(refused);
    expect(fs.existsSync(path.join(root, 'content/projects/plantpal/studio/assets/x.png'))).toBe(false);
    expect((await ctx.readText('projects/plantpal/project.json'))?.text).toMatch(/"name"/);
  });

  it('gives tools the time from the same clock as the date', () => {
    const ctx = createToolContext({ api, now });
    expect(ctx.now()).toBe(now().toISOString());
    expect(ctx.today()).toBe('2026-11-23');
  });
});

describe('tool errors outside tools/call', () => {
  const failing = createMcpServer({
    tools: [],
    prompts: [{ name: 'p', title: 'P', description: 'd', async get() { throw new ToolError('Unknown project "nope". Known projects: a.', 'unknown_project'); } }],
    resources: [{ uri: 'hq://x', name: 'x', title: 'X', description: 'd', mimeType: 'text/plain', async read() { throw new ToolError('Studio is not set up in "a".', 'not_set_up'); } }],
  });
  const call = (method, params) => failing.handle({ jsonrpc: '2.0', id: 1, method, params }, opts());

  it('prompts/get and resources/read answer -32602 with the message, not an internal error', async () => {
    const p = (await call('prompts/get', { name: 'p' })).response.error;
    expect(p).toEqual({ code: -32602, message: 'Unknown project "nope". Known projects: a.', data: { code: 'unknown_project' } });
    const r = (await call('resources/read', { uri: 'hq://x' })).response.error;
    expect(r).toMatchObject({ code: -32602, message: 'Studio is not set up in "a".', data: { code: 'not_set_up' } });
  });
});

describe('prompts and resources', () => {
  it('lists and renders plan-my-week', async () => {
    const { prompts } = (await rpc('prompts/list')).response.result;
    expect(prompts.map((p) => p.name)).toContain('plan-my-week');
    const got = (await rpc('prompts/get', { name: 'plan-my-week', arguments: { focus: 'plantpal' } })).response.result;
    expect(got.messages[0]).toMatchObject({ role: 'user', content: { type: 'text' } });
    expect(got.messages[0].content.text).toMatch(/2026-11-23/);
    expect(got.messages[0].content.text).toMatch(/Focus on: plantpal/);
    expect((await rpc('prompts/get', { name: 'nope' })).response.error.code).toBe(-32602);
    expect((await rpc('prompts/get', { name: 'plan-my-week', arguments: { focus: 3 } })).response.error.code).toBe(-32602);
  });

  it('lists and reads hq://projects and the project template', async () => {
    const { resources } = (await rpc('resources/list')).response.result;
    expect(resources).toEqual([expect.objectContaining({ uri: 'hq://projects', mimeType: 'application/json' })]);
    const { resourceTemplates } = (await rpc('resources/templates/list')).response.result;
    expect(resourceTemplates[0]).toMatchObject({ uriTemplate: 'hq://projects/{slug}', mimeType: 'text/markdown' });
    const list = (await rpc('resources/read', { uri: 'hq://projects' })).response.result.contents[0];
    expect(JSON.parse(list.text).projects.map((p) => p.slug)).toEqual(expect.arrayContaining(['plantpal', 'ledgerbird', 'pebble-quest']));
    const one = (await rpc('resources/read', { uri: 'hq://projects/pebble-quest' })).response.result.contents[0];
    expect(one).toMatchObject({ uri: 'hq://projects/pebble-quest', mimeType: 'text/markdown' });
    expect(one.text).toMatch(/Pebble Quest/);
  });

  it('unknown resources: -32002 for legacy clients, -32602 for modern ones', async () => {
    expect((await rpc('resources/read', { uri: 'hq://projects/nope' })).response.error.code).toBe(-32002);
    expect((await rpc('resources/read', { uri: 'hq://projects/..%2F..' })).response.error.code).toBe(-32002);
    expect((await modern('resources/read', { uri: 'file:///etc/passwd' })).response.error.code).toBe(-32602);
  });
});
