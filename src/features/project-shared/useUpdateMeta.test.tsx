import type { ReactNode } from 'react';
import { act, renderHook, screen } from '@testing-library/react';
import { setLang } from '../../i18n';
import { StorageProvider } from '../../storage';
import { MemoryStorage } from '../../storage/memory';
import { ToastProvider } from '../../ui';
import { meta, readMeta } from './testUtils';
import { useUpdateMeta } from './useUpdateMeta';

function setup(storage: MemoryStorage) {
  setLang('en');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <StorageProvider storage={storage}>
      <ToastProvider>{children}</ToastProvider>
    </StorageProvider>
  );
  return renderHook(() => useUpdateMeta('game'), { wrapper }).result;
}

describe('useUpdateMeta', () => {
  it('runs overlapping updates one after another, each on a fresh read', async () => {
    const storage = new MemoryStorage({
      'projects/game/project.json': meta({
        milestones: [
          { id: 'a', name: 'A' },
          { id: 'b', name: 'B' },
        ],
      }),
    });
    const update = setup(storage);
    const release = (id: string) => (m: Parameters<Parameters<typeof update.current>[0]>[0]) => ({
      ...m,
      milestones: m.milestones?.map((x) => (x.id === id ? { ...x, released: '2026-11-29' } : x)),
    });
    let results: boolean[] = [];
    await act(async () => {
      results = await Promise.all([update.current(release('a')), update.current(release('b'))]);
    });
    expect(results).toEqual([true, true]);
    expect((await readMeta(storage, 'game')).milestones).toEqual([
      { id: 'a', name: 'A', released: '2026-11-29' },
      { id: 'b', name: 'B', released: '2026-11-29' },
    ]);
  });

  it('does not let a failed update block the next one', async () => {
    const storage = new MemoryStorage({ 'projects/game/project.json': meta() });
    const update = setup(storage);
    let results: boolean[] = [];
    await act(async () => {
      results = await Promise.all([
        update.current(() => {
          throw new Error('boom');
        }),
        update.current((m) => ({ ...m, tagline: 'after' })),
      ]);
    });
    expect(results).toEqual([false, true]);
    expect(await screen.findByText('Could not save: boom')).toBeInTheDocument();
    expect((await readMeta(storage, 'game')).tagline).toBe('after');
  });
});
