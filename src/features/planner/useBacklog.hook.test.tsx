import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Milestone, Project } from '../../data';
import { StorageProvider } from '../../storage';
import { MemoryStorage } from '../../storage/memory';
import { cardMilestones, plannedKey, useBacklog } from './useBacklog';

const app = (milestones?: Milestone[]): Project => ({
  slug: 'app',
  meta: { schema: 1, name: 'App', type: 'mobile-app', status: 'building', ...(milestones ? { milestones } : {}) },
});
const other: Project = { slug: 'other', meta: { schema: 1, name: 'Other', type: 'saas', status: 'building' } };

function setup(files: Record<string, string>) {
  const storage = new MemoryStorage(files);
  const reads: string[] = [];
  const readText = storage.readText.bind(storage);
  storage.readText = (path: string) => {
    reads.push(path);
    return readText(path);
  };
  const wrapper = ({ children }: { children: ReactNode }) => <StorageProvider storage={storage}>{children}</StorageProvider>;
  return { storage, reads, wrapper };
}

describe('useBacklog', () => {
  it('follows milestone changes of the current projects, without a storage change and with the same slugs', async () => {
    const { wrapper } = setup({ 'projects/app/roadmap.md': '## Now\n- [ ] Landing @v2\n- [x] Done @v2\n' });
    const { result, rerender } = renderHook(({ projects }) => useBacklog(projects), {
      wrapper,
      initialProps: { projects: [app()] },
    });
    await waitFor(() => expect(result.current.backlog[0]?.cards).toEqual([{ title: 'Landing @v2', milestone: null }]));

    // project.json gained the milestone (useProjects delivers new objects; the roadmap file is unchanged).
    rerender({ projects: [app([{ id: 'v2', name: 'v2.0' }])] });
    expect(result.current.backlog[0].cards).toEqual([{ title: 'Landing', milestone: 'v2' }]);
    expect(cardMilestones(result.current.backlog).get(plannedKey('app', 'Done'))?.name).toBe('v2.0');

    // Renamed: the chip name follows.
    rerender({ projects: [app([{ id: 'v2', name: 'Version 2' }])] });
    expect(cardMilestones(result.current.backlog).get(plannedKey('app', 'Landing'))?.name).toBe('Version 2');
  });

  it('reads only the roadmaps of the requested slugs, and none for an empty list', async () => {
    const { reads, wrapper } = setup({
      'projects/app/roadmap.md': '## Now\n- [ ] A\n',
      'projects/other/roadmap.md': '## Now\n- [ ] B\n',
    });
    const { result, rerender } = renderHook(({ only }) => useBacklog([app(), other], only), {
      wrapper,
      initialProps: { only: new Set<string>() as ReadonlySet<string> },
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.backlog).toEqual([]);
    expect(reads).toEqual([]);

    rerender({ only: new Set(['other']) });
    await waitFor(() => expect(result.current.backlog.map((b) => b.project.slug)).toEqual(['other']));
    expect(reads).toEqual(['projects/other/roadmap.md']);
  });
});
