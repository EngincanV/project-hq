// Every core MCP tool: happy paths on a temp git repo holding a copy of the demo content, and the important
// refusals (path traversal, dot-folders, wrong types, oversize, secrets, hash mismatch, unknown project).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApiHandler } from '../api.mjs';
import { createToolContext, hashText } from './context.mjs';
import { createProjectHqMcp } from './index.mjs';

let root;
let api;
const mcp = createProjectHqMcp();
const now = () => new Date(2026, 10, 23, 9);

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-mcp-tools-'));
  fs.cpSync(path.resolve(import.meta.dirname, '../../content'), path.join(root, 'content'), { recursive: true });
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('-c', 'user.name=Test', '-c', 'user.email=test@localhost', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'init');
  api = createApiHandler({ root, contentDir: 'content' });
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const file = (rel) => path.join(root, 'content', ...rel.split('/'));
const readFile = (rel) => fs.readFileSync(file(rel), 'utf8');

let id = 1;
/** Calls a tool; returns the result (`structuredContent` as `data`, first text as `text`). */
async function call(name, args = {}, readOnly = false) {
  const { response } = await mcp.handle(
    { jsonrpc: '2.0', id: id++, method: 'tools/call', params: { name, arguments: args } },
    { readOnly, getContext: () => createToolContext({ api, readOnly, now }) },
  );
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

describe('overview and projects', () => {
  it('hq_overview maps the whole content folder', async () => {
    const r = await ok('hq_overview');
    expect(r.data.today).toBe('2026-11-23');
    expect(r.data.counts).toMatchObject({ projects: 4, notes: 9, unpublishedChanges: 0 });
    expect(r.data.projects.map((p) => p.slug)).toEqual(['pebble-quest', 'ledgerbird', 'plantpal', 'teacup-birding']);
    const pebble = r.data.projects[0];
    expect(pebble).toMatchObject({ status: 'live', modules: ['stores', 'ads'], hasStudio: false, activeMilestone: { id: 'v1.5' } });
    expect(pebble.roadmap.firstOpen[0]).toMatchObject({ milestone: 'v1.5' });
    expect(r.data.plan.items.some((i) => i.title === 'Stripe checkout for the Pro plan' && i.project === 'ledgerbird')).toBe(true);
    expect(r.text).toMatch(/Pebble Quest/);
  });

  it('project_list and project_get', async () => {
    const list = await ok('project_list');
    expect(list.data.projects).toHaveLength(4);
    const p = await ok('project_get', { project: 'plantpal' });
    expect(p.data.meta).toMatchObject({ name: 'Plantpal', stores: { android: { enabled: false } } });
    expect(p.data.hash).toBe(hashText(readFile('projects/plantpal/project.json')));
    expect(p.data.notes).toEqual(['idea']);
    expect(p.data.roadmap.columns[0]).toEqual({ column: 'Now', open: 2, done: 0 });
    await fails('project_get', { project: 'nope' }, /Unknown project "nope".*plantpal/);
  });

  it('project_create writes the same starter files as the app', async () => {
    const r = await ok('project_create', { name: 'Recipe Box', type: 'web-app', tagline: 'Cook more', emoji: '🍲' });
    expect(r.data.slug).toBe('recipe-box');
    expect(JSON.parse(readFile('projects/recipe-box/project.json'))).toEqual({
      schema: 1, name: 'Recipe Box', type: 'web-app', status: 'idea', modules: { stores: false, ads: false }, tagline: 'Cook more', emoji: '🍲',
    });
    expect(readFile('projects/recipe-box/roadmap.md')).toBe('# Roadmap\n\n## Now\n- [ ] Add your first roadmap item\n\n## Next\n\n## Later\n');
    expect(readFile('projects/recipe-box/notes/welcome.md')).toMatch(/^# Welcome\n/);
    expect((await ok('project_create', { name: 'Recipe Box' })).data.slug).toBe('recipe-box-2');
  });

  it('project_update merges fields, keeps unknown keys and upserts milestones', async () => {
    const before = JSON.parse(readFile('projects/pebble-quest/project.json'));
    const r = await ok('project_update', {
      project: 'pebble-quest',
      status: 'paused',
      tagline: null,
      modules: { studio: true },
      milestones: [{ id: 'v1.5', due: '2027-01-10' }, { id: 'v2', name: 'v2.0' }],
      remove_milestones: ['v1.4'],
    });
    const after = JSON.parse(readFile('projects/pebble-quest/project.json'));
    expect(after.status).toBe('paused');
    expect(after.tagline).toBeUndefined();
    expect(after.modules).toEqual({ ...before.modules, studio: true });
    expect(after.stores).toEqual(before.stores); // untouched key
    const ids = before.milestones.map((m) => m.id).filter((m) => m !== 'v1.4');
    expect(after.milestones.map((m) => m.id)).toEqual([...ids, 'v2']);
    expect(after.milestones.slice(1, -1)).toEqual(before.milestones.filter((m) => m.id !== 'v1.4' && m.id !== 'v1.5'));
    expect(after.milestones[0]).toMatchObject({ name: 'v1.5', due: '2027-01-10' });
    expect(r.data.hash).toBe(hashText(readFile('projects/pebble-quest/project.json')));
  });

  it('project_update keeps unknown keys of the file and refuses a stale hash', async () => {
    const rel = 'projects/plantpal/project.json';
    fs.writeFileSync(file(rel), JSON.stringify({ ...JSON.parse(readFile(rel)), futureKey: { a: [1, 2] } }, null, 2) + '\n');
    const stale = hashText('something else');
    await fails('project_update', { project: 'plantpal', status: 'building', expected_hash: stale }, /changed since you read it/);
    const fresh = (await ok('project_get', { project: 'plantpal' })).data.hash;
    await ok('project_update', { project: 'plantpal', status: 'building', expected_hash: fresh });
    expect(JSON.parse(readFile(rel))).toMatchObject({ status: 'building', futureKey: { a: [1, 2] } });
    await fails('project_update', { project: 'plantpal', milestones: [{ id: 'new' }] }, /needs a name/);
    await fails('project_update', { project: 'plantpal', milestones: [{ id: 'x', name: 'X', due: '2026-02-30' }] }, /not a valid date/);
  });
});

describe('notes', () => {
  it('lists, reads, writes, appends and deletes notes', async () => {
    const list = await ok('note_list', { project: 'pebble-quest' });
    expect(list.data.notes.map((n) => n.name)).toEqual(expect.arrayContaining(['game-design', 'launch-checklist']));
    const filtered = await ok('note_list', { project: 'pebble-quest', query: 'LAUNCH' });
    expect(filtered.data.notes.some((n) => n.name === 'launch-checklist')).toBe(true);

    const read = await ok('note_read', { project: 'plantpal', name: 'idea' });
    expect(read.data.text).toBe(readFile('projects/plantpal/notes/idea.md'));

    const created = await ok('note_write', { project: 'plantpal', title: 'Watering schedule', text: 'Every **Sunday**.' });
    expect(created.data).toMatchObject({ name: 'watering-schedule', created: true });
    expect(readFile('projects/plantpal/notes/watering-schedule.md')).toBe('# Watering schedule\n\nEvery **Sunday**.\n');

    await ok('note_write', { project: 'plantpal', name: 'watering-schedule', text: '- also Wednesday', mode: 'append' });
    expect(readFile('projects/plantpal/notes/watering-schedule.md')).toBe('# Watering schedule\n\nEvery **Sunday**.\n\n- also Wednesday\n');
    await fails('note_write', { project: 'plantpal', name: 'watering-schedule', text: 'x', mode: 'create' }, /already exists/);

    const h = (await ok('note_read', { project: 'plantpal', name: 'watering-schedule' })).data.hash;
    await fails('note_write', { project: 'plantpal', name: 'watering-schedule', text: 'y', expected_hash: hashText('old') }, /changed since/);
    await ok('note_write', { project: 'plantpal', name: 'watering-schedule', text: '# New\n', expected_hash: h });

    await fails('note_delete', { project: 'plantpal', name: 'watering-schedule', expected_hash: h }, /changed since/);
    const del = await ok('note_delete', { project: 'plantpal', name: 'watering-schedule' });
    expect(del.data.deleted).toBe(true);
    expect(fs.existsSync(file('projects/plantpal/notes/watering-schedule.md'))).toBe(false);
    await fails('note_delete', { project: 'plantpal', name: 'watering-schedule' }, /No note/);
    await fails('note_read', { project: 'plantpal', name: 'missing' }, /No note "missing".*idea/);
  });

  it('refuses unsafe names, unknown projects and secrets', async () => {
    await fails('note_read', { project: 'plantpal', name: '../project' }, /must match/);
    await fails('note_read', { project: 'plantpal', name: '.hidden' }, /must match/);
    await fails('note_write', { project: 'nope', name: 'x', text: 'x' }, /Unknown project/);
    await fails('note_write', { project: 'plantpal', text: 'no title at all' }, /Give a `name` or a `title`/);
    const key = `AKIA${'Q7XZ'.repeat(4)}`;
    await fails('note_write', { project: 'plantpal', name: 'keys', text: `aws ${key}` }, /AWS access key id.*never store credentials/);
    expect(fs.existsSync(file('projects/plantpal/notes/keys.md'))).toBe(false);
  });
});

describe('roadmap', () => {
  it('roadmap_get returns columns, cards with milestones, and the hash', async () => {
    const r = await ok('roadmap_get', { project: 'pebble-quest' });
    expect(r.data.columns.map((c) => c.title)).toEqual(['Now', 'Next', 'Later']);
    const card = r.data.columns[0].cards[0];
    expect(card).toMatchObject({ title: 'Daily challenge mode', milestone: 'v1.5', done: false, id: 'Daily challenge mode @v1.5#0' });
    expect(r.data.hash).toBe(hashText(readFile('projects/pebble-quest/roadmap.md')));
  });

  it('adds cards (with details, milestone, position) and only touches their lines', async () => {
    const before = readFile('projects/plantpal/roadmap.md');
    const r = await ok('roadmap_add_card', { project: 'plantpal', column: 'next', title: 'Beta signup page', details: 'Collect emails.\n\n- simple form', position: 0 });
    expect(r.data.card).toMatchObject({ id: 'Beta signup page#0', column: 'Next', title: 'Beta signup page', details: 'Collect emails.\n\n- simple form' });
    const after = readFile('projects/plantpal/roadmap.md');
    expect(after).toBe(before.replace('## Next\n', '## Next\n- [ ] Beta signup page\n  Collect emails.\n\n  - simple form\n'));
    await fails('roadmap_add_card', { project: 'plantpal', column: 'Someday', title: 'x' }, /No column "Someday".*"Now"/);
    await fails('roadmap_add_card', { project: 'plantpal', column: 'Now', title: 'x', milestone: 'v9' }, /not a milestone of plantpal/);
    await fails('roadmap_add_card', { project: 'plantpal', column: 'Now', title: 'two\nlines' }, /must match/);
  });

  it('creates a starter roadmap when the project has none', async () => {
    fs.rmSync(file('projects/plantpal/roadmap.md'));
    await ok('roadmap_add_card', { project: 'plantpal', column: 'Later', title: 'Widget' });
    expect(readFile('projects/plantpal/roadmap.md')).toBe('# Roadmap\n\n## Now\n- [ ] Add your first roadmap item\n\n## Next\n\n## Later\n- [ ] Widget\n');
  });

  it('updates a card: done, title keeps its milestone, milestone change and move', async () => {
    const id = 'Daily challenge mode @v1.5#0';
    let r = await ok('roadmap_update_card', { project: 'pebble-quest', card: id, done: true, title: 'Daily challenge' });
    expect(r.data.card).toMatchObject({ id: 'Daily challenge @v1.5#0', title: 'Daily challenge', milestone: 'v1.5', done: true, column: 'Now' });
    expect(readFile('projects/pebble-quest/roadmap.md')).toContain('- [x] Daily challenge @v1.5\n');
    r = await ok('roadmap_update_card', { project: 'pebble-quest', card: r.data.card.id, milestone: null, column: 'Later', position: 0 });
    expect(r.data.card).toMatchObject({ id: 'Daily challenge#0', column: 'Later', milestone: null });
    const later = (await ok('roadmap_get', { project: 'pebble-quest' })).data.columns[2].cards[0];
    expect(later.title).toBe('Daily challenge');
    await fails('roadmap_update_card', { project: 'pebble-quest', card: id }, /No card .*roadmap_get/);
    const stale = await call('roadmap_update_card', { project: 'pebble-quest', card: 'Daily challenge#0', done: false, expected_hash: hashText('x') });
    expect(stale.isError).toBe(true);
  });
});

describe('plan', () => {
  it('plan_get returns days, items and month hashes', async () => {
    const r = await ok('plan_get', { from: '2026-11-23', to: '2026-11-23' });
    expect(r.data.days[0].items.map((i) => i.title)).toEqual(['Reply to store reviews', 'Stripe checkout for the Pro plan', '', 'Send November invoices']);
    expect(r.data.days[0].items[2]).toMatchObject({ project: 'plantpal' });
    expect(r.data.months['2026-11'].hash).toBe(hashText(readFile('plan/2026-11.md')));
    const only = await ok('plan_get', { from: '2026-11-01', to: '2026-12-31', project: 'ledgerbird' });
    expect(only.data.days.flatMap((d) => d.items).every((i) => i.project === 'ledgerbird')).toBe(true);
    await fails('plan_get', { from: '2026-02-30' }, /not a valid date/);
    await fails('plan_get', { from: '2026-01-01', to: '2026-12-31' }, /limited to 92 days/);
    await fails('plan_get', { from: '2026-12-02', to: '2026-12-01' }, /must not be before/);
  });

  it('adds items, creating month files and days in date order', async () => {
    const r = await ok('plan_add_item', { date: '2027-03-05', text: 'Water the ferns', project: 'plantpal' });
    expect(r.data.item).toMatchObject({ item: '2027-03/Water the ferns #plantpal#0', project: 'plantpal', title: 'Water the ferns' });
    expect(readFile('plan/2027-03.md')).toBe('# 2027-03\n\n## 2027-03-05\n- [ ] Water the ferns #plantpal\n');
    await ok('plan_add_item', { date: '2027-03-01', text: 'Earlier' });
    expect(readFile('plan/2027-03.md')).toBe('# 2027-03\n\n## 2027-03-01\n- [ ] Earlier\n\n## 2027-03-05\n- [ ] Water the ferns #plantpal\n');
    await fails('plan_add_item', { date: '2027-03-05', text: 'x', project: 'nope' }, /Unknown project/);
  });

  it('updates items: done, text, tag, move across months and delete', async () => {
    const key = '2026-11/Send November invoices#0';
    let r = await ok('plan_update_item', { item: key, done: true, project: 'ledgerbird' });
    expect(r.data.item).toMatchObject({ item: '2026-11/Send November invoices #ledgerbird#0', done: true, project: 'ledgerbird' });
    r = await ok('plan_update_item', { item: r.data.item.item, text: 'Send invoices', date: '2026-12-02' });
    expect(r.data.item).toMatchObject({ date: '2026-12-02', title: 'Send invoices', project: 'ledgerbird', done: true });
    expect(r.data.item.item.startsWith('2026-12/')).toBe(true);
    expect(readFile('plan/2026-11.md')).not.toContain('invoices');
    expect(readFile('plan/2026-12.md')).toContain('- [x] Send invoices #ledgerbird');
    const d = await ok('plan_update_item', { item: r.data.item.item, delete: true });
    expect(d.data.deleted).toBe(true);
    expect(readFile('plan/2026-12.md')).not.toContain('Send invoices');
    await fails('plan_update_item', { item: key, done: true }, /No item/);
    await fails('plan_update_item', { item: '2030-01/x#0', done: true }, /does not exist/);
  });
});

describe('search, changes and files', () => {
  it('search finds lines case- and accent-insensitively, scoped and capped', async () => {
    const r = await ok('search', { query: 'STRIPE checkout' });
    expect(r.data.matches.map((m) => m.path)).toEqual(expect.arrayContaining(['plan/2026-11.md']));
    expect(r.data.matches[0]).toMatchObject({ line: expect.any(Number), snippet: expect.stringMatching(/Stripe/) });
    const scoped = await ok('search', { query: 'the', project: 'plantpal' });
    expect(scoped.data.matches.every((m) => m.path.startsWith('projects/plantpal/'))).toBe(true);
    const capped = await ok('search', { query: 'e', limit: 3 });
    expect(capped.data.matches).toHaveLength(3);
    expect(capped.data.truncated).toBe(true);
    expect((await ok('search', { query: 'zzqqxx' })).data.matches).toEqual([]);
    await ok('note_write', { project: 'plantpal', name: 'turkce', text: '# Not\n\nGünlük sulama ışık\n' });
    expect((await ok('search', { query: 'gunluk ISIK' })).data.matches[0].path).toBe('projects/plantpal/notes/turkce.md');
    await fails('search', { query: 'x', project: 'nope' }, /Unknown project/);
  });

  it('changes_list shows uncommitted changes', async () => {
    expect((await ok('changes_list')).data.changes).toEqual([]);
    await ok('note_write', { project: 'plantpal', name: 'new', text: '# New' });
    fs.rmSync(file('projects/plantpal/notes/idea.md'));
    const changes = (await ok('changes_list')).data.changes;
    expect(changes).toEqual(expect.arrayContaining([
      { path: 'projects/plantpal/notes/new.md', kind: 'added' },
      { path: 'projects/plantpal/notes/idea.md', kind: 'deleted' },
    ]));
  });

  it('file_list, file_read and file_write work on text files', async () => {
    const list = await ok('file_list', { prefix: 'projects/pebble-quest' });
    expect(list.data.files).toContain('projects/pebble-quest/assets/world-1-map.svg');
    const read = await ok('file_read', { path: 'projects/pebble-quest/stores/android.md' });
    expect(read.data.text).toBe(readFile('projects/pebble-quest/stores/android.md'));
    const w = await ok('file_write', { path: 'projects/plantpal/research/sources.csv', text: 'a,b\n1,2\n' });
    expect(w.data.created).toBe(true);
    expect(readFile('projects/plantpal/research/sources.csv')).toBe('a,b\n1,2\n');
    await fails('file_write', { path: 'projects/plantpal/research/sources.csv', text: 'x', expected_hash: hashText('a') }, /changed since/);
    await ok('file_write', { path: 'projects/plantpal/research/sources.csv', text: 'c\n', expected_hash: w.data.hash });
    await ok('file_write', { path: 'data/extra.json', text: '{"a":1}' });
    await ok('file_write', { path: 'projects/plantpal/studio/assets/mark.svg', text: '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>' });
    await fails('file_write', { path: 'projects/plantpal/studio/assets/bad.svg', text: '<svg onload="alert(1)"></svg>' }, /Refused the SVG.*event handler/);
  });

  it.each([
    ['../outside.md', /Invalid path/],
    ['projects/../../x.md', /Invalid path/],
    ['/etc/passwd.md', /absolute/],
    ['C:/x.md', /absolute/],
    ['.git/config.md', /dot-files/],
    ['projects/.secret/x.md', /dot-files/],
    ['a\\b.md', /Invalid path/],
    ['projects/plantpal/app.exe', /only text files/],
    ['projects/plantpal/clip.mp4', /only text files/],
    ['projects/plantpal/noext', /only text files/],
    ['projects/plantpal/project.json', /typed tool/],
    ['projects/plantpal/studio/studio.json', /typed tool/],
    ['projects/plantpal/studio/productions/x/production.json', /typed tool/],
  ])('file_write refuses %s', async (p, pattern) => {
    await fails('file_write', { path: p, text: '{}' }, pattern);
  });

  it('file_write refuses invalid JSON, oversize text and secrets; file_read refuses binaries and missing files', async () => {
    await fails('file_write', { path: 'x.json', text: '{nope' }, /not valid JSON/);
    await fails('file_write', { path: 'big.md', text: 'x'.repeat(1024 * 1024 + 1) }, /at most 1048576 characters/);
    await fails('file_write', { path: 'big.md', text: 'é'.repeat(600 * 1024) }, /limited to 1048576 bytes/);
    await fails('file_write', { path: 'k.md', text: `-----BEGIN ${'RSA'} PRIVATE KEY-----` }, /private key block/);
    await fails('file_read', { path: 'projects/pebble-quest/assets/missing.png' }, /only text files/);
    await fails('file_read', { path: 'nothing.md' }, /does not exist/);
    fs.writeFileSync(file('huge.txt'), 'x'.repeat(1024 * 1024 + 10));
    await fails('file_read', { path: 'huge.txt' }, /larger than 1 MB/);
  });

  it('file tools do not follow symlinks out of the content folder', async () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-mcp-outside-'));
    fs.writeFileSync(path.join(outside, 'secret.md'), 'secret');
    fs.symlinkSync(outside, file('escape'));
    try {
      await fails('file_read', { path: 'escape/secret.md' }, /Invalid path/);
      await fails('file_write', { path: 'escape/new.md', text: 'x' }, /Invalid path/);
      expect(fs.existsSync(path.join(outside, 'new.md'))).toBe(false);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
});
