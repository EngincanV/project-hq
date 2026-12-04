import { parseStudioConfig } from './model';
import { artifactTabs, fileNameProblem, newFileText, otherProductionFiles, productionImages } from './productionFiles';
import { config } from './testFixtures';

const format = parseStudioConfig(JSON.stringify(config()))!.formats[0];

describe('artifactTabs', () => {
  it('lists the format artefacts first, then other text files by name', () => {
    const tabs = artifactTabs(format, ['production.json', 'script.md', 'notes.md', 'captions.srt', 'assets/a.png', 'frame.png']);
    expect(tabs.map((t) => [t.file, t.title, t.exists, t.fromFormat])).toEqual([
      ['outline.md', 'Outline', false, true],
      ['script.md', 'Script', true, true],
      ['captions.srt', 'captions.srt', true, false],
      ['notes.md', 'notes.md', true, false],
    ]);
  });

  it('also lists text files in sub-folders, by their relative path, after the top-level ones', () => {
    const files = ['production.json', 'script.md', 'notes/sources.csv', 'voice/lines.tsv', 'notes/.hidden.md', 'assets/a.png', 'raw/clip.mp4'];
    expect(artifactTabs(undefined, files).map((t) => [t.file, t.title])).toEqual([
      ['script.md', 'script.md'],
      ['notes/sources.csv', 'notes/sources.csv'],
      ['voice/lines.tsv', 'voice/lines.tsv'],
    ]);
  });

  it('works without a format', () => {
    expect(artifactTabs(undefined, ['a.md', 'production.json']).map((t) => t.file)).toEqual(['a.md']);
  });
});

describe('productionImages and otherProductionFiles', () => {
  const files = ['production.json', 'script.md', 'assets/frame.png', 'assets/b/cover.webp', 'logo.svg', 'raw/clip.mp4', 'notes/x.csv', 'data.bin'];
  it('finds every image in the folder, by relative path', () => {
    expect(productionImages(files)).toEqual(['assets/b/cover.webp', 'assets/frame.png', 'logo.svg']);
  });
  it('lists what is neither a tab nor an image, so nothing in the folder is invisible', () => {
    expect(otherProductionFiles(files)).toEqual(['data.bin', 'raw/clip.mp4']);
  });
});

describe('fileNameProblem', () => {
  it('accepts new text files and explains everything else', () => {
    expect(fileNameProblem('notes.md', [])).toBeUndefined();
    expect(fileNameProblem(' ', [])).toBe('required');
    expect(fileNameProblem('production.json', [])).toBe('reserved');
    expect(fileNameProblem('my notes.md', [])).toBe('invalid');
    expect(fileNameProblem('../x.md', [])).toBe('invalid');
    expect(fileNameProblem('cut.mp4', [])).toBe('type');
    expect(fileNameProblem('logo.png', [])).toBe('type');
    expect(fileNameProblem('notes.md', ['notes.md'])).toBe('exists');
  });

  it('starts Markdown files with a heading', () => {
    expect(newFileText('notes.md')).toBe('# notes\n\n');
    expect(newFileText('captions.srt')).toBe('');
  });
});
