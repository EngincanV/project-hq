// Studio production tools: create (scaffold from templates), list / get, field updates, the gate rule end to end
// (an agent can never approve or pass a gate; after a human approval it continues to the end), checklists,
// artefacts (limits, secrets, hashes, production.json refused), deliverables, asset links, the log, and unknown
// keys of production.json surviving every tool write.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hashText } from './context.mjs';
import { studioRepo } from './studio-testkit.mjs';

/** @type {ReturnType<typeof studioRepo>} */
let t;
beforeEach(async () => {
  t = studioRepo();
  await t.ok('studio_setup', { project: 'plantpal', kit: 'video' });
});
afterEach(() => t.cleanup());

const P = 'projects/plantpal/studio/productions';
const base = { project: 'plantpal', production: 'ep-1' };
const create = (args = {}) => t.ok('studio_production_create', { project: 'plantpal', format: 'long', title: 'Ep 1', id: 'ep-1', ...args });
const stage = (action, extra = {}) => t.call('studio_stage_update', { ...base, action, ...extra });

describe('create, list, get, update', () => {
  it('scaffolds a production from the format and its templates', async () => {
    const r = await t.ok('studio_production_create', { project: 'plantpal', format: 'long', title: 'Why leaves turn yellow', summary: 'Five causes.', due: '2026-12-10' });
    expect(r.data.id).toBe('why-leaves-turn-yellow');
    const prod = t.json(`${P}/why-leaves-turn-yellow/production.json`);
    expect(prod).toMatchObject({ schema: 1, title: 'Why leaves turn yellow', format: 'long', status: 'active', stage: 'brief', created: '2026-11-23', due: '2026-12-10', summary: 'Five causes.' });
    expect(Object.values(prod.stages).every((s) => s.state === 'todo')).toBe(true);
    expect(prod.log).toEqual([expect.objectContaining({ by: 'agent', text: 'Created by agent (format long).' })]);
    expect(t.read(`${P}/why-leaves-turn-yellow/script.md`)).toContain('Why leaves turn yellow');
    expect(t.read(`${P}/why-leaves-turn-yellow/script.md`)).not.toContain('{{title}}');
    expect(r.data.artifacts.map((a) => a.file).sort()).toEqual(['brief.md', 'metadata.md', 'research.md', 'script.md']);
    expect((await t.ok('studio_production_create', { project: 'plantpal', format: 'long', title: 'Why leaves turn yellow' })).data.id).toBe('why-leaves-turn-yellow-2');

    await t.fails('studio_production_create', { project: 'plantpal', format: 'podcast', title: 'x' }, /No format "podcast".*long, short/);
    await t.fails('studio_production_create', { project: 'plantpal', format: 'long', title: 'x', id: 'why-leaves-turn-yellow' }, /already exists/);
    await t.fails('studio_production_create', { project: 'plantpal', format: 'long', title: 'x', visual: 'none' }, /No visual set "none"/);
    await t.fails('studio_production_create', { project: 'plantpal', format: 'long', title: 'x', due: '2026-02-30' }, /not a valid date/);
  });

  it('lists and gets productions with stages, checklist, next action and files', async () => {
    await create();
    const list = await t.ok('studio_production_list', { project: 'plantpal' });
    expect(list.data.productions[0]).toMatchObject({ id: 'ep-1', stage: 'brief', state: 'todo', nextAction: 'start' });
    expect((await t.ok('studio_production_list', { project: 'plantpal', status: 'done' })).data.productions).toEqual([]);
    const g = await t.ok('studio_production_get', base);
    expect(g.data.hash).toBe(hashText(t.read(`${P}/ep-1/production.json`)));
    expect(g.data.stages[0]).toMatchObject({ id: 'brief', current: true, state: 'todo', checklist: expect.arrayContaining([{ index: 0, text: 'Topic and angle written down', done: false }]) });
    expect(g.data.stages.find((s) => s.id === 'script')).toMatchObject({ gate: true, playbook: 'script' });
    expect(g.data.artifacts.find((a) => a.file === 'script.md')).toMatchObject({ title: 'Script', stage: 'script', kind: 'text', hash: expect.any(String) });
    expect(g.data.deliverables.map((d) => d.id)).toEqual(['main', 'thumbnail', 'short']);
    expect(g.text).toMatch(/Next: Start "Brief"/);
    await t.fails('studio_production_get', { project: 'plantpal', production: 'nope' }, /No production "nope".*ep-1/);
  });

  it('updates fields, refuses done while a gate is open, keeps unknown keys', async () => {
    await create();
    const rel = `${P}/ep-1/production.json`;
    const raw = t.json(rel);
    raw.customTop = { keep: true };
    raw.stages.brief.customStage = 'x';
    t.write(rel, JSON.stringify(raw, null, 2));
    await t.ok('studio_visual_save', { project: 'plantpal', name: 'Calm' });
    const r = await t.ok('studio_production_update', { ...base, title: 'Episode one', summary: null, due: '2027-01-02', visual: 'calm', links: [{ label: 'Source', url: 'https://example.com' }] });
    const saved = t.json(rel);
    expect(saved).toMatchObject({ title: 'Episode one', due: '2027-01-02', visual: 'calm', customTop: { keep: true }, links: [{ label: 'Source', url: 'https://example.com' }] });
    expect(saved.stages.brief.customStage).toBe('x');
    expect(saved.log.at(-1)).toMatchObject({ by: 'agent', text: 'Updated title, summary, due, visual, links.' });
    expect(r.data.hash).toBe(hashText(t.read(rel)));
    await t.fails('studio_production_update', { ...base, status: 'done' }, /gated stage\(s\) "Script", "Review" are not approved/);
    await t.fails('studio_production_update', { ...base, title: 'x', expected_hash: hashText('old') }, /changed since/);
    await t.fails('studio_production_update', { ...base, characters: ['ghost'] }, /No character set "ghost"/);
    await t.fails('studio_production_update', base, /Nothing to change/);
  });
});

describe('the gate rule', () => {
  it('an agent can request approval but never approve; after a human approval it continues to the end', async () => {
    await create();
    expect((await stage('start')).text).toMatch(/"Brief" is now doing/);
    expect((await stage('finish')).data.production.stage).toBe('research');
    await stage('start');
    expect((await stage('finish', { note: 'Sources in research.md' })).data.production.stages.research.note).toBe('Sources in research.md');
    expect(t.json(`${P}/ep-1/production.json`).stage).toBe('script');

    // Script has a gate
    expect((await stage('start')).isError).toBe(false);
    let r = await stage('finish');
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/Only a person can approve the stage "Script".*request_approval.*Project HQ \(Studio > "Ep 1"\)/);
    expect((await stage('finish', { stage: 'script' })).isError).toBe(true);
    r = await stage('request_approval');
    expect(r.text).toMatch(/"Script" is now review.*ready for review in Project HQ/);
    expect(r.data.nextAction).toMatchObject({ kind: 'await_approval', waitingForHuman: true });
    r = await stage('finish');
    expect(r.text).toMatch(/Only a person can approve/);
    r = await stage('start', { stage: 'visual-plan' });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/The stage "Script" must be approved before "Visual plan" can start\. Ask the user to approve that stage in Project HQ \(Studio > "Ep 1"\)/);
    expect(r.data.code).toBe('gate_pending');
    await t.fails('studio_production_update', { ...base, status: 'done' }, /not approved/);
    expect(t.json(`${P}/ep-1/production.json`).stages.script.state).toBe('review');

    // the human approves in the app
    t.humanSets('plantpal', 'ep-1', 'script', 'approved');
    const g = await t.ok('studio_production_get', base);
    // the approval moves the stage pointer on to the next open stage (the stage pointer rule)
    expect(g.data.meta.stage).toBe('visual-plan');
    expect(g.data.nextAction).toMatchObject({ kind: 'start', stage: { id: 'visual-plan' } });
    for (const id of ['visual-plan', 'voice', 'edit']) {
      await t.ok('studio_stage_update', { ...base, action: 'start', stage: id });
      await t.ok('studio_stage_update', { ...base, action: 'finish' });
    }
    await t.ok('studio_stage_update', { ...base, action: 'start', stage: 'review' });
    await t.ok('studio_stage_update', { ...base, action: 'request_approval' });
    await t.fails('studio_stage_update', { ...base, action: 'start', stage: 'publish' }, /"Review" must be approved/);
    t.humanSets('plantpal', 'ep-1', 'review', 'approved');
    await t.ok('studio_stage_update', { ...base, action: 'start', stage: 'publish' });
    await t.ok('studio_stage_update', { ...base, action: 'finish' });
    await t.ok('studio_stage_update', { ...base, action: 'start', stage: 'after-publish' });
    const last = await t.ok('studio_stage_update', { ...base, action: 'finish' });
    expect(last.data.production.status).toBe('done');
    expect(last.data.nextAction.kind).toBe('done');
    const p = t.json(`${P}/ep-1/production.json`);
    expect(p.stages.script).toMatchObject({ state: 'approved', approvedAt: '2026-11-23T10:00:00.000Z' });
    expect(p.log.filter((l) => l.by === 'agent').length).toBeGreaterThan(10);
    expect(p.log.some((l) => /Finished "After publish"\. The production is done\./.test(l.text))).toBe(true);
  });

  it('refuses unknown stages, skipping and reaching past an unapproved gate with finish', async () => {
    await create();
    await t.fails('studio_stage_update', { ...base, action: 'start', stage: 'mixing' }, /no stage "mixing".*brief, research, script/);
    await t.fails('studio_stage_update', { ...base, action: 'skip' }, /must be one of/);
    await t.fails('studio_stage_update', { ...base, action: 'finish', stage: 'script' }, /has a gate: it ends with an approval/);
    await t.fails('studio_stage_update', { ...base, action: 'finish', stage: 'edit' }, /"Script" must be approved before "Edit"/);
    await t.fails('studio_stage_update', { ...base, action: 'note' }, /needs `note`/);
    const n = await t.ok('studio_stage_update', { ...base, action: 'note', note: 'Waiting for links' });
    expect(n.data.production.stages.brief).toEqual({ state: 'todo', note: 'Waiting for links' });
    // a note never changes the state, the approval time or the pointer
    t.humanSets('plantpal', 'ep-1', 'brief', 'done');
    const before = t.json(`${P}/ep-1/production.json`);
    const kept = await t.ok('studio_stage_update', { ...base, action: 'note', stage: 'brief', note: 'Brief signed off' });
    expect(kept.data.production.stages.brief).toEqual({ state: 'done', note: 'Brief signed off' });
    expect(kept.data.production.stage).toBe(before.stage);
    const gone = await t.ok('studio_stage_update', { ...base, action: 'note', stage: 'brief', note: '' });
    expect(gone.data.production.stages.brief).toEqual({ state: 'done' });
    await t.fails('studio_stage_update', { project: 'plantpal', production: 'nope', action: 'start' }, /No production "nope"/);
  });
});

describe('checklist, artefacts, deliverables, assets and log', () => {
  it('ticks checklist items by index, stored as their texts (D3)', async () => {
    await create();
    const items = (await t.ok('studio_production_get', base)).data.stages.find((s) => s.id === 'brief').checklist.map((c) => c.text);
    const r = await t.ok('studio_checklist_update', { ...base, items: [{ index: 0, done: true }, { index: 2, done: true }] });
    expect(r.data.production.stages.brief.checks).toEqual([items[0], items[2]]);
    expect(r.text).toMatch(/Still open: Target audience named; Links and source material collected/);
    await t.ok('studio_checklist_update', { ...base, items: [{ index: 2, done: false }] });
    expect(t.json(`${P}/ep-1/production.json`).stages.brief.checks).toEqual([items[0]]);
    const view = await t.ok('studio_production_get', base);
    expect(view.data.stages.find((s) => s.id === 'brief').checklist.map((c) => c.done)).toEqual([true, false, false, false]);
    await t.fails('studio_checklist_update', { ...base, items: [{ index: 9, done: true }] }, /no checklist item 9 \(it has 4\)/);
    await t.fails('studio_checklist_update', { ...base, stage: 'script', items: [{ index: 0, done: true }], expected_hash: hashText('x') }, /changed since/);
  });

  it('reads and writes artefacts with hashes, limits and secret scanning', async () => {
    await create();
    const read = await t.ok('studio_artifact_read', { ...base, file: 'script.md' });
    expect(read.data.text).toBe(t.read(`${P}/ep-1/script.md`));
    const w = await t.ok('studio_artifact_write', { ...base, file: 'script.md', text: '# Script\n\nHello.', expected_hash: read.data.hash });
    expect(t.read(`${P}/ep-1/script.md`)).toBe('# Script\n\nHello.\n');
    await t.fails('studio_artifact_write', { ...base, file: 'script.md', text: 'x', expected_hash: read.data.hash }, /changed since/);
    await t.ok('studio_artifact_write', { ...base, file: 'notes/lines.tsv', text: 'id\ttext\n1\tHi\n' });
    await t.ok('studio_artifact_write', { ...base, file: 'script.md', text: 'More.', mode: 'append', expected_hash: w.data.hash });
    expect(t.read(`${P}/ep-1/script.md`)).toBe('# Script\n\nHello.\n\nMore.\n');
    // D5: editing an artefact leaves production.json alone; only a new file adds one log line
    const log = t.json(`${P}/ep-1/production.json`).log.map((l) => l.text);
    expect(log).toContain('Added notes/lines.tsv.');
    expect(log.filter((l) => /script\.md/.test(l))).toEqual([]);
    const before = t.read(`${P}/ep-1/production.json`);
    await t.ok('studio_artifact_write', { ...base, file: 'script.md', text: 'Changed again.' });
    await t.ok('studio_artifact_write', { ...base, file: 'notes/lines.tsv', text: 'more\n', mode: 'append' });
    expect(t.read(`${P}/ep-1/production.json`)).toBe(before);
    await t.fails('studio_artifact_write', { ...base, file: 'production.json', text: '{}' }, /typed tools/);
    await t.fails('studio_artifact_write', { ...base, file: 'render.mp4', text: 'x' }, /only text files.*studio_asset_attach/);
    await t.fails('studio_artifact_write', { ...base, file: 'frame.png', text: 'x' }, /studio_image_add/);
    await t.fails('studio_artifact_write', { ...base, file: '../escape.md', text: 'x' }, /must match/);
    await t.fails('studio_artifact_write', { ...base, file: 'data.json', text: '{nope' }, /not valid JSON/);
    await t.fails('studio_artifact_write', { ...base, file: 'big.md', text: 'é'.repeat(600 * 1024) }, /1 MB/);
    await t.fails('studio_artifact_write', { ...base, file: 'keys.md', text: `key ${'AKIA' + 'Q7XZ'.repeat(4)}` }, /AWS access key id.*never store credentials/);
    expect(t.exists(`${P}/ep-1/keys.md`)).toBe(false);
    await t.fails('studio_artifact_write', { ...base, file: 'script.md', text: 'x', mode: 'create' }, /already exists/);
    await t.fails('studio_artifact_read', { ...base, file: 'nope.md' }, /No file "nope.md"/);
    await t.fails('studio_artifact_write', { project: 'plantpal', production: 'ghost', file: 'a.md', text: 'x' }, /No production "ghost"/);
  });

  it('records deliverables, asset links and log entries', async () => {
    await create();
    await t.ok('studio_deliverable_update', { ...base, deliverable: 'main', done: true, url: 'https://video.example.com/v/1' });
    await t.fails('studio_deliverable_update', { ...base, deliverable: 'poster', done: true }, /no deliverable "poster"/);
    await t.fails('studio_deliverable_update', { ...base, deliverable: 'main', url: 'data:video/mp4;base64,AAAA' }, /not stored inline|point at the file/);
    const a = await t.ok('studio_asset_attach', { ...base, kind: 'render', label: 'Final cut', uri: '/Users/me/renders/ep-1.mp4', size: '1.2 GB' });
    expect(a.data.asset).toMatchObject({ id: 'a-1', kind: 'render' });
    await t.fails('studio_asset_attach', { ...base, uri: 'data:video/mp4;base64,AAAA' }, /the file itself is not stored/);
    const v2 = await t.ok('studio_asset_attach', { ...base, id: 'a-1', kind: 'render', label: 'Final cut v2', uri: 'https://files.example.com/ep-1-v2.mp4' });
    expect(v2.data.asset.size).toBe('1.2 GB'); // left out = kept
    const cleared = await t.ok('studio_asset_attach', { ...base, id: 'a-1', uri: 'https://files.example.com/ep-1-v2.mp4', size: null, note: '' });
    expect(cleared.data.asset).toEqual({ id: 'a-1', kind: 'render', label: 'Final cut v2', uri: 'https://files.example.com/ep-1-v2.mp4' });
    await t.fails('studio_asset_remove', { ...base, id: 'a-9' }, /no asset link "a-9".*a-1/);
    await t.ok('studio_log_add', { ...base, text: 'User chose angle B.' });
    await t.ok('studio_asset_remove', { ...base, id: 'a-1' });
    const p = t.json(`${P}/ep-1/production.json`);
    expect(p.deliverables.main).toEqual({ done: true, url: 'https://video.example.com/v/1' });
    expect(p).not.toHaveProperty('assets'); // removing the last link removes the key
    expect(p.log.map((l) => l.text)).toEqual([
      'Created by agent (format long).',
      'Deliverable main: done, url https://video.example.com/v/1.',
      'Attached asset link a-1 (render): Final cut.',
      'Replaced asset link a-1 (render): Final cut v2.',
      'Replaced asset link a-1 (render): Final cut v2.',
      'User chose angle B.',
      'Removed asset link a-1 (Final cut v2).',
    ]);
    expect(p.log.every((l) => l.by === 'agent')).toBe(true);
  });
});
