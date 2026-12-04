import { isStudioName } from '../model';
import { docPathsIn, moveName, newDocName, pinnedEntries, toDoc } from './docs';

describe('studio docs helpers', () => {
  it('doc names (context, playbooks, templates): a 70-character title gives an id of at most 60 characters, also with a "-2" suffix', () => {
    const title = 'Kıyı kasabasında kış: deniz feneri bekçisinin gözünden sessiz saatler!';
    expect(title).toHaveLength(70);
    const first = newDocName(title, [], 'doc');
    expect(first).toHaveLength(60);
    expect(isStudioName(first)).toBe(true);
    expect(first.startsWith('kiyi-kasabasinda-kis-deniz-feneri-bekcisinin')).toBe(true);
    const second = newDocName(title, [first], 'doc');
    expect(second).toHaveLength(60);
    expect(isStudioName(second)).toBe(true);
    expect(second).toBe(`${first.slice(0, 58).replace(/-+$/, '')}-2`);
    const third = newDocName(title, [first, second], 'doc');
    expect(third.endsWith('-3')).toBe(true);
    expect(third.length).toBeLessThanOrEqual(60);
  });

  it('a rename to a title without a slug keeps the current name', () => {
    expect(newDocName('???', ['other'], 'style-guide')).toBe('style-guide');
  });
  it('keeps the direct markdown files, also those with a name that breaks the rule (flagged)', () => {
    const dir = 'projects/a/studio/context';
    expect(
      docPathsIn(dir, [`${dir}/style.md`, `${dir}/sub/x.md`, `${dir}/Bad Name.md`, `${dir}/notes.txt`, 'projects/a/studio/context-x/y.md']),
    ).toEqual([`${dir}/style.md`, `${dir}/Bad Name.md`]);
    expect(toDoc(`${dir}/style.md`, '').invalidName).toBe(false);
    expect(toDoc(`${dir}/Bad Name.md`, '').invalidName).toBe(true);
  });

  it('titles a doc by its first heading, else its name', () => {
    expect(toDoc('x/context/style.md', '# Style guide\n\nShort sentences.')).toMatchObject({
      name: 'style',
      title: 'Style guide',
      snippet: 'Short sentences.',
    });
    expect(toDoc('x/context/plain.md', 'no heading').title).toBe('plain');
  });

  it('moves, renames and resolves pinned names', () => {
    expect(moveName(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveName(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
    expect(moveName(['a', 'b'], 'x', 1)).toEqual(['a', 'b']);
    const doc = toDoc('x/context/a.md', '# A');
    expect(pinnedEntries(['a', 'gone'], [doc])).toEqual([{ name: 'a', doc }, { name: 'gone', doc: undefined }]);
  });
});
