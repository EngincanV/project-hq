// A full scripted Studio session as a model would run it, through the MCP server: set up the video kit, read the
// overview, create a production, write brief / research / script, request approval, (the user approves in the
// app), continue, attach a render link, record the published URL, propose a lesson; then check the final files.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PNG_1x1, studioRepo } from './studio-testkit.mjs';

/** @type {ReturnType<typeof studioRepo>} */
let t;
beforeEach(() => {
  t = studioRepo();
});
afterEach(() => t.cleanup());

const project = 'plantpal';
const S = 'projects/plantpal/studio';

describe('a full Studio session', () => {
  it('runs from setup to a finished production with a proposed lesson', async () => {
    // set up and orient
    await t.ok('studio_setup', { project, kit: 'video' });
    const overview = await t.ok('studio_overview', { project });
    expect(overview.data.productions).toEqual([]);
    expect(overview.data.formats.map((f) => f.id)).toEqual(['long', 'short']);

    // a visual set with a reference image; an unknown key in visual.json survives
    await t.ok('studio_visual_save', { project, name: 'Fresh green', palette: [{ name: 'leaf', value: '#2f7d32' }] });
    t.write(`${S}/visuals/fresh-green/visual.json`, JSON.stringify({ ...t.json(`${S}/visuals/fresh-green/visual.json`), mood: 'calm' }));
    await t.ok('studio_image_add', { project, target: 'visual', id: 'fresh-green', file_name: 'frame.png', data_base64: PNG_1x1.toString('base64'), label: 'Style frame' });
    expect(t.json(`${S}/visuals/fresh-green/visual.json`)).toMatchObject({ mood: 'calm', images: [{ file: 'frame.png', label: 'Style frame' }] });

    // create the production
    const created = await t.ok('studio_production_create', { project, format: 'long', title: 'Five watering myths', summary: 'Myths vs what plants need.', visual: 'fresh-green' });
    const production = created.data.id;
    expect(production).toBe('five-watering-myths');
    const base = { project, production };

    // brief
    await t.ok('studio_stage_update', { ...base, action: 'start' });
    await t.ok('studio_artifact_write', { ...base, file: 'brief.md', text: '# Brief\n\nTopic: five myths. Audience: new plant owners.' });
    await t.ok('studio_checklist_update', { ...base, items: [0, 1, 2, 3].map((index) => ({ index, done: true })) });
    await t.ok('studio_stage_update', { ...base, action: 'finish' });

    // research, following its playbook
    let got = await t.ok('studio_production_get', base);
    expect(got.data.playbook).toMatchObject({ name: 'research' });
    expect(got.data.nextAction).toMatchObject({ kind: 'start', stage: { id: 'research' }, playbook: 'research' });
    await t.ok('studio_doc_read', { project, kind: 'playbook', name: 'research' });
    await t.ok('studio_stage_update', { ...base, action: 'start' });
    await t.ok('studio_artifact_write', { ...base, file: 'research.md', text: '# Research\n\n- Myth 1 ... (source: a university extension page)' });
    await t.ok('studio_stage_update', { ...base, action: 'finish' });

    // script: gated
    await t.ok('studio_stage_update', { ...base, action: 'start' });
    const script = await t.ok('studio_artifact_read', { ...base, file: 'script.md' });
    await t.ok('studio_artifact_write', { ...base, file: 'script.md', text: '# Script\n\nYou have been watering wrong.', expected_hash: script.data.hash });
    const asked = await t.ok('studio_stage_update', { ...base, action: 'request_approval', note: 'Draft 1 ready.' });
    expect(asked.data.nextAction.waitingForHuman).toBe(true);
    await t.fails('studio_stage_update', { ...base, action: 'start', stage: 'visual-plan' }, /"Script" must be approved/);

    // the user approves in the app
    t.humanSets(project, production, 'script');
    got = await t.ok('studio_production_get', base);
    expect(got.data.next).toMatch(/Start "Visual plan"/);

    // continue through production
    for (const stage of ['visual-plan', 'voice', 'edit']) {
      await t.ok('studio_stage_update', { ...base, action: 'start', stage });
      await t.ok('studio_stage_update', { ...base, action: 'finish' });
    }
    await t.ok('studio_asset_attach', { ...base, kind: 'render', label: 'Final render', uri: 'https://drive.example.com/five-myths-final.mp4', size: '850 MB' });
    await t.ok('studio_stage_update', { ...base, action: 'start', stage: 'review' });
    await t.ok('studio_stage_update', { ...base, action: 'request_approval' });
    t.humanSets(project, production, 'review');
    await t.ok('studio_stage_update', { ...base, action: 'start', stage: 'publish' });
    await t.ok('studio_artifact_write', { ...base, file: 'metadata.md', text: '# Metadata\n\nTitle: Five watering myths' });
    await t.ok('studio_deliverable_update', { ...base, deliverable: 'main', done: true, url: 'https://video.example.com/watch/abc' });
    await t.ok('studio_production_update', { ...base, published: '2026-11-23' });
    await t.ok('studio_stage_update', { ...base, action: 'finish' });
    await t.ok('studio_stage_update', { ...base, action: 'start', stage: 'after-publish' });
    await t.ok('studio_lesson_propose', { project, text: 'Name the myth in the first sentence of each section.', area: 'script', source: production });
    await t.ok('studio_stage_update', { ...base, action: 'finish' });

    // final state
    const p = t.json(`${S}/productions/${production}/production.json`);
    expect(p).toMatchObject({ status: 'done', stage: 'after-publish', visual: 'fresh-green', published: '2026-11-23' });
    expect(Object.fromEntries(Object.entries(p.stages).map(([k, v]) => [k, v.state]))).toEqual({
      brief: 'done', research: 'done', script: 'approved', 'visual-plan': 'done', voice: 'done', edit: 'done', review: 'approved', publish: 'done', 'after-publish': 'done',
    });
    const cfg = t.json(`${S}/studio.json`);
    expect(p.stages.brief.checks).toEqual(cfg.formats.find((f) => f.id === p.format).stages.find((s) => s.id === 'brief').checklist);
    expect(p.stages.script.note).toBe('Draft 1 ready.');
    expect(p.assets).toEqual([{ id: 'a-1', kind: 'render', label: 'Final render', uri: 'https://drive.example.com/five-myths-final.mp4', size: '850 MB' }]);
    expect(p.deliverables.main).toEqual({ done: true, url: 'https://video.example.com/watch/abc' });
    expect(p.log.every((l) => l.by === 'agent')).toBe(true);
    expect(t.read(`${S}/productions/${production}/script.md`)).toBe('# Script\n\nYou have been watering wrong.\n');
    expect(t.json(`${S}/lessons.json`).lessons).toEqual([{ id: 'l-1', text: 'Name the myth in the first sentence of each section.', status: 'proposed', date: '2026-11-23', area: 'script', source: production }]);
    const end = await t.ok('studio_overview', { project });
    expect(end.data.counts).toMatchObject({ inProgress: 0, done: 1, proposedLessons: 1 });
    const changes = (await t.ok('changes_list')).data.changes.map((c) => c.path);
    expect(changes).toEqual(expect.arrayContaining([`${S}/productions/${production}/production.json`, `${S}/visuals/fresh-green/frame.png`, 'projects/plantpal/project.json']));
  });
});
