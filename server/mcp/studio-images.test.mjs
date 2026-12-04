// studio_image_add: a real PNG into a set and a production, base64 and source_path, and the refusals that keep
// heavy or unsafe files out of the repo (wrong extension, renamed video, oversize, budget, malicious SVG, bad paths).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MP4_HEAD, PNG_1x1, studioRepo } from './studio-testkit.mjs';
import { STUDIO_LIMITS } from './tools/studio-common.mjs';
import { STUDIO_BUDGET_BYTES } from '../../shared/studio/index.mjs';

/** @type {ReturnType<typeof studioRepo>} */
let t;
let outside;
beforeEach(async () => {
  t = studioRepo();
  outside = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-mcp-img-'));
  await t.ok('studio_setup', { project: 'plantpal', kit: 'video' });
  await t.ok('studio_character_save', { project: 'plantpal', name: 'Host' });
  await t.ok('studio_production_create', { project: 'plantpal', format: 'short', title: 'Clip', id: 'clip' });
});
afterEach(() => {
  STUDIO_LIMITS.budget = STUDIO_BUDGET_BYTES;
  t.cleanup();
  fs.rmSync(outside, { recursive: true, force: true });
});

const S = 'projects/plantpal/studio';
const png64 = PNG_1x1.toString('base64');
/** Calls studio_image_add; keys set to undefined are left out, as JSON would. */
const add = (args) => t.call('studio_image_add', JSON.parse(JSON.stringify({ project: 'plantpal', target: 'character', id: 'host', file_name: 'front.png', data_base64: png64, ...args })));

describe('studio_image_add', () => {
  it('stores a PNG in a set (registered) and in a production (logged), with unique names', async () => {
    const r = await add({ label: 'Front' });
    expect(r.isError).toBe(false);
    expect(r.data).toMatchObject({ path: `${S}/characters/host/front.png`, bytes: PNG_1x1.length, type: 'png', renamed: false });
    expect(fs.readFileSync(t.file(`${S}/characters/host/front.png`))).toEqual(PNG_1x1);
    expect(t.json(`${S}/characters/host/character.json`).images).toEqual([{ file: 'front.png', label: 'Front' }]);
    const again = await add({});
    expect(again.data).toMatchObject({ file: 'front-2.png', renamed: true });
    expect((await add({ replace: true })).data.file).toBe('front.png');

    const p = await t.call('studio_image_add', { project: 'plantpal', target: 'production', id: 'clip', file_name: 'cover.png', data_base64: `data:image/png;base64,${png64}` });
    expect(p.data.path).toBe(`${S}/productions/clip/assets/cover.png`);
    expect(p.text).toMatch(/!\[cover\.png\]\(assets\/cover\.png\)/);
    expect(t.json(`${S}/productions/clip/production.json`).log.at(-1).text).toMatch(/Added image assets\/cover\.png/);
    expect((await t.ok('studio_production_get', { project: 'plantpal', production: 'clip' })).data.artifacts.find((a) => a.file === 'assets/cover.png')).toMatchObject({ kind: 'image' });
  });

  it('stores a doc image in the studio assets folder (no id) and says how to link it', async () => {
    const r = await t.call('studio_image_add', { project: 'plantpal', target: 'doc', file_name: 'chart.png', data_base64: png64, label: 'Chart' });
    expect(r.isError).toBe(false);
    expect(r.data).toMatchObject({ path: `${S}/assets/chart.png`, file: 'chart.png' });
    expect(fs.readFileSync(t.file(`${S}/assets/chart.png`))).toEqual(PNG_1x1);
    expect(r.text).toMatch(/instructions\.md as !\[Chart\]\(assets\/chart\.png\).*!\[Chart\]\(\.\.\/assets\/chart\.png\)/);
    expect((await t.call('studio_image_add', { project: 'plantpal', target: 'doc', file_name: 'chart.png', data_base64: png64 })).data.file).toBe('chart-2.png');
    // the other targets still need their id
    const noId = await t.call('studio_image_add', { project: 'plantpal', target: 'production', file_name: 'x.png', data_base64: png64 });
    expect(noId.isError).toBe(true);
    expect(noId.text).toMatch(/needs the id of the production/);
  });

  it('reads source_path from the machine, and refuses missing, relative, folder and .git paths', async () => {
    const src = path.join(outside, 'photo.png');
    fs.writeFileSync(src, PNG_1x1);
    const r = await add({ data_base64: undefined, source_path: src, file_name: 'side.png' });
    expect(r.isError).toBe(false);
    expect(fs.readFileSync(t.file(`${S}/characters/host/side.png`))).toEqual(PNG_1x1);
    // D10: one answer for every unusable path (missing, relative, folder, .git, symlink), so nothing is revealed
    const refusals = [
      path.join(outside, 'missing.png'),
      'photo.png',
      outside,
      path.join(t.root, '.git', 'HEAD'),
    ];
    const link = path.join(outside, 'link.png');
    fs.symlinkSync(src, link);
    refusals.push(link);
    const texts = new Set();
    for (const source_path of refusals) {
      const res = await add({ data_base64: undefined, source_path });
      expect(res.isError, source_path).toBe(true);
      texts.add(res.text);
    }
    expect([...texts]).toHaveLength(1);
    expect([...texts][0]).toMatch(/source_path cannot be used/);
    expect((await add({ source_path: src })).text).toMatch(/exactly one of data_base64 or source_path/);
  });

  it('refuses wrong types, renamed videos, oversize files and unknown targets', async () => {
    expect((await add({ file_name: 'clip.mp4' })).text).toMatch(/not an image type.*studio_asset_attach/);
    expect((await add({ file_name: 'notes.md' })).text).toMatch(/not an image type.*studio_artifact_write/);
    expect((await add({ data_base64: MP4_HEAD.toString('base64') })).text).toMatch(/looks like video, audio or an archive.*studio_asset_attach/);
    expect((await add({ file_name: 'front.jpg' })).text).toMatch(/does not match its extension \(it looks like png\)/);
    expect((await add({ data_base64: Buffer.from('hello').toString('base64') })).text).toMatch(/unknown format/);
    expect((await add({ data_base64: '!!not base64!!' })).text).toMatch(/not valid base64/);
    const big = Buffer.concat([PNG_1x1, Buffer.alloc(5 * 1024 * 1024)]);
    const bigPath = path.join(outside, 'big.png');
    fs.writeFileSync(bigPath, big);
    expect((await add({ data_base64: undefined, source_path: bigPath })).text).toMatch(/source_path cannot be used/);
    expect((await add({ data_base64: big.toString('base64') })).text).toMatch(/limit for this type is 5\.0 MB/);
    expect((await add({ id: 'ghost' })).text).toMatch(/no character set "ghost".*studio_character_save/);
    expect((await add({ target: 'production', id: 'ghost' })).text).toMatch(/no production "ghost"/);
    expect(fs.existsSync(t.file(`${S}/characters/host/front.png`))).toBe(false);
  });

  it('refuses images above the studio budget', async () => {
    const used = (await t.ok('studio_overview', { project: 'plantpal' })).data.storage.bytes;
    STUDIO_LIMITS.budget = used + PNG_1x1.length + 10;
    expect((await add({})).isError).toBe(false);
    const r = await add({ file_name: 'more.png' });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/would exceed it.*studio_asset_attach/);
    expect(r.data.code).toBe('over_budget');
    STUDIO_LIMITS.budget = (await t.ok('studio_overview', { project: 'plantpal' })).data.storage.bytes;
    expect((await add({ replace: true })).isError).toBe(false); // replacing a file with as many bytes adds nothing
    expect((await t.ok('studio_overview', { project: 'plantpal' })).text).toMatch(/storage: .* \(100%/);
  });

  it('accepts a clean SVG and refuses scripts, handlers and external references', async () => {
    const svg = (body) => Buffer.from(`<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${body}</svg>`).toString('base64');
    const visual = { target: 'visual', id: 'calm', file_name: 'mark.svg' };
    await t.ok('studio_visual_save', { project: 'plantpal', name: 'Calm' });
    expect((await add({ ...visual, data_base64: svg('<defs><linearGradient id="g"/></defs><rect fill="url(#g)" width="10" height="10"/>') })).isError).toBe(false);
    expect((await add({ ...visual, data_base64: svg('<script>alert(1)</script>') })).text).toMatch(/<script> element/);
    expect((await add({ ...visual, data_base64: svg('<rect onload="x()"/>') })).text).toMatch(/event handler/);
    expect((await add({ ...visual, data_base64: svg('<image href="https://example.com/a.png"/>') })).text).toMatch(/external reference/);
    expect((await add({ ...visual, data_base64: svg('<a xlink:href="javascript:alert(1)"/>') })).text).toMatch(/javascript: URL/);
    expect((await add({ ...visual, data_base64: svg('<style>@import url(https://x.example/a.css);</style>') })).text).toMatch(/@import/);
    expect((await add({ ...visual, data_base64: svg(`<desc>${'x'.repeat(1024 * 1024)}</desc>`) })).text).toMatch(/limit for this type is 1\.0 MB/);
  });
});
