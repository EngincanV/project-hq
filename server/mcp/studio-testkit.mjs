// Test helpers for the Studio MCP tests: a temp git repo with a copy of the demo content, calls through the real MCP
// server (tools, prompts, resources) and a "human" approval written with the shared operation as `by: 'user'`.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from 'vitest';
import { findFormat, mergeProductionText, parseProduction, parseStudioConfig, setStageState } from '../../shared/studio/index.mjs';
import { createApiHandler } from '../api.mjs';
import { createToolContext } from './context.mjs';
import { createProjectHqMcp } from './index.mjs';

const mcp = createProjectHqMcp();
const now = () => new Date(2026, 10, 23, 9);

/** A fresh content repo; returns helpers bound to it. Call `cleanup()` after the test. */
export function studioRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-mcp-studio-'));
  fs.cpSync(path.resolve(import.meta.dirname, '../../content'), path.join(root, 'content'), { recursive: true });
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('-c', 'user.name=Test', '-c', 'user.email=test@localhost', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'init');
  const api = createApiHandler({ root, contentDir: 'content' });
  let id = 1;

  const file = (rel) => path.join(root, 'content', ...rel.split('/'));
  const read = (rel) => fs.readFileSync(file(rel), 'utf8');
  const json = (rel) => JSON.parse(read(rel));
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
    fs.writeFileSync(file(rel), text);
  };
  const exists = (rel) => fs.existsSync(file(rel));

  async function rpc(method, params = {}, readOnly = false) {
    const { response } = await mcp.handle({ jsonrpc: '2.0', id: id++, method, params }, { readOnly, getContext: () => createToolContext({ api, readOnly, now }) });
    return response;
  }
  async function call(name, args = {}, readOnly = false) {
    const response = await rpc('tools/call', { name, arguments: args }, readOnly);
    if (response.error) throw new Error(`protocol error: ${response.error.message}`);
    return { ...response.result, data: response.result.structuredContent, text: response.result.content[0].text };
  }
  async function ok(name, args) {
    const r = await call(name, args);
    if (r.isError) throw new Error(`${name} failed: ${r.text}`);
    return r;
  }
  async function fails(name, args, pattern) {
    const r = await call(name, args);
    expect(r.isError, `${name} should fail`).toBe(true);
    expect(r.text).toMatch(pattern);
    return r;
  }

  /** What the app does when the user approves (or otherwise sets) a stage: the shared op with `by: 'user'`. */
  function humanSets(slug, prodId, stageId, state = 'approved') {
    const rel = `projects/${slug}/studio/productions/${prodId}/production.json`;
    const text = read(rel);
    const p = /** @type {any} */ (parseProduction(text));
    const config = /** @type {any} */ (parseStudioConfig(read(`projects/${slug}/studio/studio.json`)));
    const r = setStageState(p, findFormat(config, p.format), stageId, state, { by: 'user', now: '2026-11-23T10:00:00.000Z', today: '2026-11-23' });
    if (!r.ok) throw new Error(r.message);
    write(rel, mergeProductionText(text, r.production));
  }

  return { root, api, file, read, json, write, exists, rpc, call, ok, fails, humanSets, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

/** The smallest valid PNG (1x1, transparent). */
export const PNG_1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
/** The first bytes of an MP4 file (an "ftyp" box with the isom brand). */
export const MP4_HEAD = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom', 'latin1'), Buffer.alloc(40)]);
