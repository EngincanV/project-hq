import { listArtifacts, parseProduction, renderTemplate, scaffoldProduction, type StudioConfig } from './index.mjs';

const config: StudioConfig = {
  schema: 1,
  formats: [
    {
      id: 'long',
      name: 'Long video',
      stages: [
        { id: 'brief', name: 'Brief' },
        { id: 'script', name: 'Script', gate: true },
      ],
      artifacts: [
        { file: 'brief.md', title: 'Brief', template: 'brief', stage: 'brief' },
        { file: 'script.md', title: 'Script', template: 'missing' },
        { file: 'notes.txt', title: 'Notes' },
        { file: '../escape.md', title: 'Bad' },
        { file: 'production.json', title: 'Reserved' },
        { file: 'clip.mp4', title: 'Media' },
      ],
    },
  ],
};

describe('templates', () => {
  it('replaces known placeholders and leaves unknown ones', () => {
    expect(renderTemplate('# {{title}} ({{ format }}) {{date}} {{slug}} {{hook}} {{}}', {
      title: 'Hello',
      format: 'Long',
      date: '2026-01-02',
      slug: 'hello',
    })).toBe('# Hello (Long) 2026-01-02 hello {{hook}} {{}}');
    expect(renderTemplate('{{title}} {{toString}}', { title: '$& $1' })).toBe('$& $1 {{toString}}');
  });

  it('scaffolds production.json and one file per valid artefact', () => {
    const result = scaffoldProduction({
      config,
      formatId: 'long',
      title: ' My first video ',
      id: 'my-first-video',
      today: '2026-03-04',
      templates: { brief: '# Brief: {{title}}\n\n{{format}} / {{date}} / {{slug}} / {{angle}}\n' },
    });
    if (!result.ok) throw new Error(result.message);
    expect(Object.keys(result.files).sort()).toEqual(['brief.md', 'notes.txt', 'production.json', 'script.md']);
    expect(result.files['brief.md']).toBe('# Brief: My first video\n\nLong video / 2026-03-04 / my-first-video / {{angle}}\n');
    expect(result.files['script.md']).toBe('# Script\n');
    expect(result.files['notes.txt']).toBe('# Notes\n');
    const production = parseProduction(result.files['production.json']);
    expect(production).toEqual(result.production);
    expect(production).toMatchObject({ title: 'My first video', format: 'long', stage: 'brief', created: '2026-03-04', status: 'active' });
    expect(result.files['production.json'].endsWith('}\n')).toBe(true);
  });

  it('refuses an unknown format, a bad id or an empty title', () => {
    const base = { config, formatId: 'long', title: 'T', id: 'ok', today: '2026-03-04', templates: {} };
    expect(scaffoldProduction({ ...base, formatId: 'nope' })).toMatchObject({ ok: false, code: 'unknown_format' });
    expect(scaffoldProduction({ ...base, id: 'Bad Id' })).toMatchObject({ ok: false, code: 'invalid_id' });
    expect(scaffoldProduction({ ...base, title: '  ' })).toMatchObject({ ok: false, code: 'invalid_field' });
    expect(scaffoldProduction({ ...base, due: '2026-02-30' })).toMatchObject({ ok: false, code: 'invalid_field', message: expect.stringMatching(/due/) });
    expect(scaffoldProduction({ ...base, due: 'soon' })).toMatchObject({ ok: false, code: 'invalid_field' });
    const dated = scaffoldProduction({ ...base, due: '2026-04-01' });
    expect(dated.ok && dated.production.due).toBe('2026-04-01');
    expect(scaffoldProduction({ ...base, due: '' })).toMatchObject({ ok: true });
  });

  it('indexes artefacts against existing files', () => {
    expect(listArtifacts(config.formats[0], ['brief.md']).map((a) => [a.file, a.exists]).slice(0, 2)).toEqual([
      ['brief.md', true],
      ['script.md', false],
    ]);
    expect(listArtifacts(undefined, [])).toEqual([]);
  });
});
