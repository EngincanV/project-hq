import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CurrentProjectProvider } from '../../app/ProjectLayout';
import { useProject } from '../../data';
import { StorageProvider } from '../../storage';
import { MemoryStorage } from '../../storage/memory';
import { ToastProvider } from '../../ui';
import { todayDate } from '../project-shared/milestones';
import { RoadmapTab } from './RoadmapTab';

const PATH = 'projects/app/roadmap.md';
const META = 'projects/app/project.json';
const ROADMAP = `# Roadmap

## Now
- [ ] Daily challenge @v1.5
  One level per day.
- [x] Haptics @v1.5
- [ ] Ask @alice

## Next
- [ ] Store images @v2
- [ ] Tablet layout
`;

const MILESTONES = [
  { id: 'v1.4', name: 'v1.4', released: '2026-10-01' },
  { id: 'v1.5', name: 'v1.5', due: '2099-12-15' },
  { id: 'v2', name: 'v2.0' },
];

const projectJson = (milestones?: unknown[]) =>
  JSON.stringify({ schema: 1, name: 'App', type: 'mobile-app', status: 'building', futureKey: 1, ...(milestones && { milestones }) });

/** Like ProjectLayout: the current project is re-read after every storage change. */
function LiveProject({ children }: { children: ReactNode }) {
  const { project } = useProject('app');
  return project ? <CurrentProjectProvider value={project}>{children}</CurrentProjectProvider> : null;
}

function setup(roadmap = ROADMAP, milestones: unknown[] | null = MILESTONES) {
  const storage = new MemoryStorage({ [PATH]: roadmap, [META]: projectJson(milestones ?? undefined) });
  render(
    <StorageProvider storage={storage}>
      <ToastProvider>
        <LiveProject>
          <RoadmapTab />
        </LiveProject>
      </ToastProvider>
    </StorageProvider>,
  );
  return { storage, user: userEvent.setup() };
}

const column = (name: string) => screen.getByRole('region', { name });
const strip = () => screen.getByRole('region', { name: 'Milestones' });
const fileText = async (storage: MemoryStorage, expected: string) =>
  waitFor(async () => expect(await storage.readText(PATH)).toBe(expected));
const storedMilestones = async (storage: MemoryStorage) =>
  (JSON.parse((await storage.readText(META)) ?? '{}') as { milestones?: unknown }).milestones;

describe('RoadmapTab milestones', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('hq.lang', 'en');
  });

  it('shows cards without their tag, with a milestone chip, and the milestone strip', async () => {
    setup();
    const now = await screen.findByRole('region', { name: 'Now' });
    const daily = within(now).getByRole('button', { name: /^Daily challenge/ });
    expect(daily).toHaveTextContent('Milestone: v1.5');
    expect(daily).not.toHaveTextContent('@v1.5');
    expect(within(now).getByRole('checkbox', { name: 'Mark "Daily challenge" done' })).toBeInTheDocument();
    expect(within(now).getByRole('button', { name: 'Move card "Haptics"' })).toBeInTheDocument();
    // An unknown @word is part of the title, no chip.
    expect(within(now).getByRole('button', { name: /^Ask @alice/ })).not.toHaveTextContent('Milestone');

    const v15 = within(strip()).getByRole('button', { name: /^v1\.5/ });
    expect(v15).toHaveTextContent('1/2 · 50%');
    expect(v15).toHaveTextContent(/Due/);
    expect(within(strip()).getByRole('button', { name: /^v1\.4/ })).toHaveTextContent(/Released/);
    expect(within(strip()).getByRole('progressbar', { name: 'v2.0 progress' })).toHaveAttribute('aria-valuenow', '0');
  });

  it('shows the milestone chip on a row below the title, not inside the title button', async () => {
    setup();
    const now = await screen.findByRole('region', { name: 'Now' });
    const daily = within(now).getByRole('button', { name: /^Daily challenge/ });
    const chip = within(now).getAllByTitle('Milestone: v1.5')[0];
    expect(chip).toHaveTextContent('v1.5');
    expect(daily).not.toContainElement(chip);
    expect(daily.closest('li')).toContainElement(chip);
    // A card with neither a milestone nor a plan has no meta row.
    const ask = within(now).getByRole('button', { name: /^Ask @alice/ }).closest('li')!;
    expect(ask.children).toHaveLength(3);
  });

  it('filters the board by milestone and clears the filter', async () => {
    const { user } = setup();
    await screen.findByRole('region', { name: 'Now' });
    const v15 = within(strip()).getByRole('button', { name: /^v1\.5/ });
    await user.click(v15);
    expect(v15).toHaveAttribute('aria-pressed', 'true');
    expect(within(column('Now')).queryByText('Ask @alice')).not.toBeInTheDocument();
    expect(within(column('Next')).queryByText('Tablet layout')).not.toBeInTheDocument();
    expect(within(column('Now')).getByText('Daily challenge')).toBeInTheDocument();
    expect(within(column('Now')).getByText('1 of 2 cards done')).toBeInTheDocument();

    await user.click(within(strip()).getByRole('button', { name: 'All cards' }));
    expect(within(column('Now')).getByText('Ask @alice')).toBeInTheDocument();
    expect(v15).toHaveAttribute('aria-pressed', 'false');

    // Clicking the tile again also toggles the filter off.
    await user.click(v15);
    await user.click(v15);
    expect(within(column('Next')).getByText('Tablet layout')).toBeInTheDocument();
  });

  it('gives a card added under a filter that milestone', async () => {
    const { storage, user } = setup();
    await screen.findByRole('region', { name: 'Now' });
    await user.click(within(strip()).getByRole('button', { name: /^v2\.0/ }));
    await user.type(screen.getByRole('textbox', { name: 'Add a card to "Next"' }), 'Landscape mode{Enter}');
    await fileText(storage, ROADMAP.replace('- [ ] Tablet layout\n', '- [ ] Tablet layout\n- [ ] Landscape mode @v2\n'));
    expect(within(column('Next')).getByText('Landscape mode')).toBeInTheDocument();
  });

  it('assigns, changes and clears a milestone in the card editor', async () => {
    const { storage, user } = setup();
    await user.click(await screen.findByRole('button', { name: /^Ask @alice/ }));
    let dialog = screen.getByRole('dialog', { name: 'Edit card' });
    expect(within(dialog).getByRole('textbox', { name: 'Title' })).toHaveValue('Ask @alice');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Milestone' }), 'v1.5');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await fileText(storage, ROADMAP.replace('- [ ] Ask @alice', '- [ ] Ask @alice @v1.5'));

    await user.click(await screen.findByRole('button', { name: /^Daily challenge/ }));
    dialog = screen.getByRole('dialog', { name: 'Edit card' });
    expect(within(dialog).getByRole('textbox', { name: 'Title' })).toHaveValue('Daily challenge');
    expect(within(dialog).getByRole('combobox', { name: 'Milestone' })).toHaveValue('v1.5');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Milestone' }), 'None');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await fileText(
      storage,
      ROADMAP.replace('- [ ] Ask @alice', '- [ ] Ask @alice @v1.5').replace('Daily challenge @v1.5', 'Daily challenge'),
    );
  });

  it('rejects a title that ends with a milestone tag instead of re-tagging the card', async () => {
    const { storage, user } = setup(ROADMAP.replace('- [ ] Ask @alice', '- [ ] Port to @v2 @v1.5'));
    await user.click(await screen.findByRole('button', { name: /^Port to @v2/ }));
    const dialog = screen.getByRole('dialog', { name: 'Edit card' });
    expect(within(dialog).getByRole('textbox', { name: 'Title' })).toHaveValue('Port to @v2');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Milestone' }), 'None');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(dialog).getByText(/ends with the milestone tag @v2/)).toBeInTheDocument();
    expect(await storage.readText(PATH)).toBe(ROADMAP.replace('- [ ] Ask @alice', '- [ ] Port to @v2 @v1.5'));
  });

  it('keeps a typed tag under a filter instead of adding a second one', async () => {
    const { storage, user } = setup();
    await screen.findByRole('region', { name: 'Now' });
    await user.click(within(strip()).getByRole('button', { name: /^v2\.0/ }));
    await user.type(screen.getByRole('textbox', { name: 'Add a card to "Next"' }), 'Retina art @v1.5{Enter}');
    await fileText(storage, ROADMAP.replace('- [ ] Tablet layout\n', '- [ ] Tablet layout\n- [ ] Retina art @v1.5\n'));
  });

  it('removes the milestone first and keeps it removed when stripping the tags fails', async () => {
    const { storage, user } = setup();
    const write = storage.writeText.bind(storage);
    storage.writeText = (path, text, opts) =>
      path === PATH ? Promise.reject(new Error('disk full')) : write(path, text, opts);
    await screen.findByRole('region', { name: 'Now' });
    await user.click(within(strip()).getByRole('button', { name: 'Manage milestones' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete milestone "v1.5"' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Delete milestone?' })).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Could not save; the last change was undone.')).toBeInTheDocument();
    await waitFor(async () => expect(await storedMilestones(storage)).toEqual([MILESTONES[0], MILESTONES[2]]));
    expect(await storage.readText(PATH)).toBe(ROADMAP);
  });

  it('shows the title without the tag in the move dialog and keeps toggling working', async () => {
    const { storage, user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Move card "Daily challenge"' }));
    const dialog = screen.getByRole('dialog', { name: 'Move card' });
    expect(within(dialog).getByText('Daily challenge')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('checkbox', { name: 'Mark "Daily challenge" done' }));
    await fileText(storage, ROADMAP.replace('- [ ] Daily challenge @v1.5', '- [x] Daily challenge @v1.5'));
  });

  it('deletes a milestone after confirmation and removes its tag from every card', async () => {
    const { storage, user } = setup();
    await screen.findByRole('region', { name: 'Now' });
    await user.click(within(strip()).getByRole('button', { name: 'Manage milestones' }));
    const dialog = screen.getByRole('dialog', { name: 'Milestones' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete milestone "v1.5"' }));
    const confirm = screen.getByRole('dialog', { name: 'Delete milestone?' });
    expect(confirm).toHaveTextContent('its tag removed from 2 cards');
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await fileText(storage, ROADMAP.replace('Daily challenge @v1.5', 'Daily challenge').replace('Haptics @v1.5', 'Haptics'));
    await waitFor(async () => expect(await storedMilestones(storage)).toEqual([MILESTONES[0], MILESTONES[2]]));
    expect(JSON.parse((await storage.readText(META))!)).toHaveProperty('futureKey', 1);
    expect(await screen.findByRole('dialog', { name: 'Milestones' })).toBeInTheDocument();
  });

  it('adds, edits, releases and reopens milestones in the dialog', async () => {
    const { storage, user } = setup(ROADMAP, null);
    await screen.findByRole('region', { name: 'Now' });
    // No milestones: no strip, only a discreet entry point.
    expect(screen.queryByRole('region', { name: 'Milestones' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add milestone' }));
    const dialog = screen.getByRole('dialog', { name: 'Milestones' });
    expect(within(dialog).getByText(/No milestones yet/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(within(dialog).getByText('A name is required.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Public beta');
    await user.type(within(dialog).getByLabelText('Due date (optional)'), '2099-03-01');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(async () =>
      expect(await storedMilestones(storage)).toEqual([{ id: 'public-beta', name: 'Public beta', due: '2099-03-01' }]),
    );
    expect(await within(dialog).findByText('@public-beta')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('');
    expect(await screen.findByRole('region', { name: 'Milestones' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Edit milestone "Public beta"' }));
    const name = within(dialog).getAllByRole('textbox', { name: 'Name' })[0];
    expect(name).toHaveValue('Public beta');
    await user.clear(name);
    await user.type(name, 'Open beta');
    await user.clear(within(dialog).getAllByLabelText('Due date (optional)')[0]);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await storedMilestones(storage)).toEqual([{ id: 'public-beta', name: 'Open beta' }]));

    await user.click(await within(dialog).findByRole('button', { name: 'Mark "Open beta" released' }));
    await waitFor(async () =>
      expect(await storedMilestones(storage)).toEqual([{ id: 'public-beta', name: 'Open beta', released: todayDate() }]),
    );
    await user.click(await within(dialog).findByRole('button', { name: 'Reopen "Open beta"' }));
    await waitFor(async () => expect(await storedMilestones(storage)).toEqual([{ id: 'public-beta', name: 'Open beta' }]));
  });
});
