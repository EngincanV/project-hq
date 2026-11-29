import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CurrentProjectProvider } from '../../app/ProjectLayout';
import type { Project } from '../../data';
import { setLang } from '../../i18n';
import { StorageProvider } from '../../storage';
import { MemoryStorage } from '../../storage/memory';
import { ToastProvider } from '../../ui';
import { RoadmapTab } from './RoadmapTab';

// Monday 2026-11-23; the plan of October, November and December is read.
const NOW = new Date(2026, 10, 23, 10, 0);

const project: Project = {
  slug: 'app',
  meta: { schema: 1, name: 'App', type: 'mobile-app', status: 'building', milestones: [{ id: 'v1', name: 'v1.0' }] },
};

const ROADMAP = `# Roadmap

## Now
- [ ] Today task @v1
- [ ] Tomorrow task
- [ ] Later task
- [ ] Late task
- [ ] Finished plan
- [ ] Not planned
- [x] Done card
`;

const PLAN_NOV = `# 2026-11

## 2026-11-20
- [ ] Late task #app
- [x] Finished plan #app

## 2026-11-23
- [ ] Today task #app
- [ ] Not planned #other

## 2026-11-24
- [ ] Tomorrow task #app
- [ ] Today task #app

## 2026-11-26
- [x] Finished plan #app
- [ ] Not planned
`;

const PLAN_DEC = `## 2026-12-03\n- [ ] Later task #app\n- [ ] Today task #app\n- [ ] Done card #app\n`;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  setLang('en');
});

afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  const storage = new MemoryStorage({
    'projects/app/roadmap.md': ROADMAP,
    'plan/2026-11.md': PLAN_NOV,
    'plan/2026-12.md': PLAN_DEC,
  });
  render(
    <StorageProvider storage={storage}>
      <ToastProvider>
        <MemoryRouter>
          <CurrentProjectProvider value={project}>
            <RoadmapTab />
          </CurrentProjectProvider>
        </MemoryRouter>
      </ToastProvider>
    </StorageProvider>,
  );
}

describe('RoadmapTab planned chips', () => {
  it('shows the nearest planned day as a link to the planner, with +N and an overdue state', async () => {
    setup();
    const now = await screen.findByRole('region', { name: 'Now' });

    const today = await within(now).findByRole('link', { name: 'Planned: Today, and 2 more days. Open in the planner' });
    expect(today).toHaveAttribute('href', '/plan/2026-11-23');
    expect(today).toHaveTextContent('Today+2');

    const tomorrow = within(now).getByRole('link', { name: 'Planned: Tomorrow. Open in the planner' });
    expect(tomorrow).toHaveAttribute('href', '/plan/2026-11-24');

    const later = within(now).getAllByRole('link', { name: 'Planned: Dec 3. Open in the planner' })[0];
    expect(within(later.closest('li')!).getByRole('checkbox', { name: 'Mark "Later task" done' })).toBeInTheDocument();
    expect(later).toHaveAttribute('href', '/plan/2026-12-03');

    const late = within(now).getByRole('link', { name: 'Planned: Nov 20 (a past day, not done). Open in the planner' });
    expect(late).toHaveAttribute('href', '/plan/2026-11-20');
    expect(late.className).toMatch(/planChipOverdue/);
    expect(today.className).not.toMatch(/planChipOverdue/);

    // The chip sits on the card it belongs to.
    expect(within(today.closest('li')!).getByRole('checkbox', { name: 'Mark "Today task" done' })).toBeInTheDocument();
    expect(within(late.closest('li')!).getByRole('checkbox', { name: 'Mark "Late task" done' })).toBeInTheDocument();
  });

  it('shows nothing for cards without open plan items of this project', async () => {
    setup();
    const now = await screen.findByRole('region', { name: 'Now' });
    await within(now).findAllByRole('link');
    const cardOf = (title: string) => within(now).getByRole('checkbox', { name: `Mark "${title}" done` }).closest('li')!;
    expect(within(cardOf('Finished plan')).queryByRole('link')).not.toBeInTheDocument();
    expect(within(cardOf('Not planned')).queryByRole('link')).not.toBeInTheDocument();
    // A done card with an open plan item still shows when it is planned.
    expect(within(cardOf('Done card')).getByRole('link', { name: 'Planned: Dec 3. Open in the planner' })).toBeInTheDocument();
    expect(within(now).getAllByRole('link')).toHaveLength(5);
  });
});
