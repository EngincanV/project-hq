// Studio MCP tools outside productions: setup, overview (incl. truncation), config validation and in-use protection,
// docs, lessons (always proposed), sets, read-only mode, hq_overview counts, prompts and resources.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hashText } from './context.mjs';
import { serverInstructions } from './instructions.mjs';
import { studioRepo } from './studio-testkit.mjs';

/** @type {ReturnType<typeof studioRepo>} */
let t;
beforeEach(() => {
  t = studioRepo();
});
afterEach(() => t.cleanup());

const S = 'projects/plantpal/studio';
const setup = () => t.ok('studio_setup', { project: 'plantpal', kit: 'video' });

describe('setup and overview', () => {
  it('refuses Studio tools before setup and points to studio_setup', async () => {
    const o = await t.ok('studio_overview', { project: 'plantpal' });
    expect(o.data.setUp).toBe(false);
    expect(o.text).toMatch(/not set up.*studio_setup/);
    await t.fails('studio_doc_list', { project: 'plantpal' }, /Studio is not set up in project "plantpal".*studio_setup/);
    await t.fails('studio_production_create', { project: 'plantpal', format: 'long', title: 'x' }, /not set up/);
    await t.fails('studio_overview', { project: 'nope' }, /Unknown project "nope"/);
  });

  it('studio_setup writes the kit, turns on the module, keeps unknown keys and never overwrites', async () => {
    t.write(`${S}/context/profile.md`, '# My own profile\n');
    const before = t.json('projects/plantpal/project.json');
    const r = await setup();
    expect(r.data.created).toEqual(expect.arrayContaining([`${S}/studio.json`, `${S}/instructions.md`, `${S}/lessons.json`, `${S}/templates/script.md`]));
    expect(r.data.skipped).toEqual([`${S}/context/profile.md`]);
    expect(t.read(`${S}/context/profile.md`)).toBe('# My own profile\n');
    const after = t.json('projects/plantpal/project.json');
    expect(after.modules).toEqual({ ...before.modules, studio: true });
    expect({ ...after, modules: before.modules }).toEqual(before);
    const again = await setup();
    expect(again.data.alreadySetUp).toBe(true);
    const tr = await t.ok('studio_setup', { project: 'ledgerbird', kit: 'writing', lang: 'tr' });
    expect(tr.data.lang).toBe('tr');
  });

  it('studio_overview returns everything a session needs, in order', async () => {
    await setup();
    t.write(`${S}/lessons.json`, JSON.stringify({ schema: 1, lessons: [
      { id: 'l-1', text: 'Open with the result.', area: 'script', status: 'active', date: '2026-11-01' },
      { id: 'l-2', text: 'Old rule.', area: 'script', status: 'retired', date: '2026-10-01' },
      { id: 'l-3', text: 'Short titles.', status: 'proposed', date: '2026-11-02' },
    ] }));
    const o = await t.ok('studio_overview', { project: 'plantpal' });
    // D14: doc texts are in the text result once (inside <studio-file> blocks), not repeated in the data
    expect(o.data.instructions).not.toHaveProperty('text');
    expect(o.text).toMatch(/<studio-file path="projects\/plantpal\/studio\/instructions\.md" kind="instructions">\n# Instructions/);
    expect(o.data.pinned.map((d) => d.name)).toEqual(['profile', 'style-guide', 'process']);
    expect(o.data.lessons.active).toEqual({ script: [{ id: 'l-1', text: 'Open with the result.', date: '2026-11-01' }] });
    expect(o.data.lessons.proposed).toBe(1);
    expect(o.data.playbooks.map((p) => p.name)).toEqual(['publish', 'research', 'script']);
    expect(o.data.formats[0].stages.find((s) => s.id === 'script')).toMatchObject({ gate: true, playbook: 'script' });
    expect(o.data.storage).toMatchObject({ level: 'ok', budget: 100 * 1024 * 1024 });
    expect(o.data.missing).toEqual([]);
    expect(o.text).toMatch(/on conflict the LATER doc wins/);
    expect(o.text.indexOf('context/profile')).toBeLessThan(o.text.indexOf('context/process'));
    expect(o.text).toMatch(/l-1: Open with the result/);
    expect(o.text).not.toMatch(/Old rule/);
  });

  it('studio_overview truncates long docs with a marker that says how to read the rest', async () => {
    await setup();
    t.write(`${S}/context/profile.md`, `# Profile\n\n${'word '.repeat(5000)}`);
    const o = await t.ok('studio_overview', { project: 'plantpal', doc_char_limit: 1000 });
    const profile = o.data.pinned[0];
    expect(profile.truncated).toBe(true);
    const block = o.text.split('kind="context" pinned="1">')[1].split('</studio-file>')[0];
    expect(block.length).toBeLessThan(1200);
    expect(block).toMatch(/\[\.\.\. truncated: \d+ more characters\. Read the full doc with studio_doc_read \{kind: "context", name: "profile"\}\.\]/);
    const full = await t.ok('studio_overview', { project: 'plantpal' });
    expect(full.text.length).toBeLessThan(60000);
    t.write(`${S}/context/process.md`, '');
    t.write(`${S}/studio.json`, JSON.stringify({ ...t.json(`${S}/studio.json`), pinned: ['profile', 'ghost'] }));
    expect((await t.ok('studio_overview', { project: 'plantpal' })).data.missing[0]).toMatch(/pinned context doc "ghost" does not exist/);
  });

  it('hq_overview shows Studio counts and the server instructions mention Studio', async () => {
    await setup();
    await t.ok('studio_production_create', { project: 'plantpal', format: 'long', title: 'First' });
    await t.ok('studio_lesson_propose', { project: 'plantpal', text: 'Keep it short.' });
    const o = await t.ok('hq_overview');
    expect(o.data.projects.find((p) => p.slug === 'plantpal').studio).toEqual({ inProgress: 1, waitingForApproval: 0, proposedLessons: 1 });
    expect(o.text).toMatch(/studio: yes \(1 in progress, 0 waiting for approval, 1 proposed lessons/);
    expect(serverInstructions()).toMatch(/studio_overview/);
    expect(serverInstructions()).toMatch(/Never approve a gated stage/);
  });
});

describe('config', () => {
  it('validates, keeps unknown keys and refuses to remove what productions use', async () => {
    await setup();
    const cfgRel = `${S}/studio.json`;
    const raw = t.json(cfgRel);
    raw.futureKey = { x: 1 };
    raw.formats[0].customFormatKey = 'kept';
    raw.formats[0].stages[0].customStageKey = 7;
    t.write(cfgRel, JSON.stringify(raw, null, 2));
    const formats = raw.formats.map(({ customFormatKey, ...f }) => ({ ...f, stages: f.stages.map(({ customStageKey, ...s }) => s) }));

    await t.fails('studio_config_update', { project: 'plantpal', formats: [{ id: 'x', name: 'X', stages: [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }] }] }, /not changed.*used twice/);
    await t.fails('studio_config_update', { project: 'plantpal', formats: [{ id: 'Bad Id', name: 'X', stages: [{ id: 'a', name: 'A' }] }] }, /must match/);
    await t.fails('studio_config_update', { project: 'plantpal' }, /Give `formats` and\/or `pinned`/);
    await t.fails('studio_config_update', { project: 'plantpal', pinned: ['profile'], expected_hash: hashText('stale') }, /changed since you read it/);

    // D4: the pinned list is locked until the user opens the guidance (agentGuidance is kept as written)
    await t.fails('studio_config_update', { project: 'plantpal', pinned: ['style-guide', 'profile'] }, /pinned list was not changed.*locked/);
    t.write(cfgRel, JSON.stringify({ ...t.json(cfgRel), agentGuidance: 'open' }, null, 2));
    const r = await t.ok('studio_config_update', { project: 'plantpal', formats: [...formats, { id: 'clip', name: 'Clip', stages: [{ id: 'cut', name: 'Cut', checklist: ['Trim'] }] }], pinned: ['style-guide', 'profile', 'missing-doc'] });
    expect(t.json(cfgRel).agentGuidance).toBe('open');
    expect(r.data.missingPinned).toEqual(['context/missing-doc']);
    const saved = t.json(cfgRel);
    expect(saved.futureKey).toEqual({ x: 1 });
    expect(saved.formats[0].customFormatKey).toBe('kept');
    expect(saved.formats[0].stages[0].customStageKey).toBe(7);
    expect(saved.pinned).toEqual(['style-guide', 'profile', 'missing-doc']);
    expect(saved.formats.map((f) => f.id)).toEqual(['long', 'short', 'clip']);

    await t.ok('studio_production_create', { project: 'plantpal', format: 'clip', title: 'A clip' });
    await t.fails('studio_config_update', { project: 'plantpal', formats }, /productions still use.*"a-clip" uses format "clip"/);
    await t.ok('studio_stage_update', { project: 'plantpal', production: 'a-clip', action: 'start' });
    await t.fails('studio_config_update', { project: 'plantpal', formats: [...formats, { id: 'clip', name: 'Clip', stages: [{ id: 'other', name: 'Other' }] }] }, /uses stage "clip\/cut"/);
  });
});

describe('docs and lessons', () => {
  it('lists, reads, writes, appends and deletes docs; protects docs in use', async () => {
    await setup();
    const list = await t.ok('studio_doc_list', { project: 'plantpal' });
    expect(list.data.docs.find((d) => d.name === 'profile')).toMatchObject({ kind: 'context', pinned: 1 });
    const ins = await t.ok('studio_doc_read', { project: 'plantpal', kind: 'instructions' });
    expect(ins.data.text).toBe(t.read(`${S}/instructions.md`));

    const w = await t.ok('studio_doc_write', { project: 'plantpal', kind: 'context', title: 'Audience notes', text: 'Busy people.' });
    expect(w.data).toMatchObject({ name: 'audience-notes', created: true });
    expect(t.read(`${S}/context/audience-notes.md`)).toBe('# Audience notes\n\nBusy people.\n');
    await t.ok('studio_doc_write', { project: 'plantpal', kind: 'context', name: 'audience-notes', text: '- also students', mode: 'append' });
    expect(t.read(`${S}/context/audience-notes.md`)).toBe('# Audience notes\n\nBusy people.\n\n- also students\n');
    await t.fails('studio_doc_write', { project: 'plantpal', kind: 'context', name: 'audience-notes', text: 'x', mode: 'create' }, /already exists/);
    await t.fails('studio_doc_write', { project: 'plantpal', kind: 'context', name: 'audience-notes', text: 'x', expected_hash: hashText('old') }, /changed since/);
    await t.fails('studio_doc_write', { project: 'plantpal', kind: 'playbook', name: '../x', text: 'x' }, /must match/);
    const token = `ghp_${'a1B2'.repeat(9)}`;
    await t.fails('studio_doc_write', { project: 'plantpal', kind: 'playbook', name: 'upload', text: `use ${token}` }, /GitHub token.*never store credentials/);
    expect(t.exists(`${S}/playbooks/upload.md`)).toBe(false);

    await t.fails('studio_doc_delete', { project: 'plantpal', kind: 'playbook', name: 'script' }, /used by stage long\/script.*studio_config_update/);
    // D4: a pinned doc is locked while the guidance is locked; once the user opens it, the in-use rule still applies
    await t.fails('studio_doc_delete', { project: 'plantpal', kind: 'context', name: 'profile' }, /Instructions and pinned context are locked/);
    t.write(`${S}/studio.json`, JSON.stringify({ ...t.json(`${S}/studio.json`), agentGuidance: 'open' }, null, 2));
    await t.fails('studio_doc_delete', { project: 'plantpal', kind: 'context', name: 'profile' }, /used by the pinned list/);
    const del = await t.ok('studio_doc_delete', { project: 'plantpal', kind: 'context', name: 'audience-notes' });
    expect(del.data.deleted).toBe(true);
    await t.fails('studio_doc_delete', { project: 'plantpal', kind: 'context', name: 'audience-notes' }, /No context doc/);
    await t.fails('studio_doc_read', { project: 'plantpal', kind: 'template', name: 'nope' }, /No template doc "nope".*brief/);
  });

  it('lessons from agents are always proposed and keep unknown keys', async () => {
    await setup();
    const rel = `${S}/lessons.json`;
    t.write(rel, JSON.stringify({ schema: 1, owner: 'kept', lessons: [{ id: 'l-1', text: 'Old.', status: 'active', date: '2026-01-01', extra: true }] }));
    const r = await t.ok('studio_lesson_propose', { project: 'plantpal', text: 'Lead with the outcome.', area: 'script', supersedes: 'l-1', source: 'first' });
    expect(r.data.lesson).toMatchObject({ id: 'l-2', status: 'proposed', area: 'script', supersedes: 'l-1', date: '2026-11-23' });
    const saved = t.json(rel);
    expect(saved.owner).toBe('kept');
    expect(saved.lessons[0]).toMatchObject({ id: 'l-1', status: 'active', extra: true });
    await t.fails('studio_lesson_propose', { project: 'plantpal', text: 'x', supersedes: 'l-9' }, /does not exist/);
    await t.fails('studio_lesson_propose', { project: 'plantpal', text: 'x', status: 'active' }, /not a known argument/);
    const list = await t.ok('studio_lesson_list', { project: 'plantpal', status: 'proposed' });
    expect(list.data.lessons.map((l) => l.id)).toEqual(['l-2']);
  });
});

describe('sets', () => {
  it('creates and changes character and visual sets, keeping unknown keys', async () => {
    await setup();
    const c = await t.ok('studio_character_save', { project: 'plantpal', name: 'Host', description: 'The presenter.', guide: '# Host\n\nAlways smiling.', external: [{ uri: 'https://example.com/shoot', kind: 'source', label: 'Photo shoot' }] });
    expect(c.data).toMatchObject({ id: 'host', created: true });
    const rel = `${S}/characters/host/character.json`;
    t.write(rel, JSON.stringify({ ...t.json(rel), rig: { bones: 3 } }));
    const got = await t.ok('studio_character_get', { project: 'plantpal', id: 'host' });
    expect(got.data.guide.text).toBe('# Host\n\nAlways smiling.\n');
    expect(got.data.set.external[0]).toMatchObject({ id: 'a-1', uri: 'https://example.com/shoot' });
    await t.fails('studio_character_save', { project: 'plantpal', id: 'host', description: 'x', expected_hash: hashText('old') }, /changed since/);
    await t.ok('studio_character_save', { project: 'plantpal', id: 'host', description: null, remove_external: ['a-1'], expected_hash: got.data.hash });
    expect(t.json(rel)).toEqual({ schema: 1, name: 'Host', rig: { bones: 3 } });
    await t.fails('studio_character_save', { project: 'plantpal', id: 'host', images: [{ file: 'nope.png' }] }, /no file "nope.png".*studio_image_add/);
    await t.fails('studio_character_save', { project: 'plantpal', id: 'ghost', description: 'x' }, /no character set "ghost"/);

    await t.ok('studio_visual_save', { project: 'plantpal', name: 'Calm', palette: [{ name: 'ink', value: '#112233' }], fonts: [{ role: 'title', family: 'Serif' }] });
    await t.fails('studio_visual_save', { project: 'plantpal', id: 'calm', palette: [{ name: 'bad', value: 'url(x)' }] }, /not a CSS colour/);
    const list = await t.ok('studio_visual_list', { project: 'plantpal' });
    expect(list.data.sets).toEqual([{ id: 'calm', name: 'Calm', images: 0 }]);
    expect((await t.ok('studio_visual_get', { project: 'plantpal', id: 'calm' })).text).toMatch(/palette: ink #112233/);
    expect((await t.ok('studio_character_list', { project: 'plantpal' })).data.sets[0].id).toBe('host');
  });
});

describe('read-only mode', () => {
  it('hides and refuses every Studio write tool', async () => {
    await setup();
    const listed = (await t.rpc('tools/list', {}, true)).result.tools.map((x) => x.name).filter((n) => n.startsWith('studio_'));
    expect(listed.sort()).toEqual(['studio_artifact_read', 'studio_character_get', 'studio_character_list', 'studio_doc_list', 'studio_doc_read', 'studio_lesson_list', 'studio_overview', 'studio_production_get', 'studio_production_list', 'studio_visual_get', 'studio_visual_list']);
    for (const name of ['studio_setup', 'studio_doc_write', 'studio_image_add', 'studio_stage_update', 'studio_lesson_propose']) {
      const r = await t.call(name, { project: 'plantpal' }, true);
      expect(r.isError).toBe(true);
      expect(r.text).toMatch(/read-only mode/);
    }
    const all = (await t.rpc('tools/list')).result.tools.filter((x) => x.name.startsWith('studio_'));
    expect(all).toHaveLength(28);
    expect(all.filter((x) => x.annotations.destructiveHint).map((x) => x.name).sort()).toEqual(['studio_asset_remove', 'studio_doc_delete']);
  });
});

describe('prompts and resources', () => {
  it('lists and renders the Studio prompts', async () => {
    const prompts = (await t.rpc('prompts/list')).result.prompts;
    expect(prompts.map((p) => p.name)).toEqual(expect.arrayContaining(['studio-start-production', 'studio-continue-production', 'studio-capture-lessons', 'studio-import']));
    const start = await t.rpc('prompts/get', { name: 'studio-start-production', arguments: { project: 'plantpal', topic: 'Watering myths' } });
    expect(start.result.messages[0].content.text).toMatch(/Watering myths[\s\S]*studio_overview[\s\S]*studio_production_create[\s\S]*request_approval/);
    const cont = await t.rpc('prompts/get', { name: 'studio-continue-production', arguments: { project: 'plantpal', production: 'ep-1' } });
    expect(cont.result.messages[0].content.text).toMatch(/studio_production_get \{project: "plantpal", production: "ep-1"\}/);
    const lessons = await t.rpc('prompts/get', { name: 'studio-capture-lessons', arguments: { project: 'plantpal' } });
    expect(lessons.result.messages[0].content.text).toMatch(/studio_lesson_propose/);
    const imp = await t.rpc('prompts/get', { name: 'studio-import', arguments: { project: 'plantpal', source: '/tmp/export' } });
    expect(imp.result.messages[0].content.text).toMatch(/\/tmp\/export[\s\S]*Inventory[\s\S]*mapping table[\s\S]*secrets[\s\S]*Write nothing before I agree/);
    expect((await t.rpc('prompts/get', { name: 'studio-import', arguments: { project: 'plantpal' } })).error.message).toMatch(/"source" is required/);
    for (const p of prompts) expect(p.description).not.toMatch(/\u2014/);
  });

  it('reads the Studio resource templates', async () => {
    const templates = (await t.rpc('resources/templates/list')).result.resourceTemplates.map((r) => r.uriTemplate);
    expect(templates).toEqual(expect.arrayContaining(['hq://projects/{slug}/studio', 'hq://projects/{slug}/studio/instructions', 'hq://projects/{slug}/studio/docs/{kind}/{name}', 'hq://projects/{slug}/studio/productions/{id}']));
    expect((await t.rpc('resources/read', { uri: 'hq://projects/plantpal/studio' })).result.contents[0].text).toMatch(/not set up/);
    await setup();
    await t.ok('studio_production_create', { project: 'plantpal', format: 'long', title: 'First' });
    const read = async (uri) => (await t.rpc('resources/read', { uri })).result?.contents[0].text;
    expect(await read('hq://projects/plantpal/studio')).toMatch(/# Studio of plantpal/);
    // D4: user content comes inside a delimited block with its path
    expect(await read('hq://projects/plantpal/studio/instructions')).toBe(`<studio-file path="${S}/instructions.md" kind="instructions">\n${t.read(`${S}/instructions.md`).trim()}\n</studio-file>`);
    expect(await read('hq://projects/plantpal/studio/docs/playbook/script')).toBe(`<studio-file path="${S}/playbooks/script.md" kind="playbook">\n${t.read(`${S}/playbooks/script.md`).trim()}\n</studio-file>`);
    expect(await read('hq://projects/plantpal/studio/productions/first')).toMatch(/# First \(first\)/);
    for (const uri of ['hq://projects/plantpal/studio/productions/nope', 'hq://projects/plantpal/studio/docs/secret/x', 'hq://projects/nope/studio', 'hq://projects/plantpal/studio/docs/context/..%2Fx']) {
      expect((await t.rpc('resources/read', { uri })).error, uri).toBeTruthy();
    }
  });
});
