import { render, screen } from '@testing-library/react';
import { setLang } from '../../i18n';
import { StorageProvider } from '../../storage';
import { MemoryStorage } from '../../storage/memory';
import { RoadmapProgressBar } from './RoadmapProgressBar';
import { meta } from './testUtils';

const ROADMAP = '## Now\n- [x] a @v1.5\n- [ ] b @v1.5\n- [x] c @v1.5\n- [ ] d\n- [x] e @v1.4\n';

function renderBar(files: Record<string, string>, props: Partial<Parameters<typeof RoadmapProgressBar>[0]> = {}) {
  setLang('en');
  render(
    <StorageProvider storage={new MemoryStorage(files)}>
      <RoadmapProgressBar slug="game" {...props} />
    </StorageProvider>,
  );
}

describe('RoadmapProgressBar', () => {
  it('shows the roadmap-wide count when there is no active milestone', async () => {
    renderBar({
      'projects/game/project.json': meta({ milestones: [{ id: 'v1.4', name: 'v1.4', released: '2026-10-01' }] }),
      'projects/game/roadmap.md': ROADMAP,
    });
    expect(await screen.findByText('Roadmap: 3/5 done')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60');
  });

  it("shows the active milestone's progress, read from project.json", async () => {
    renderBar({
      'projects/game/project.json': meta({
        milestones: [
          { id: 'v1.4', name: 'v1.4', released: '2026-10-01' },
          { id: 'v2', name: 'v2.0' },
          { id: 'v1.5', name: 'v1.5', due: '2026-12-15' },
        ],
      }),
      'projects/game/roadmap.md': ROADMAP,
    });
    expect(await screen.findByText('v1.5: 2/3 done · 67%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'v1.5: 2/3 done · 67%' })).toHaveAttribute('aria-valuenow', '67');
  });

  it('uses milestones passed as a prop, and [] means roadmap-wide', async () => {
    const files = { 'projects/game/project.json': meta(), 'projects/game/roadmap.md': ROADMAP };
    renderBar(files, { milestones: [{ id: 'v1.4', name: 'v1.4' }] });
    expect(await screen.findByText('v1.4: 1/1 done · 100%')).toBeInTheDocument();
  });

  it('says so when the active milestone has no cards yet', async () => {
    renderBar(
      { 'projects/game/roadmap.md': ROADMAP },
      { milestones: [{ id: 'v3', name: 'v3' }] },
    );
    expect(await screen.findByText('v3: no cards yet')).toBeInTheDocument();
  });
});
