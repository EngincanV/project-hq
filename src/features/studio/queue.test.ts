import { MemoryStorage } from '../../storage/memory';
import { AlreadyExistsError, ChangedElsewhereError, createFile, MAX_WRITE_ATTEMPTS, replaceFile, updateFile } from './queue';
import { NoCheckStorage, RacingStorage } from './testFixtures';

const PATH = 'projects/a/studio/lessons.json';
const addItem = (item: string) => (disk: string | null) => JSON.stringify([...(disk ? (JSON.parse(disk) as string[]) : []), item]);

describe('updateFile (compare-and-swap)', () => {
  it('re-applies the edit when the file changed elsewhere between the read and the write, so neither change is lost', async () => {
    const storage = new RacingStorage({ [PATH]: '["a"]' });
    storage.race(PATH, addItem('from-the-assistant'));
    expect(await updateFile(storage, PATH, addItem('mine'))).toBe(true);
    expect(JSON.parse((await storage.readText(PATH))!)).toEqual(['a', 'from-the-assistant', 'mine']);
    expect(storage.outsideWrites).toBe(1);
  });

  it('gives up with ChangedElsewhereError when the file keeps changing, writing nothing of its own', async () => {
    const storage = new RacingStorage({ [PATH]: '[]' });
    storage.race(PATH, addItem('x'), MAX_WRITE_ATTEMPTS);
    await expect(updateFile(storage, PATH, addItem('mine'))).rejects.toBeInstanceOf(ChangedElsewhereError);
    expect(JSON.parse((await storage.readText(PATH))!)).toEqual(['x', 'x', 'x']);
  });

  it('treats a missing file as empty and skips writing when the edit changes nothing', async () => {
    const storage = new MemoryStorage({});
    expect(await updateFile(storage, PATH, addItem('first'))).toBe(true);
    expect(await updateFile(storage, PATH, (disk) => disk)).toBe(false);
    expect(await updateFile(storage, PATH, () => null)).toBe(false);
    expect(await storage.readText(PATH)).toBe('["first"]');
  });

  it('works on storage that cannot compare (GitHub drafts): it simply writes', async () => {
    const storage = new NoCheckStorage({ [PATH]: '["a"]' });
    await updateFile(storage, PATH, addItem('b'));
    expect(await storage.readText(PATH)).toBe('["a","b"]');
  });

  it('runs edits of one file one after another', async () => {
    const storage = new MemoryStorage({ [PATH]: '[]' });
    await Promise.all(['1', '2', '3'].map((n) => updateFile(storage, PATH, addItem(n))));
    expect(JSON.parse((await storage.readText(PATH))!)).toEqual(['1', '2', '3']);
  });
});

describe('createFile', () => {
  it('refuses a file that exists, also one that appears between the check and the write', async () => {
    const storage = new RacingStorage({ [PATH]: 'old' });
    await expect(createFile(storage, PATH, 'new')).rejects.toBeInstanceOf(AlreadyExistsError);
    expect(await storage.readText(PATH)).toBe('old');

    const other = 'projects/a/studio/studio.json';
    storage.race(other, () => '{"theirs":true}');
    await expect(createFile(storage, other, '{"mine":true}')).rejects.toBeInstanceOf(AlreadyExistsError);
    expect(await storage.readText(other)).toBe('{"theirs":true}');
  });
});

describe('replaceFile', () => {
  it('writes only over the text the edit started from', async () => {
    const storage = new MemoryStorage({ [PATH]: 'v1' });
    await replaceFile(storage, PATH, 'v2', 'v1');
    expect(await storage.readText(PATH)).toBe('v2');
    await expect(replaceFile(storage, PATH, 'v3', 'v1')).rejects.toBeInstanceOf(ChangedElsewhereError);
    expect(await storage.readText(PATH)).toBe('v2');
  });
});
