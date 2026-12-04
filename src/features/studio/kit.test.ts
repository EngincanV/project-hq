import { MemoryStorage } from '../../storage/memory';
import { installKit } from './kit';
import { buildKit } from '../../../shared/studio/kits/index.mjs';

describe('installKit', () => {
  it('writes every file of the kit into the studio folder', async () => {
    const storage = new MemoryStorage({});
    const result = await installKit(storage, 'show', 'writing', 'en');
    const files = Object.keys(buildKit('writing', 'en')!.files).map((f) => `projects/show/studio/${f}`);
    expect(result.written.sort()).toEqual(files.sort());
    expect(result.skipped).toEqual([]);
    expect(await storage.readText('projects/show/studio/studio.json')).toBe(buildKit('writing', 'en')!.files['studio.json']);
  });

  it('never overwrites a file that exists', async () => {
    const storage = new MemoryStorage({ 'projects/show/studio/instructions.md': '# Mine\n' });
    const result = await installKit(storage, 'show', 'blank', 'tr');
    expect(result.skipped).toEqual(['projects/show/studio/instructions.md']);
    expect(await storage.readText('projects/show/studio/instructions.md')).toBe('# Mine\n');
    expect(await storage.readText('projects/show/studio/studio.json')).toContain('"kit": "blank"');
  });

  it('refuses an unknown kit', async () => {
    await expect(installKit(new MemoryStorage({}), 'show', 'nope', 'en')).rejects.toThrow(/Unknown starter kit/);
  });
});
