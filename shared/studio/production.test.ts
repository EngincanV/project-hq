import {
  addLog,
  attachAsset,
  createProduction,
  LOG_LIMIT,
  mergeProductionText,
  nextAssetId,
  parseProduction,
  removeAsset,
  serializeProduction,
  setDeliverable,
  touchProduction,
  updateProductionFields,
  type Production,
  type StudioFormat,
} from './index.mjs';

const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
const NOW = '2026-05-06T07:08:09.000Z';

const format: StudioFormat = {
  id: 'long',
  name: 'Long',
  stages: [
    { id: 'brief', name: 'Brief' },
    { id: 'script', name: 'Script', gate: true },
  ],
  deliverables: [{ id: 'main', name: 'Main' }],
};

const full: Production = {
  schema: 1,
  title: 'Episode one',
  format: 'long',
  status: 'active',
  stage: 'script',
  created: '2026-01-01',
  updated: '2026-01-02',
  due: '2026-02-01',
  published: '2026-02-02',
  summary: 'Why it matters',
  visual: 'calm',
  characters: ['host'],
  stages: { brief: { state: 'done', checks: ['Topic', 'Sources'], note: 'ok' }, script: { state: 'approved', approvedAt: NOW } },
  deliverables: { main: { done: true, url: 'https://example.com/v', note: 'n' } },
  assets: [{ id: 'a-1', kind: 'render', label: 'Final', uri: '/renders/final.mp4', size: '1 GB', note: 'v2' }],
  links: [{ label: 'Doc', url: 'https://example.com/doc' }],
  log: [{ at: NOW, by: 'user', text: 'Started' }],
};

describe('production parsing', () => {
  it('returns null for anything that is not a JSON object', () => {
    for (const text of ['', '{', '[]', 'true', 'null']) expect(parseProduction(text)).toBeNull();
  });

  it('round-trips a full production exactly', () => {
    const text = json(full);
    expect(parseProduction(text)).toEqual(full);
    expect(serializeProduction(parseProduction(text)!)).toBe(text);
    expect(mergeProductionText(text, parseProduction(text)!)).toBe(text);
  });

  it('keeps unknown keys at every level', () => {
    const raw = {
      ...full,
      version: 3,
      stages: { brief: { state: 'doing', reviewer: 'me' } },
      deliverables: { main: { done: false, channel: 'x' } },
      assets: [{ id: 'a-1', kind: 'k', label: 'L', uri: 'u', checksum: 'abc' }],
      links: [{ label: 'L', url: 'u', kind: 'doc' }],
      log: [{ at: NOW, by: 'agent', text: 't', tool: 'x' }],
    };
    const parsed = parseProduction(json(raw))!;
    expect(parsed).toEqual(raw);
    expect(mergeProductionText(json(raw), parsed)).toBe(json(raw));
  });

  it('coerces invalid fields and drops invalid entries', () => {
    const parsed = parseProduction(
      json({
        status: 'shipped',
        created: '2026-02-30',
        due: 'tomorrow',
        summary: '',
        characters: ['a', 1],
        stages: { a: { state: 'flying', checks: [2, -1, 1.5, 'x', '', '  ', 'Hook', 'x', null] }, b: 'nope', c: null },
        deliverables: { main: { done: 'yes', url: 3 }, bad: [] },
        assets: [{ id: 'a-1' }, { uri: 'u' }, { id: 'a-2', uri: 'u' }],
        links: [{ label: 'no url' }, { url: 'u' }],
        log: [{ text: 'no author', at: 5 }, { by: 'user' }, 'x'],
      }),
    );
    expect(parsed).toEqual({
      schema: 1,
      title: '',
      format: '',
      status: 'active',
      stage: '',
      created: '',
      characters: ['a'],
      stages: { a: { state: 'todo', checks: ['x', 'Hook'] } },
      deliverables: { main: {} },
      assets: [{ id: 'a-2', kind: 'other', label: 'u', uri: 'u' }],
      links: [{ label: 'u', url: 'u' }],
      log: [{ at: '', by: 'agent', text: 'no author' }],
    });
  });

  it('does not let a __proto__ key change the prototype', () => {
    const parsed = parseProduction('{"stages": {"__proto__": {"state": "done"}, "a": {"state": "done"}}}')!;
    expect(Object.keys(parsed.stages!)).toEqual(['a']);
    expect(Object.getPrototypeOf(parsed.stages)).toBe(Object.prototype);
  });

  it('keeps only the newest log entries', () => {
    const log = Array.from({ length: LOG_LIMIT + 5 }, (_, i) => ({ at: NOW, by: 'user', text: `e${i}` }));
    const parsed = parseProduction(json({ log }))!;
    expect(parsed.log).toHaveLength(LOG_LIMIT);
    expect(parsed.log![0].text).toBe('e5');
  });

  it('merges a save: clears removed fields, keeps hand-written entries when untouched', () => {
    const disk = json({ ...full, assets: [...full.assets!, { note: 'hand-written, no id' }], extra: 1 });
    const parsed = parseProduction(disk)!;
    const { due: _due, ...withoutDue } = parsed;
    const merged = JSON.parse(mergeProductionText(disk, withoutDue));
    expect(merged).not.toHaveProperty('due');
    expect(merged.extra).toBe(1);
    expect(merged.assets).toHaveLength(2);
    const changed = JSON.parse(mergeProductionText(disk, removeAsset(parsed, 'a-1')));
    // removing the last valid asset drops the key (an empty list is never written)
    expect(changed).not.toHaveProperty('assets');
  });
});

describe('production operations', () => {
  it('creates a production at the first stage with every stage todo', () => {
    expect(
      createProduction({ title: ' New ', format, today: '2026-01-01', summary: ' s ', due: 'bad', visual: 'calm', characters: ['host', 'Bad'] }),
    ).toEqual({
      schema: 1,
      title: 'New',
      format: 'long',
      status: 'active',
      stage: 'brief',
      created: '2026-01-01',
      updated: '2026-01-01',
      summary: 's',
      visual: 'calm',
      characters: ['host'],
      stages: { brief: { state: 'todo' }, script: { state: 'todo' } },
    });
    expect(createProduction({ title: 'x', format: { id: 'e', name: 'E', stages: [] }, today: '2026-01-01' }).stage).toBe('');
  });

  it('touches updated only when today is given', () => {
    expect(touchProduction(full, undefined)).toBe(full);
    expect(touchProduction(full, '2026-09-09').updated).toBe('2026-09-09');
  });

  it('sets deliverables of the format', () => {
    const p = createProduction({ title: 't', format, today: '2026-01-01' });
    const r = setDeliverable(p, format, 'main', { done: true, url: ' https://example.com/v ', note: 'n' }, { today: '2026-01-05' });
    if (!r.ok) throw new Error(r.message);
    expect(r.production.deliverables).toEqual({ main: { done: true, url: 'https://example.com/v', note: 'n' } });
    expect(r.production.updated).toBe('2026-01-05');
    const cleared = setDeliverable(r.production, format, 'main', { url: null, note: '' });
    expect(cleared.ok && cleared.production.deliverables).toEqual({ main: { done: true } });
    expect(setDeliverable(p, format, 'nope', { done: true })).toMatchObject({ ok: false, code: 'unknown_deliverable' });
    expect(setDeliverable(p, undefined, 'main', { done: true })).toMatchObject({ ok: false, code: 'unknown_format' });
  });

  it('attaches, replaces and removes asset references with unique ids', () => {
    let p = createProduction({ title: 't', format, today: '2026-01-01' });
    expect(nextAssetId(undefined)).toBe('a-1');
    const a = attachAsset(p, { kind: ' render ', uri: ' /r/final.mp4 ' });
    if (!a.ok) throw new Error(a.message);
    p = a.production;
    expect(p.assets).toEqual([{ id: 'a-1', kind: 'render', label: '/r/final.mp4', uri: '/r/final.mp4' }]);
    const b = attachAsset(p, { uri: 'https://example.com/raw', label: 'Raw', size: '2 GB', note: ' ' });
    p = b.ok ? b.production : p;
    expect(p.assets!.map((x) => x.id)).toEqual(['a-1', 'a-2']);
    const c = attachAsset(p, { id: 'a-1', uri: '/r/final-v2.mp4', label: 'Final v2' });
    p = c.ok ? c.production : p;
    expect(p.assets!.map((x) => [x.id, x.label])).toEqual([
      ['a-1', 'Final v2'],
      ['a-2', 'Raw'],
    ]);
    expect(attachAsset(p, { uri: ' ' })).toMatchObject({ ok: false, code: 'invalid_asset' });
    expect(attachAsset(p, { uri: 'data:video/mp4;base64,AAAA' })).toMatchObject({ ok: false, code: 'invalid_asset' });
    expect(attachAsset(p, { uri: 'u', id: 'Bad Id' })).toMatchObject({ ok: false, code: 'invalid_id' });
    p = removeAsset(p, 'a-1');
    expect(p.assets!.map((x) => x.id)).toEqual(['a-2']);
    expect(removeAsset(p, 'missing')).toBe(p);
    expect(nextAssetId(p.assets)).toBe('a-3');
  });

  it('updates an attached asset: left out keeps, null or "" clears', () => {
    const base = createProduction({ title: 't', format, today: '2026-01-01' });
    const first = attachAsset(base, { kind: 'render', label: 'Final', uri: '/r.mp4', size: '1 GB', note: 'v1' });
    if (!first.ok) throw new Error(first.message);
    const stored = { ...first.production.assets![0], extra: 'kept' } as never;
    const p = { ...first.production, assets: [stored] };
    const keep = attachAsset(p, { id: 'a-1', uri: '/r2.mp4' });
    expect(keep.ok && keep.production.assets).toEqual([{ id: 'a-1', kind: 'render', label: 'Final', uri: '/r2.mp4', size: '1 GB', note: 'v1', extra: 'kept' }]);
    const cleared = attachAsset(p, { id: 'a-1', uri: '/r.mp4', size: '', note: null, kind: ' ', label: null });
    expect(cleared.ok && cleared.production.assets).toEqual([{ id: 'a-1', kind: 'other', label: '/r.mp4', uri: '/r.mp4', extra: 'kept' }]);
    const changed = attachAsset(p, { id: 'a-1', uri: '/r.mp4', size: ' 2 GB ' });
    expect(changed.ok && changed.production.assets![0].size).toBe('2 GB');
  });

  it('drops the assets key when the last asset is removed', () => {
    const a = attachAsset(createProduction({ title: 't', format, today: '2026-01-01' }), { uri: '/x' });
    if (!a.ok) throw new Error(a.message);
    const p = removeAsset(a.production, 'a-1', { today: '2026-02-02' });
    expect('assets' in p).toBe(false);
    expect(p.updated).toBe('2026-02-02');
  });

  it('adds log entries and caps the log', () => {
    let p = createProduction({ title: 't', format, today: '2026-01-01' });
    for (let i = 0; i < LOG_LIMIT + 3; i++) {
      const r = addLog(p, { by: 'agent', text: ` step ${i} `, now: NOW });
      if (!r.ok) throw new Error(r.message);
      p = r.production;
    }
    expect(p.log).toHaveLength(LOG_LIMIT);
    expect(p.log![0].text).toBe('step 3');
    expect(p.log![LOG_LIMIT - 1]).toEqual({ at: NOW, by: 'agent', text: `step ${LOG_LIMIT + 2}` });
    expect(p.updated).toBe('2026-05-06');
    expect(addLog(p, { by: 'user', text: '  ', now: NOW })).toMatchObject({ ok: false, code: 'invalid_log' });
  });

  it('updates plain fields, clearing with null or empty', () => {
    const r = updateProductionFields(
      full,
      {
        title: ' Renamed ',
        summary: null,
        status: 'paused',
        due: '',
        published: '2026-03-03',
        visual: null,
        characters: ['host', 'guest', 'host'],
        links: [{ label: '', url: ' https://example.com ' }],
      },
      { today: '2026-03-04' },
    );
    if (!r.ok) throw new Error(r.message);
    expect(r.production).toMatchObject({
      title: 'Renamed',
      status: 'paused',
      published: '2026-03-03',
      characters: ['host', 'guest'],
      links: [{ label: 'https://example.com', url: 'https://example.com' }],
      updated: '2026-03-04',
    });
    for (const key of ['summary', 'due', 'visual']) expect(r.production).not.toHaveProperty(key);
    const cleared = updateProductionFields(full, { characters: [], links: null });
    expect(cleared.ok && cleared.production).not.toHaveProperty('characters');
    expect(cleared.ok && cleared.production).not.toHaveProperty('links');
  });

  it('refuses invalid field values without changing anything', () => {
    const cases: Parameters<typeof updateProductionFields>[1][] = [
      { title: ' ' },
      { status: 'shipped' as never },
      { due: '2026-13-01' },
      { published: 'today' },
      { visual: 'Not An Id' },
      { characters: ['ok', 'Bad'] },
      { links: [{ label: 'x', url: ' ' }] },
    ];
    for (const patch of cases) expect(updateProductionFields(full, patch)).toMatchObject({ ok: false, code: 'invalid_field' });
  });

  it('refuses status done while a gated stage is open, for anyone, when the format is given (D2)', () => {
    const format = {
      id: 'f',
      name: 'F',
      stages: [
        { id: 'brief', name: 'Brief' },
        { id: 'script', name: 'Script', gate: true },
        { id: 'cut', name: 'Cut', gate: true },
      ],
    };
    const open = { ...full, status: 'active' as const, stages: { brief: { state: 'done' as const }, script: { state: 'approved' as const } } };
    const refused = updateProductionFields(open, { status: 'done' }, { format });
    expect(refused).toMatchObject({ ok: false, code: 'gate_pending' });
    expect(!refused.ok && refused.message).toContain('"Cut"');
    const passed = { ...open, stages: { ...open.stages, cut: { state: 'skipped' as const } } };
    expect(updateProductionFields(passed, { status: 'done' }, { format })).toMatchObject({ ok: true });
    // without the format (unknown format) nothing can be checked; other statuses are always fine
    expect(updateProductionFields(open, { status: 'done' })).toMatchObject({ ok: true });
    expect(updateProductionFields(open, { status: 'paused' }, { format })).toMatchObject({ ok: true });
  });

  it('dates a log entry with the given local day (S2)', () => {
    const r = addLog(full, { by: 'user', text: 'late', now: '2026-05-06T23:30:00.000Z', today: '2026-05-07' });
    expect(r.ok && r.production.updated).toBe('2026-05-07');
  });
});
