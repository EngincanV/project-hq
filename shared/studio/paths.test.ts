import {
  characterPath,
  classifyStudioPath,
  docDir,
  docPath,
  docTitle,
  trimTrailingNewlines,
  uniqueStudioName,
  instructionsPath,
  isDocKind,
  isStudioFileName,
  isStudioName,
  isTypedStudioFile,
  lessonsPath,
  productionAssetsDir,
  productionDir,
  productionPath,
  studioAssetsDir,
  studioConfigPath,
  studioDir,
  visualDir,
  visualPath,
} from './index.mjs';

describe('studio paths', () => {
  it('builds the path of every file kind', () => {
    expect(studioDir('app')).toBe('projects/app/studio');
    expect(studioDir('app', 'x/y.md')).toBe('projects/app/studio/x/y.md');
    expect(studioConfigPath('app')).toBe('projects/app/studio/studio.json');
    expect(instructionsPath('app')).toBe('projects/app/studio/instructions.md');
    expect(lessonsPath('app')).toBe('projects/app/studio/lessons.json');
    expect(docDir('app', 'context')).toBe('projects/app/studio/context');
    expect(docDir('app', 'instructions')).toBe('projects/app/studio');
    expect(docPath('app', 'playbook', 'script')).toBe('projects/app/studio/playbooks/script.md');
    expect(docPath('app', 'template', 'brief')).toBe('projects/app/studio/templates/brief.md');
    expect(docPath('app', 'instructions', 'ignored')).toBe('projects/app/studio/instructions.md');
    expect(characterPath('app', 'host')).toBe('projects/app/studio/characters/host/character.json');
    expect(visualPath('app', 'calm')).toBe('projects/app/studio/visuals/calm/visual.json');
    expect(visualDir('app', 'calm', 'a.png')).toBe('projects/app/studio/visuals/calm/a.png');
    expect(productionDir('app', 'ep-1')).toBe('projects/app/studio/productions/ep-1');
    expect(productionPath('app', 'ep-1')).toBe('projects/app/studio/productions/ep-1/production.json');
    expect(productionAssetsDir('app', 'ep-1')).toBe('projects/app/studio/productions/ep-1/assets');
    expect(studioAssetsDir('app')).toBe('projects/app/studio/assets');
    expect(studioAssetsDir('app', 'chart.png')).toBe('projects/app/studio/assets/chart.png');
  });

  it('checks names, file names and doc kinds', () => {
    expect(isStudioName('a')).toBe(true);
    expect(isStudioName('style-guide-2')).toBe(true);
    expect(isStudioName('a'.repeat(60))).toBe(true);
    expect(isStudioName('a'.repeat(61))).toBe(false);
    for (const bad of ['', '-a', 'A', 'a_b', 'a b', 'a/b', 'ş', '..', 1, null]) expect(isStudioName(bad)).toBe(false);
    expect(isStudioFileName('Front.PNG')).toBe(true);
    expect(isStudioFileName('script_v2.md')).toBe(true);
    for (const bad of ['', '.hidden', 'a/b.md', 'a..b.md', 'a b.md', 'x'.repeat(101)]) {
      expect(isStudioFileName(bad)).toBe(false);
    }
    expect(isDocKind('playbook')).toBe(true);
    expect(isDocKind('playbooks')).toBe(false);
  });

  it('classifies every kind of studio path', () => {
    const base = 'projects/app/studio';
    expect(classifyStudioPath(`${base}/studio.json`)).toEqual({ slug: 'app', kind: 'config', rel: 'studio.json', typed: true });
    expect(classifyStudioPath(`${base}/lessons.json`)).toMatchObject({ kind: 'lessons', typed: true });
    expect(classifyStudioPath(`${base}/instructions.md`)).toMatchObject({ kind: 'instructions', typed: false });
    expect(classifyStudioPath(`${base}/context/profile.md`)).toEqual({
      slug: 'app',
      kind: 'context',
      rel: 'context/profile.md',
      name: 'profile',
      typed: false,
    });
    expect(classifyStudioPath(`${base}/playbooks/script.md`)).toMatchObject({ kind: 'playbook', name: 'script' });
    expect(classifyStudioPath(`${base}/templates/brief.md`)).toMatchObject({ kind: 'template', name: 'brief' });
    expect(classifyStudioPath(`${base}/characters/host/character.json`)).toMatchObject({
      kind: 'character',
      id: 'host',
      file: 'character.json',
      typed: true,
    });
    expect(classifyStudioPath(`${base}/characters/host/front.png`)).toMatchObject({ kind: 'character', typed: false });
    expect(classifyStudioPath(`${base}/visuals/calm/visual.json`)).toMatchObject({ kind: 'visual', id: 'calm', typed: true });
    expect(classifyStudioPath(`${base}/productions/ep-1/production.json`)).toMatchObject({
      kind: 'production',
      id: 'ep-1',
      file: 'production.json',
      typed: true,
    });
    expect(classifyStudioPath(`${base}/productions/ep-1/assets/frame.png`)).toMatchObject({
      kind: 'production',
      file: 'assets/frame.png',
      typed: false,
    });
    expect(classifyStudioPath(`${base}/assets/chart.png`)).toEqual({ slug: 'app', kind: 'asset', rel: 'assets/chart.png', file: 'chart.png', typed: false });
    expect(classifyStudioPath(`${base}/assets/sub/chart.png`)).toMatchObject({ kind: 'other' });
    expect(classifyStudioPath(`${base}/assets/My Chart.png`)).toMatchObject({ kind: 'other' });
  });

  it('marks odd places inside a studio as other and rejects paths outside or unsafe', () => {
    const base = 'projects/app/studio';
    for (const rel of ['notes.md', 'context/My Doc.md', 'context/sub/x.md', 'context/x.txt', 'productions/Bad Id/x.md', 'productions/ep-1', 'misc/a.md']) {
      expect(classifyStudioPath(`${base}/${rel}`)).toMatchObject({ kind: 'other', typed: false });
    }
    // a production.json in the wrong place has no typed tool, so it is not "typed"
    expect(classifyStudioPath(`${base}/production.json`)).toMatchObject({ kind: 'other', typed: false });
    for (const bad of [base, 'projects/app/notes/a.md', 'projects/app/studio/../x', 'projects/app/studio//x', 'projects\\app\\studio\\x', '/projects/app/studio/x', 'studio/x']) {
      expect(classifyStudioPath(bad)).toBeNull();
    }
    expect(isTypedStudioFile(`${base}/visuals/calm/visual.json`)).toBe(true);
    expect(isTypedStudioFile(`${base}/visuals/calm/guide.md`)).toBe(false);
    expect(isTypedStudioFile('projects/app/project.json')).toBe(false);
  });

  it('takes the doc title from the first # heading', () => {
    expect(docTitle('intro\n# My doc #\n\n# Second', 'file')).toBe('My doc');
    expect(docTitle('## Not a title\ntext', 'file')).toBe('file');
    expect(docTitle('#   \n', 'file')).toBe('file');
  });
});

describe('uniqueStudioName (D13)', () => {
  it('keeps every id within 60 characters, suffix included', () => {
    const long = 'a'.repeat(58) + '-bcd';
    const first = uniqueStudioName(long, [], 'doc');
    expect(first).toBe('a'.repeat(58) + '-b');
    expect(first).toHaveLength(60);
    const second = uniqueStudioName(long, [first], 'doc');
    expect(second).toBe('a'.repeat(58) + '-2');
    expect(isStudioName(second)).toBe(true);
    const many = Array.from({ length: 12 }, (_, i) => (i ? `${'a'.repeat(57)}-${i + 1}` : first));
    const twelfth = uniqueStudioName(long, many.slice(0, 11), 'doc');
    expect(twelfth.length).toBeLessThanOrEqual(60);
    expect(isStudioName(twelfth)).toBe(true);
  });

  it('falls back for an empty or invalid base and strips trailing dashes', () => {
    expect(uniqueStudioName('', [], 'production')).toBe('production');
    expect(uniqueStudioName('Not A Slug', ['production'], 'production')).toBe('production-2');
    expect(uniqueStudioName('x'.repeat(57) + '---y', [], 'p')).toBe('x'.repeat(57));
  });
});

describe('docTitle and trimTrailingNewlines (linear, D9 audit)', () => {
  const regex = (text: string, fallback: string) => {
    const m = /^#[ \t]+(.+?)[ \t#]*$/m.exec(text);
    return m && m[1].trim() ? m[1].trim() : fallback;
  };
  it('gives the same titles as the old regex', () => {
    const samples = [
      '# Title', '# Title ##', '#\tTabbed\t#', 'x\n# Second line\n# Third', '## Not h1\n# H1', '#NoSpace\n# Ok',
      '#  ', '# ###', '#  \n# Later', '', 'plain', '# Title\r\nbody', '  # indented', '# a # b #', '# \t x',
    ];
    for (const text of samples) expect(docTitle(text, 'fb'), JSON.stringify(text)).toBe(regex(text, 'fb'));
  });
  it('stays fast on hostile input', () => {
    const t = performance.now();
    docTitle('# a' + ' #'.repeat(200000) + 'x', 'fb');
    trimTrailingNewlines('\n'.repeat(200000) + 'x');
    // Wall-clock budget: linear takes ~1 ms; the old regex is quadratic on 200k repetitions (minutes). 2 s keeps
    // that signal without flaking on a busy CI runner.
    expect(performance.now() - t).toBeLessThan(2_000);
    expect(trimTrailingNewlines('a\n\n')).toBe('a');
    expect(trimTrailingNewlines('a\nb')).toBe('a\nb');
  });
});
