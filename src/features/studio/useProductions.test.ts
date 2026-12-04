import { MemoryStorage } from '../../storage/memory';
import { isStudioName, parseStudioConfig } from './model';
import { AlreadyExistsError } from './queue';
import { config, RacingStorage, SLUG, STUDIO, studioFiles } from './testFixtures';
import { createProductionFiles, newProductionId } from './useProductions';

const studio = parseStudioConfig(JSON.stringify(config()))!;
const DIR = `${STUDIO}/productions`;

describe('createProductionFiles', () => {
  it('never writes into a folder that exists, even one without production.json', async () => {
    const storage = new MemoryStorage({ ...studioFiles({}), [`${DIR}/dawn-walk/outline.md`]: '# Mine\n' });
    const id = await createProductionFiles(storage, SLUG, studio, { title: 'Dawn walk', formatId: 'episode' }, '2026-12-05');
    expect(id).toBe('dawn-walk-2');
    expect(await storage.readText(`${DIR}/dawn-walk/outline.md`)).toBe('# Mine\n');
    expect(await storage.readText(`${DIR}/dawn-walk/production.json`)).toBeNull();
  });

  it('refuses when the folder is created elsewhere between the listing and the write, overwriting nothing', async () => {
    const storage = new RacingStorage(studioFiles({}));
    storage.race(`${DIR}/dawn-walk/outline.md`, () => '# Theirs\n');
    await expect(createProductionFiles(storage, SLUG, studio, { title: 'Dawn walk', formatId: 'episode' }, '2026-12-05')).rejects.toBeInstanceOf(
      AlreadyExistsError,
    );
    expect(await storage.readText(`${DIR}/dawn-walk/outline.md`)).toBe('# Theirs\n');
    expect(await storage.readText(`${DIR}/dawn-walk/production.json`)).toBeNull();
  });
});

describe('newProductionId', () => {
  it('production ids: a 70-character title gives an id of at most 60 characters, also with a "-2" suffix', () => {
    const title = 'Kıyı kasabasında kış: deniz feneri bekçisinin gözünden sessiz saatler!';
    expect(title).toHaveLength(70);
    const first = newProductionId(title, []);
    expect(first).toHaveLength(60);
    expect(isStudioName(first)).toBe(true);
    expect(first.startsWith('kiyi-kasabasinda-kis-deniz-feneri-bekcisinin')).toBe(true);
    const second = newProductionId(title, [first]);
    expect(second).toHaveLength(60);
    expect(isStudioName(second)).toBe(true);
    expect(second).toBe(`${first.slice(0, 58).replace(/-+$/, '')}-2`);
    const third = newProductionId(title, [first, second]);
    expect(third.endsWith('-3')).toBe(true);
    expect(third.length).toBeLessThanOrEqual(60);
  });
});
