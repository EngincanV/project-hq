import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { Project } from '../../data';
import { setLang } from '../../i18n';
import { StorageProvider } from '../../storage';
import { MemoryStorage } from '../../storage/memory';
import { ToastProvider } from '../../ui';
import { meta, renderAt } from '../project-shared/testUtils';
import { TodayBlock } from './TodayBlock';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 23, 23, 30));
});

afterEach(() => {
  vi.useRealTimers();
});

const PROJECTS = {
  'projects/kp/project.json': meta({ name: 'Pebble Quest', emoji: '🎮' }),
  'projects/dl/project.json': meta({ name: 'Ledgerbird' }),
};

describe('Dashboard Today block', () => {
  it("shows today's items grouped by project with working checkboxes and a planner link", async () => {
    const user = userEvent.setup();
    const { storage } = renderAt('/', {
      ...PROJECTS,
      'plan/2026-11.md': '## 2026-11-22\n- [ ] Yesterday\n\n## 2026-11-23\n- [ ] Taxes\n- [ ] Store art #kp\n- [x] #dl\n',
    });
    const block = await screen.findByRole('region', { name: 'Today' });
    expect(await within(block).findByText('Store art')).toBeInTheDocument();
    expect(within(block).queryByText('Yesterday')).not.toBeInTheDocument();
    const text = block.textContent ?? '';
    expect(text.indexOf('Pebble Quest')).toBeLessThan(text.indexOf('Store art'));
    expect(text.indexOf('Ledgerbird')).toBeLessThan(text.indexOf('Taxes'));
    expect(within(block).getByRole('checkbox', { name: 'Mark “Work on Ledgerbird” done' })).toBeChecked();
    expect(within(block).getByRole('link', { name: 'Open planner' })).toHaveAttribute('href', '/plan');

    await user.click(within(block).getByRole('checkbox', { name: 'Mark “Taxes” done' }));
    await waitFor(async () =>
      expect(await storage.readText('plan/2026-11.md')).toBe(
        '## 2026-11-22\n- [ ] Yesterday\n\n## 2026-11-23\n- [x] Taxes\n- [ ] Store art #kp\n- [x] #dl\n',
      ),
    );
  });

  it('shows the milestone of the roadmap card an item stands for', async () => {
    renderAt('/', {
      ...PROJECTS,
      'projects/kp/project.json': meta({ name: 'Pebble Quest', emoji: '🎮', milestones: [{ id: 'v2', name: 'v2.0' }] }),
      'projects/kp/roadmap.md': '# Roadmap\n\n## Now\n- [ ] Store art @v2\n',
      'plan/2026-11.md': '## 2026-11-23\n- [ ] Store art #kp\n- [ ] Taxes\n',
    });
    const block = await screen.findByRole('region', { name: 'Today' });
    expect(await within(block).findByRole('button', { name: 'Store art Milestone: v2.0' })).toBeInTheDocument();
    expect(within(block).getByRole('button', { name: 'Taxes' })).toBeInTheDocument();
  });

  it('shows a one-line hint when nothing is planned', async () => {
    renderAt('/', PROJECTS);
    const block = await screen.findByRole('region', { name: 'Today' });
    expect(await within(block).findByText('Nothing planned for today.')).toBeInTheDocument();
  });

  describe('roadmap reads', () => {
    const proj = (slug: string, name: string, extra: Partial<Project['meta']> = {}): Project => ({
      slug,
      meta: { schema: 1, name, type: 'mobile-app', status: 'building', ...extra },
    });
    const projects = [proj('kp', 'Pebble Quest', { milestones: [{ id: 'v2', name: 'v2.0' }] }), proj('dl', 'Ledgerbird'), proj('x', 'X')];

    function renderBlock(plan: string) {
      setLang('en');
      const storage = new MemoryStorage({
        'projects/kp/roadmap.md': '## Now\n- [ ] Store art @v2\n',
        'projects/dl/roadmap.md': '## Now\n- [ ] Landing\n',
        'projects/x/roadmap.md': '## Now\n- [ ] Other\n',
        'plan/2026-11.md': plan,
      });
      const reads: string[] = [];
      const readText = storage.readText.bind(storage);
      storage.readText = (path: string) => {
        reads.push(path);
        return readText(path);
      };
      render(
        <StorageProvider storage={storage}>
          <ToastProvider>
            <MemoryRouter>
              <TodayBlock projects={projects} />
            </MemoryRouter>
          </ToastProvider>
        </StorageProvider>,
      );
      return reads;
    }

    const roadmapReads = (reads: string[]) => reads.filter((p) => p.endsWith('roadmap.md'));

    it('reads no roadmap when today has no titled items of a project', async () => {
      const reads = renderBlock('## 2026-11-22\n- [ ] Store art #kp\n\n## 2026-11-23\n- [ ] Taxes\n- [ ] #dl\n');
      const block = await screen.findByRole('region', { name: 'Today' });
      expect(await within(block).findByText('Taxes')).toBeInTheDocument();
      await new Promise((r) => setTimeout(r, 20));
      expect(roadmapReads(reads)).toEqual([]);
    });

    it("reads only the roadmaps of today's projects and still shows the chip", async () => {
      const reads = renderBlock('## 2026-11-23\n- [ ] Store art #kp\n- [ ] Taxes\n- [ ] #dl\n');
      const block = await screen.findByRole('region', { name: 'Today' });
      expect(await within(block).findByRole('button', { name: 'Store art Milestone: v2.0' })).toBeInTheDocument();
      expect([...new Set(roadmapReads(reads))]).toEqual(['projects/kp/roadmap.md']);
    });
  });
});
