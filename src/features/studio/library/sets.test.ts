import { isStudioName } from '../model';
import { checkSetImage, formatLimit, newSetId, setFoldersIn } from './sets';

const MB = 1024 * 1024;

describe('set helpers', () => {
  it('character and visual set ids: a 70-character title gives an id of at most 60 characters, also with a "-2" suffix', () => {
    const title = 'Kıyı kasabasında kış: deniz feneri bekçisinin gözünden sessiz saatler!';
    expect(title).toHaveLength(70);
    const first = newSetId(title, [], 'character');
    expect(first).toHaveLength(60);
    expect(isStudioName(first)).toBe(true);
    expect(first.startsWith('kiyi-kasabasinda-kis-deniz-feneri-bekcisinin')).toBe(true);
    const second = newSetId(title, [first], 'character');
    expect(second).toHaveLength(60);
    expect(isStudioName(second)).toBe(true);
    expect(second).toBe(`${first.slice(0, 58).replace(/-+$/, '')}-2`);
    const third = newSetId(title, [first, second], 'character');
    expect(third.endsWith('-3')).toBe(true);
    expect(third.length).toBeLessThanOrEqual(60);
  });

  it('falls back to the kind when the name gives no slug', () => {
    expect(newSetId('!!!', [], 'visual')).toBe('visual');
    expect(newSetId('', ['character'], 'character')).toBe('character-2');
  });
  it('accepts images within the studio limits under a unique, file-safe name', () => {
    expect(checkSetImage({ name: 'Side View.PNG', size: 1000 }, [])).toEqual({ ok: true, name: 'side-view.png' });
    expect(checkSetImage({ name: 'side view.png', size: 1000 }, ['side-view.png', 'character.json'])).toEqual({
      ok: true,
      name: 'side-view-2.png',
    });
    expect(checkSetImage({ name: 'logo.svg', size: 2000 }, [])).toEqual({ ok: true, name: 'logo.svg' });
  });

  it('refuses other file types, text files and files over the limit', () => {
    expect(checkSetImage({ name: 'clip.mp4', size: 10 }, [])).toEqual({ ok: false, reason: 'type' });
    expect(checkSetImage({ name: 'notes.md', size: 10 }, [])).toEqual({ ok: false, reason: 'type' });
    expect(checkSetImage({ name: 'big.jpg', size: 5 * MB + 1 }, [])).toEqual({ ok: false, reason: 'size', maxBytes: 5 * MB });
    expect(checkSetImage({ name: 'big.svg', size: 1 * MB + 1 }, [])).toEqual({ ok: false, reason: 'size', maxBytes: 1 * MB });
    expect(formatLimit(5 * MB)).toBe('5 MB');
  });

  it('finds set folders from a folder listing and flags names that break the rule instead of hiding them', () => {
    const dir = 'projects/a/studio/characters';
    expect(
      setFoldersIn(dir, 'character.json', [`${dir}/nova/character.json`, `${dir}/nova/front.png`, `${dir}/Bad Id/character.json`, `${dir}/x/sub/character.json`]),
    ).toEqual([
      { id: 'nova', valid: true },
      { id: 'Bad Id', valid: false },
    ]);
  });
});
