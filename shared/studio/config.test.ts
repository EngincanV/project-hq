import {
  addFormat,
  addStage,
  findFormat,
  isGuidanceLocked,
  mergeStudioConfigText,
  moveFormat,
  moveStage,
  parseStudioConfig,
  removeFormat,
  removeStage,
  serializeStudioConfig,
  setPinned,
  updateFormat,
  updateStage,
  validateStudioConfig,
  type StudioConfig,
} from './index.mjs';

const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

const valid: StudioConfig = {
  schema: 1,
  pinned: ['profile'],
  formats: [
    {
      id: 'long',
      name: 'Long',
      stages: [
        { id: 'draft', name: 'Draft', playbook: 'draft', checklist: ['One', 'Two'] },
        { id: 'review', name: 'Review', gate: true },
      ],
      artifacts: [{ file: 'script.md', title: 'Script', template: 'script', stage: 'draft' }],
      deliverables: [{ id: 'main', name: 'Main', spec: '16:9' }],
    },
  ],
};

describe('studio config parsing', () => {
  it('returns null for anything that is not a JSON object', () => {
    for (const text of ['', 'nope', '[]', '1', 'null', '"x"']) expect(parseStudioConfig(text)).toBeNull();
  });

  it('round-trips a valid config exactly', () => {
    const text = json(valid);
    expect(parseStudioConfig(text)).toEqual(valid);
    expect(serializeStudioConfig(parseStudioConfig(text)!)).toBe(text);
  });

  it('keeps unknown keys at every level', () => {
    const raw = {
      schema: 1,
      future: { a: 1 },
      formats: [
        {
          id: 'f',
          name: 'F',
          color: 'red',
          stages: [{ id: 's', name: 'S', owner: 'me' }],
          artifacts: [{ file: 'a.md', title: 'A', encoding: 'utf8' }],
          deliverables: [{ id: 'd', name: 'D', platform: 'x' }],
        },
      ],
    };
    const parsed = parseStudioConfig(json(raw))!;
    expect(parsed).toEqual(raw);
    expect(mergeStudioConfigText(json(raw), parsed)).toBe(json(raw));
  });

  it('drops invalid entries and coerces invalid fields', () => {
    const parsed = parseStudioConfig(
      json({
        schema: 7,
        kit: 3,
        pinned: ['a', 2, '', 'b'],
        formats: [
          'nope',
          { name: 'no id' },
          {
            id: 'f',
            name: '',
            description: 5,
            stages: [{ id: 's', gate: 'yes', checklist: ['ok', 3, ''], playbook: 1 }, { name: 'no id' }, null],
            artifacts: [{ title: 'no file' }, { file: 'a.md' }],
            deliverables: [{ name: 'x' }, { id: 'd' }],
          },
          { id: 'g', stages: 'nope' },
        ],
      }),
    );
    expect(parsed).toEqual({
      schema: 1,
      pinned: ['a', 'b'],
      formats: [
        {
          id: 'f',
          name: 'f',
          stages: [{ id: 's', name: 's', checklist: ['ok'] }],
          artifacts: [{ file: 'a.md', title: 'a.md' }],
          deliverables: [{ id: 'd', name: 'd' }],
        },
        { id: 'g', name: 'g', stages: [] },
      ],
    });
  });

  it('merges a save into the file on disk', () => {
    const disk = json({ ...valid, extra: true, formats: [...valid.formats, { name: 'hand-written, no id' }] });
    const parsed = parseStudioConfig(disk)!;
    // unrelated change: the hand-written (invalid) format survives
    const pinnedOnly = mergeStudioConfigText(disk, setPinned(parsed, ['profile', 'style']));
    expect(JSON.parse(pinnedOnly)).toMatchObject({ extra: true, pinned: ['profile', 'style'] });
    expect(JSON.parse(pinnedOnly).formats).toHaveLength(2);
    // a real change to formats writes the cleaned list
    const changed = mergeStudioConfigText(disk, updateFormat(parsed, 'long', { name: 'Longer' }));
    expect(JSON.parse(changed).formats).toHaveLength(1);
    // clearing an optional key removes it
    expect(JSON.parse(mergeStudioConfigText(disk, setPinned(parsed, [])))).not.toHaveProperty('pinned');
    // no file yet
    expect(mergeStudioConfigText(null, valid)).toBe(json(valid));
  });
});

describe('studio config operations', () => {
  it('adds, updates, moves and removes formats', () => {
    let c = addFormat(valid, { id: 'short', name: 'Short', stages: [{ id: 'a', name: 'A' }] });
    c = addFormat(c, { id: 'first', name: 'First', stages: [{ id: 'a', name: 'A' }] }, 0);
    expect(c.formats.map((f) => f.id)).toEqual(['first', 'long', 'short']);
    c = moveFormat(c, 'first', 10);
    expect(c.formats.map((f) => f.id)).toEqual(['long', 'short', 'first']);
    c = updateFormat(c, 'short', { name: 'Shorts', description: undefined });
    expect(findFormat(c, 'short')).toEqual({ id: 'short', name: 'Shorts', stages: [{ id: 'a', name: 'A' }] });
    c = removeFormat(c, 'first');
    expect(c.formats.map((f) => f.id)).toEqual(['long', 'short']);
    expect(valid.formats).toHaveLength(1); // inputs are not mutated
    expect(moveFormat(valid, 'missing', 0)).toEqual(valid);
  });

  it('adds, updates, moves and removes stages', () => {
    let c = addStage(valid, 'long', { id: 'idea', name: 'Idea' }, 0);
    c = addStage(c, 'long', { id: 'publish', name: 'Publish' });
    expect(findFormat(c, 'long')!.stages.map((s) => s.id)).toEqual(['idea', 'draft', 'review', 'publish']);
    c = moveStage(c, 'long', 'publish', 1);
    expect(findFormat(c, 'long')!.stages.map((s) => s.id)).toEqual(['idea', 'publish', 'draft', 'review']);
    c = updateStage(c, 'long', 'review', { gate: undefined, name: 'Check' });
    expect(findFormat(c, 'long')!.stages[3]).toEqual({ id: 'review', name: 'Check' });
    c = removeStage(c, 'long', 'idea');
    expect(findFormat(c, 'long')!.stages.map((s) => s.id)).toEqual(['publish', 'draft', 'review']);
    expect(addStage(valid, 'missing', { id: 'x', name: 'X' })).toEqual(valid);
  });

  it('clears artefact references to a removed stage and keeps everything else', () => {
    const withExtra = { ...valid, formats: [{ ...valid.formats[0], customKey: 'kept' } as never] };
    const c = removeStage(withExtra, 'long', 'draft');
    const f = findFormat(c, 'long')! as unknown as Record<string, unknown> & StudioConfig['formats'][number];
    expect(f.stages.map((s) => s.id)).toEqual(['review']);
    expect(f.artifacts).toEqual([{ file: 'script.md', title: 'Script', template: 'script' }]);
    expect(f.customKey).toBe('kept');
    expect(validateStudioConfig(c)).toEqual([]);
    // removing a stage nobody points at leaves the artefacts as they were
    expect(findFormat(removeStage(valid, 'long', 'review'), 'long')!.artifacts).toBe(valid.formats[0].artifacts);
  });

  it('sets the pinned list without duplicates or invalid names', () => {
    expect(setPinned(valid, ['b', 'a', 'b', 'Bad Name']).pinned).toEqual(['b', 'a']);
    expect(setPinned(valid, [])).not.toHaveProperty('pinned');
  });
});

describe('studio config validation', () => {
  it('accepts a valid config', () => {
    expect(validateStudioConfig(valid)).toEqual([]);
  });

  it('reports every kind of problem with a path', () => {
    const problems = validateStudioConfig({
      schema: 1,
      pinned: ['ok', 'Not OK'],
      formats: [
        {
          id: 'f',
          name: ' ',
          stages: [
            { id: 's', name: 'S', playbook: 'Bad Name' },
            { id: 's', name: 'Again' },
            { id: 'Upper', name: 'U' },
          ],
          artifacts: [
            { file: 'a.md', title: 'A', stage: 'nope', template: 'x y' },
            { file: 'a.md', title: 'A again' },
            { file: 'clip.mp4', title: 'Media' },
            { file: 'production.json', title: 'Reserved' },
            { file: 'sub/b.md', title: '' },
          ],
          deliverables: [
            { id: 'd', name: 'D' },
            { id: 'd', name: 'D2' },
          ],
        },
        { id: 'f', name: 'Dup', stages: [] },
      ],
    });
    const summary = problems.map((p) => `${p.code} ${p.path}`);
    expect(summary).toEqual([
      'empty_name formats[0].name',
      'duplicate_id formats[1].id',
      'duplicate_id formats[0].stages[1].id',
      'invalid_id formats[0].stages[2].id',
      'invalid_doc_name formats[0].stages[0].playbook',
      'duplicate_id formats[0].deliverables[1].id',
      'invalid_doc_name formats[0].artifacts[0].template',
      'unknown_artifact_stage formats[0].artifacts[0].stage',
      'duplicate_id formats[0].artifacts[1].file',
      'invalid_artifact_file formats[0].artifacts[2].file',
      'invalid_artifact_file formats[0].artifacts[3].file',
      'invalid_artifact_file formats[0].artifacts[4].file',
      'empty_name formats[0].artifacts[4].title',
      'no_stages formats[1].stages',
      'invalid_doc_name pinned[1]',
    ]);
    expect(problems.every((p) => p.message.length > 0)).toBe(true);
  });

  it('needs at least one format', () => {
    expect(validateStudioConfig({ schema: 1, formats: [] }).map((p) => p.code)).toEqual(['no_formats']);
  });
});

describe('agentGuidance (D4)', () => {
  const base = { schema: 1, formats: valid.formats };
  it('is locked when missing, invalid or "locked", open only for "open"', () => {
    expect(isGuidanceLocked(null)).toBe(true);
    expect(isGuidanceLocked(parseStudioConfig(json(base)))).toBe(true);
    for (const value of ['locked', 'OPEN', 'Open', true, 1, null, { open: true }]) {
      expect(isGuidanceLocked(parseStudioConfig(json({ ...base, agentGuidance: value })))).toBe(true);
    }
    expect(isGuidanceLocked(parseStudioConfig(json({ ...base, agentGuidance: 'open' })))).toBe(false);
  });
  it('parses the known values and drops invalid ones (which then save as locked)', () => {
    expect(parseStudioConfig(json({ ...base, agentGuidance: 'open' }))?.agentGuidance).toBe('open');
    expect(parseStudioConfig(json({ ...base, agentGuidance: 'locked' }))?.agentGuidance).toBe('locked');
    const odd = parseStudioConfig(json({ ...base, agentGuidance: 'OPEN', extra: 1 }))!;
    expect(odd.agentGuidance).toBeUndefined();
    const saved = JSON.parse(mergeStudioConfigText(json({ ...base, agentGuidance: 'OPEN', extra: 1 }), odd));
    expect(saved).not.toHaveProperty('agentGuidance');
    expect(saved.extra).toBe(1);
  });
  it('round-trips and can be cleared like any known key', () => {
    const open = parseStudioConfig(json({ ...base, agentGuidance: 'open' }))!;
    expect(JSON.parse(mergeStudioConfigText(json(open), open)).agentGuidance).toBe('open');
    const { agentGuidance: _drop, ...cleared } = open;
    expect(JSON.parse(mergeStudioConfigText(json(open), cleared))).not.toHaveProperty('agentGuidance');
  });
});
