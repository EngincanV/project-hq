// MCP settings in server/config.mjs: HQ_MCP / "mcp" mode and the bearer token (generated on first need, stored
// next to the other settings without touching other lines or keys, file mode 0600).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createConfigStore, mcpMode } from '../config.mjs';

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hq-mcp-config-'));

describe('mcpMode', () => {
  it.each([
    [undefined, 'on'], ['', 'on'], ['on', 'on'], [true, 'on'], ['yes', 'on'],
    ['off', 'off'], ['OFF', 'off'], [false, 'off'], ['0', 'off'], ['disabled', 'off'],
    ['read-only', 'read-only'], ['readonly', 'read-only'],
  ])('%j → %s', (raw, mode) => {
    expect(mcpMode(raw)).toBe(mode);
  });
});

describe('web mode', () => {
  it('reads HQ_MCP from the environment first, then .env.local', () => {
    const app = tempDir();
    fs.writeFileSync(path.join(app, '.env.local'), 'HQ_MCP=read-only\n');
    expect(createConfigStore({ mode: 'web', projectDir: app, env: {} }).load().mcp).toBe('read-only');
    expect(createConfigStore({ mode: 'web', projectDir: app, env: { HQ_MCP: 'off' } }).load().mcp).toBe('off');
  });

  it('generates the token once, keeps other lines, and does not touch HQ_ROOT', () => {
    const app = tempDir();
    const file = path.join(app, '.env.local');
    fs.writeFileSync(file, '# my settings\nHQ_ROOT=../notes\nPORT=5000\n');
    const store = createConfigStore({ mode: 'web', projectDir: app, env: {} });
    expect(store.mcpToken({ create: false })).toBeUndefined();
    const token = store.mcpToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(store.mcpToken()).toBe(token);
    expect(fs.readFileSync(file, 'utf8')).toBe(`# my settings\nHQ_ROOT=../notes\nPORT=5000\nHQ_MCP_TOKEN=${token}\n`);
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    const next = store.regenerateMcpToken();
    expect(next).not.toBe(token);
    expect(fs.readFileSync(file, 'utf8')).toBe(`# my settings\nHQ_ROOT=../notes\nPORT=5000\nHQ_MCP_TOKEN=${next}\n`);
    expect(store.load()).toMatchObject({ demo: false, port: 5000 });
  });

  it('a token in the environment wins and cannot be regenerated', () => {
    const app = tempDir();
    const store = createConfigStore({ mode: 'web', projectDir: app, env: { HQ_MCP_TOKEN: 'from-env-0123456789' } });
    expect(store.mcpToken()).toBe('from-env-0123456789');
    expect(() => store.regenerateMcpToken()).toThrow(expect.objectContaining({ code: 'env_override' }));
    expect(fs.existsSync(path.join(app, '.env.local'))).toBe(false);
  });

  it('a demo app (no .env.local) stays in demo mode after the token is created', () => {
    const app = tempDir();
    const store = createConfigStore({ mode: 'web', projectDir: app, env: {} });
    store.mcpToken();
    expect(store.load().demo).toBe(true);
  });
});

describe('setMcpMode', () => {
  it('web: merges HQ_MCP into .env.local without touching other lines', () => {
    const app = tempDir();
    const file = path.join(app, '.env.local');
    fs.writeFileSync(file, '# my settings\nHQ_ROOT=../notes\n');
    const store = createConfigStore({ mode: 'web', projectDir: app, env: {} });
    expect(store.load()).toMatchObject({ mcp: 'on', mcpEnvOverride: false });
    expect(store.setMcpMode('read-only')).toBe('read-only');
    expect(fs.readFileSync(file, 'utf8')).toBe('# my settings\nHQ_ROOT=../notes\nHQ_MCP=read-only\n');
    store.setMcpMode('off');
    expect(fs.readFileSync(file, 'utf8')).toBe('# my settings\nHQ_ROOT=../notes\nHQ_MCP=off\n');
    expect(store.load().mcp).toBe('off');
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  });

  it('web: refuses when HQ_MCP is set in the environment', () => {
    const app = tempDir();
    const store = createConfigStore({ mode: 'web', projectDir: app, env: { HQ_MCP: 'off' } });
    expect(store.load()).toMatchObject({ mcp: 'off', mcpEnvOverride: true });
    expect(() => store.setMcpMode('on')).toThrow(expect.objectContaining({ code: 'env_override' }));
    expect(fs.existsSync(path.join(app, '.env.local'))).toBe(false);
  });

  it('refuses unknown modes', () => {
    const store = createConfigStore({ mode: 'desktop', projectDir: tempDir(), userDataDir: tempDir() });
    for (const bad of ['maybe', 'readonly', '', undefined, 1]) {
      expect(() => store.setMcpMode(bad)).toThrow(expect.objectContaining({ code: 'invalid_mcp_mode' }));
    }
  });

  it('desktop: writes "mcp" into settings.json and keeps the other keys', () => {
    const userData = tempDir();
    const file = path.join(userData, 'settings.json');
    fs.writeFileSync(file, JSON.stringify({ root: '/x', lastPort: 5555 }));
    const store = createConfigStore({ mode: 'desktop', projectDir: tempDir(), userDataDir: userData });
    store.setMcpMode('read-only');
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ root: '/x', lastPort: 5555, mcp: 'read-only' });
    expect(store.load().mcp).toBe('read-only');
  });
});

describe('desktop mode', () => {
  it('stores the token and mode in settings.json next to the other keys', () => {
    const userData = tempDir();
    const file = path.join(userData, 'settings.json');
    fs.writeFileSync(file, JSON.stringify({ root: '/x', lastPort: 5555, other: { a: 1 } }));
    const store = createConfigStore({ mode: 'desktop', projectDir: tempDir(), userDataDir: userData });
    expect(store.load().mcp).toBe('on');
    const token = store.mcpToken();
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ root: '/x', lastPort: 5555, other: { a: 1 }, mcpToken: token });
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), mcp: 'off' }));
    expect(store.load().mcp).toBe('off');
    expect(store.mcpToken()).toBe(token);
  });

  it('ignores HQ_MCP / HQ_MCP_TOKEN in the environment', () => {
    const store = createConfigStore({ mode: 'desktop', projectDir: tempDir(), userDataDir: tempDir(), env: { HQ_MCP: 'off', HQ_MCP_TOKEN: 'from-env-0123456789' } });
    expect(store.load().mcp).toBe('on');
    expect(store.mcpToken()).not.toBe('from-env-0123456789');
  });
});
