import {
  addFont,
  addPaletteColor,
  attachCharacterAsset,
  createCharacterSet,
  createVisualSet,
  isCssColor,
  mergeCharacterSetText,
  mergeVisualSetText,
  parseCharacterSet,
  parseVisualSet,
  removeCharacterAsset,
  removeFont,
  removePaletteColor,
  removeSetImage,
  serializeCharacterSet,
  serializeVisualSet,
  updateFont,
  updatePaletteColor,
  upsertSetImage,
  type CharacterSet,
  type VisualSet,
} from './index.mjs';

const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

const character: CharacterSet = {
  schema: 1,
  name: 'Host',
  description: 'The presenter',
  images: [{ file: 'front.png', label: 'Front', note: 'neutral' }],
  external: [{ id: 'a-1', kind: 'source', label: 'Originals', uri: '/photos/host' }],
};

const visual: VisualSet = {
  schema: 1,
  name: 'Calm',
  palette: [{ name: 'bg', value: '#101418' }],
  fonts: [{ role: 'headline', family: 'Serif' }],
  images: [{ file: 'frame.webp' }],
};

describe('set parsing', () => {
  it('round-trips both kinds with unknown keys at every level', () => {
    const rawCharacter = {
      ...character,
      rig: { mouth: [1, 2] },
      images: [{ ...character.images![0], yaw: 0 }],
      external: [{ ...character.external![0], checksum: 'x' }],
    };
    const parsedCharacter = parseCharacterSet(json(rawCharacter))!;
    expect(parsedCharacter).toEqual(rawCharacter);
    expect(serializeCharacterSet(parsedCharacter)).toBe(json(rawCharacter));
    expect(mergeCharacterSetText(json(rawCharacter), parsedCharacter)).toBe(json(rawCharacter));

    const rawVisual = {
      ...visual,
      ground: 'paper',
      palette: [{ name: 'bg', value: '#101418', token: '--bg' }],
      fonts: [{ role: 'headline', family: 'Serif', weight: 700 }],
    };
    const parsedVisual = parseVisualSet(json(rawVisual))!;
    expect(parsedVisual).toEqual(rawVisual);
    expect(serializeVisualSet(parsedVisual)).toBe(json(rawVisual));
    expect(mergeVisualSetText(json(rawVisual), parsedVisual)).toBe(json(rawVisual));
  });

  it('drops invalid entries', () => {
    expect(parseCharacterSet('[]')).toBeNull();
    expect(parseVisualSet('nope')).toBeNull();
    expect(parseCharacterSet(json({ name: 3, images: [{ label: 'no file' }, { file: 'a.png', label: 2 }], external: [{ id: 'x' }] }))).toEqual({
      schema: 1,
      name: '',
      images: [{ file: 'a.png' }],
      external: [],
    });
    expect(parseVisualSet(json({ name: 'V', palette: [{ name: 'x' }, { value: '#fff' }, 'red'], fonts: [{ role: 'r' }] }))).toEqual({
      schema: 1,
      name: 'V',
      palette: [],
      fonts: [],
    });
  });

  it('clears a removed description on save', () => {
    const { description: _d, ...rest } = character;
    expect(JSON.parse(mergeCharacterSetText(json(character), rest))).not.toHaveProperty('description');
  });
});

describe('set operations', () => {
  it('creates sets', () => {
    expect(createCharacterSet(' Host ', ' ')).toEqual({ schema: 1, name: 'Host' });
    expect(createVisualSet('Calm', 'Soft')).toEqual({ schema: 1, name: 'Calm', description: 'Soft' });
  });

  it('adds, updates and removes images', () => {
    let s = upsertSetImage(character, { file: 'side.png', label: 'Side' });
    expect(s.images!.map((i) => i.file)).toEqual(['front.png', 'side.png']);
    s = upsertSetImage(s, { file: 'front.png', label: 'Front view', note: '' });
    expect(s.images![0]).toEqual({ file: 'front.png', label: 'Front view' });
    s = removeSetImage(s, 'front.png');
    expect(s.images!.map((i) => i.file)).toEqual(['side.png']);
    const v = upsertSetImage(createVisualSet('V'), { file: 'a.png' });
    expect(v.images).toEqual([{ file: 'a.png' }]);
  });

  it('edits palette and font rows', () => {
    let v = addPaletteColor(visual, { name: 'accent', value: 'oklch(70% 0.1 200)' });
    v = updatePaletteColor(v, 0, { value: '#000' });
    expect(v.palette).toEqual([
      { name: 'bg', value: '#000' },
      { name: 'accent', value: 'oklch(70% 0.1 200)' },
    ]);
    expect(updatePaletteColor(v, 9, { value: 'x' })).toBe(v);
    v = removePaletteColor(v, 0);
    expect(v.palette!.map((c) => c.name)).toEqual(['accent']);
    v = addFont(v, { role: 'body', family: 'Sans' });
    v = updateFont(v, 1, { family: 'Mono' });
    expect(v.fonts).toEqual([
      { role: 'headline', family: 'Serif' },
      { role: 'body', family: 'Mono' },
    ]);
    expect(updateFont(v, -1, { family: 'x' })).toBe(v);
    expect(removeFont(v, 0).fonts).toEqual([{ role: 'body', family: 'Mono' }]);
  });

  it('checks CSS colours (details in css.test.ts)', () => {
    for (const ok of ['#fff', '#ffff', '#a1b2c3', '#a1b2c3d4', 'rgb(1 2 3)', 'hsl(10, 20%, 30%)', 'oklch(70% 0.1 200)', 'teal']) {
      expect(isCssColor(ok)).toBe(true);
    }
    for (const bad of ['#ff', 'url(x)', 'rgb(1;2)', 'red; background: x', '', 3]) expect(isCssColor(bad)).toBe(false);
  });

  it('attaches and removes external assets on character sets', () => {
    const r = attachCharacterAsset(character, { kind: 'source', uri: '/photos/more', label: 'More' });
    if (!r.ok) throw new Error(r.message);
    expect(r.set.external!.map((a) => a.id)).toEqual(['a-1', 'a-2']);
    const replaced = attachCharacterAsset(r.set, { id: 'a-1', uri: '/photos/new' });
    expect(replaced.ok && replaced.set.external![0].uri).toBe('/photos/new');
    expect(attachCharacterAsset(character, { uri: '' })).toMatchObject({ ok: false, code: 'invalid_asset' });
    expect(removeCharacterAsset(r.set, 'a-1').external!.map((a) => a.id)).toEqual(['a-2']);
    const noted = attachCharacterAsset(character, { id: 'a-1', uri: '/photos/new', note: 'n', size: '3 MB' });
    const cleared = noted.ok && attachCharacterAsset(noted.set, { id: 'a-1', uri: '/photos/new', note: '', size: null });
    expect(cleared && cleared.ok && cleared.set.external![0]).not.toHaveProperty('note');
    expect(cleared && cleared.ok && cleared.set.external![0]).not.toHaveProperty('size');
  });

  it('removes an optional list key instead of leaving it empty', () => {
    const ext = attachCharacterAsset(createCharacterSet('C'), { uri: '/x' });
    if (!ext.ok) throw new Error(ext.message);
    expect(removeCharacterAsset(ext.set, 'a-1')).toEqual({ schema: 1, name: 'C' });
    expect('images' in removeSetImage(upsertSetImage(createVisualSet('V'), { file: 'a.png' }), 'a.png')).toBe(false);
    const v = addFont(addPaletteColor(createVisualSet('V'), { name: 'bg', value: '#000' }), { role: 'body', family: 'Sans' });
    expect('palette' in removePaletteColor(v, 0)).toBe(false);
    expect('fonts' in removeFont(v, 0)).toBe(false);
  });
});
