import { MemoryStorage } from '../../storage/memory';
import { checkStudioBudget, formatBytes, measureStudio, noteStudioRemove, noteStudioWrite } from './budget';

const MB = 1024 * 1024;
const S = 'projects/a/studio';

class CountingStorage extends MemoryStorage {
  reads: string[] = [];
  override async readBytes(path: string) {
    this.reads.push(path);
    return super.readBytes(path);
  }
}

describe('studio budget', () => {
  it('reads each file once per session, then only files it has not sized yet', async () => {
    const storage = new CountingStorage({ [`${S}/studio.json`]: '{}', [`${S}/assets/a.png`]: new Uint8Array(1000), 'projects/a/notes/x.md': 'not studio' });
    expect((await measureStudio(storage, 'a')).bytes).toBe(1002);
    expect(storage.reads.sort()).toEqual([`${S}/assets/a.png`, `${S}/studio.json`]);
    storage.reads = [];
    await storage.writeBytes(`${S}/assets/b.png`, new Uint8Array(10)); // e.g. added through MCP
    expect((await measureStudio(storage, 'a')).bytes).toBe(1012);
    expect(storage.reads).toEqual([`${S}/assets/b.png`]);
  });

  it("follows the app's own writes and removals without reading", async () => {
    const storage = new CountingStorage({ [`${S}/assets/a.png`]: new Uint8Array(1000) });
    await measureStudio(storage, 'a');
    storage.reads = [];
    await storage.writeBytes(`${S}/assets/c.png`, new Uint8Array(500));
    noteStudioWrite(storage, 'a', `${S}/assets/c.png`, 500);
    expect((await measureStudio(storage, 'a')).bytes).toBe(1500);
    await storage.remove(`${S}/assets/a.png`);
    noteStudioRemove(storage, "a", `${S}/assets/a.png`);
    expect((await measureStudio(storage, 'a')).bytes).toBe(500);
    expect(storage.reads).toEqual([]);
  });

  it('refuses over the budget and warns from the warning level', async () => {
    const storage = new MemoryStorage({});
    // a 79 MB image the app wrote (its noted size is used; the bytes here are a stand-in)
    await storage.writeBytes(`${S}/assets/big.png`, new Uint8Array(1));
    noteStudioWrite(storage, 'a', `${S}/assets/big.png`, 79 * MB);
    expect(await checkStudioBudget(storage, 'a', 0.5 * MB)).toMatchObject({ ok: true, warn: false });
    expect(await checkStudioBudget(storage, 'a', 2 * MB)).toMatchObject({ ok: true, warn: true });
    expect(await checkStudioBudget(storage, 'a', 22 * MB)).toMatchObject({ ok: false });
    expect(formatBytes(1536, 'en')).toBe('1.5 KB');
  });
});
