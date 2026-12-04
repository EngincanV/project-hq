import { StrictMode } from 'react';
import { render, waitFor } from '@testing-library/react';
import { StorageProvider } from '../../storage';
import { MemoryStorage } from '../../storage/memory';
import { Preview } from './Preview';

/** A storage whose first image read answers last, like a slow first load racing a second one. */
class SlowFirstRead extends MemoryStorage {
  private reads = 0;
  override async readBytes(path: string): Promise<Uint8Array | null> {
    const bytes = await super.readBytes(path);
    if (this.reads++ === 0) await new Promise((r) => setTimeout(r, 30));
    return bytes;
  }
}

describe('Preview images', () => {
  let made = 0;
  const revoked = new Set<string>();
  beforeEach(() => {
    localStorage.setItem('hq.lang', 'en');
    made = 0;
    revoked.clear();
    URL.createObjectURL = vi.fn(() => `blob:test-${++made}`);
    URL.revokeObjectURL = vi.fn((url: string) => void revoked.add(url));
  });

  it('never shows an object URL that was already revoked (StrictMode runs the cleanup once on mount)', async () => {
    const storage = new SlowFirstRead({ 'projects/a/studio/assets/chart.png': new Uint8Array([137, 80, 78, 71]) as never });
    const { container } = render(
      <StrictMode>
        <StorageProvider storage={storage}>
          <Preview source="![Chart](../assets/chart.png)" docPath="projects/a/studio/context/doc.md" onToggleTask={() => {}} minHeight={100} />
        </StorageProvider>
      </StrictMode>,
    );
    await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toMatch(/^blob:test-/));
    await new Promise((r) => setTimeout(r, 60)); // let the slow first load finish too
    const src = container.querySelector('img')!.getAttribute('src')!;
    expect(revoked.has(src)).toBe(false);
  });
});
