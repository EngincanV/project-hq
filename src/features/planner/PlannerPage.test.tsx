import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setLang } from '../../i18n';
import { StorageProvider } from '../../storage';
import { MemoryStorage } from '../../storage/memory';
import { ToastProvider } from '../../ui';
import { PlannerPage } from './PlannerPage';

// Monday 2026-11-23. The test browser is en-US, so weeks start on Sunday (Nov 22 – 28).
const NOW = new Date(2026, 10, 23, 10, 0);
const MON = 'Monday, November 23, 2026';
const TUE = 'Tuesday, November 24, 2026';

const project = (name: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ schema: 1, name, type: 'mobile-app', status: 'building', ...extra });

const PROJECTS = {
  'projects/kp/project.json': project('Pebble Quest', { emoji: '🎮', color: '#0ea5e9' }),
  'projects/dl/project.json': project('Ledgerbird'),
  'projects/old/project.json': project('Old', { status: 'archived' }),
  'projects/kp/roadmap.md': '# Roadmap\n\n## Now\n- [ ] Store art\n- [x] Shipped\n- [ ] Icons\n',
  'projects/dl/roadmap.md': '# Roadmap\n\n## Now\n- [ ] Landing\n',
  'projects/old/roadmap.md': '# Roadmap\n\n## Now\n- [ ] Hidden\n',
};

function renderPlanner(files: Record<string, string> = {}, path = '/plan') {
  setLang('en');
  const storage = new MemoryStorage({ ...PROJECTS, ...files });
  render(
    <StorageProvider storage={storage}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/plan" element={<PlannerPage />} />
            <Route path="/plan/:date" element={<PlannerPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </StorageProvider>,
  );
  return { storage, user: userEvent.setup() };
}

const day = (name: string) => screen.findByRole('region', { name });
const read = (storage: MemoryStorage, month = '2026-11') => storage.readText(`plan/${month}.md`);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PlannerPage week view', () => {
  it('shows the week with today marked and items grouped by project, general last', async () => {
    renderPlanner({
      'plan/2026-11.md':
        '# 2026-11\n\n## 2026-11-23\n- [ ] Taxes\n- [ ] Store art #kp\n- [ ] Landing #dl\n- [ ] #kp\n- [ ] Read #book\n',
    });
    const monday = await day(MON);
    expect(await screen.findByText('Nov 22 – 28, 2026')).toBeInTheDocument();
    expect(within(monday).getByRole('button', { name: `Open ${MON}` })).toHaveAttribute('aria-current', 'date');
    expect(screen.getAllByRole('region')).toHaveLength(7);

    const text = monday.textContent ?? '';
    const order = ['Pebble Quest', 'Store art', 'Ledgerbird', 'Landing', 'General', 'Taxes'].map((s) => text.indexOf(s));
    expect(order.every((pos, i) => pos >= 0 && (i === 0 || pos > order[i - 1]))).toBe(true);
    // The tagless "work on" item stands for its project; an unknown #tag stays in the title.
    expect(within(monday).getByRole('checkbox', { name: 'Mark “Work on Pebble Quest” done' })).toBeInTheDocument();
    expect(within(monday).queryByText('Read #book')).not.toBeInTheDocument(); // 5th item: behind "… +1"
    expect(within(monday).getByRole('button', { name: `1 more on ${MON}, open the day` })).toHaveTextContent('… +1');
  });

  it('caps a day at four items and opens the rest in the day detail', async () => {
    const lines = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => `- [ ] ${x}`).join('\n');
    const { user } = renderPlanner({ 'plan/2026-11.md': `## 2026-11-24\n${lines}\n` });
    const tuesday = await day(TUE);
    expect(within(tuesday).getAllByRole('checkbox')).toHaveLength(4);
    await user.click(within(tuesday).getByRole('button', { name: `2 more on ${TUE}, open the day` }));
    const dialog = await screen.findByRole('dialog', { name: TUE });
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(6);
    expect(within(dialog).getByRole('button', { name: 'Delete “f”' })).toBeInTheDocument();
  });

  it('quick add writes the Markdown, keeps focus, takes a project and clears on Esc', async () => {
    const { storage, user } = renderPlanner();
    const tuesday = await day(TUE);
    // The title field is a combobox now (it suggests open roadmap cards); free text works as before.
    const input = within(tuesday).getByRole('combobox', { name: `Add an item to ${TUE}` });

    await user.type(input, 'Write docs{Enter}');
    await waitFor(async () => expect(await read(storage)).toBe('# 2026-11\n\n## 2026-11-24\n- [ ] Write docs\n'));
    expect(input).toHaveFocus();
    expect(input).toHaveValue('');

    await user.type(input, 'Icons');
    await user.selectOptions(within(tuesday).getByRole('combobox', { name: `Project of the item to add to ${TUE}` }), 'kp');
    await user.click(input);
    await user.keyboard('{Enter}');
    await user.type(input, 'Fix #dl{Enter}');
    await waitFor(async () =>
      expect(await read(storage)).toBe('# 2026-11\n\n## 2026-11-24\n- [ ] Write docs\n- [ ] Icons #kp\n- [ ] Fix #dl\n'),
    );

    await user.type(input, 'never mind{Escape}');
    expect(input).toHaveValue('');
  });

  it('toggles an item', async () => {
    const { storage, user } = renderPlanner({ 'plan/2026-11.md': '## 2026-11-23\n- [ ] Taxes\n' });
    await user.click(within(await day(MON)).getByRole('checkbox', { name: 'Mark “Taxes” done' }));
    await waitFor(async () => expect(await read(storage)).toBe('## 2026-11-23\n- [x] Taxes\n'));
  });

  it('moves an item with the Move action, inside the month and across months', async () => {
    const { storage, user } = renderPlanner({ 'plan/2026-11.md': '# 2026-11\n\n## 2026-11-23\n- [ ] Taxes\n- [ ] Store art #kp\n' });
    const monday = await day(MON);
    await user.click(within(monday).getByRole('button', { name: 'Move “Taxes”' }));
    let dialog = await screen.findByRole('dialog', { name: 'Move item' });
    await user.click(within(dialog).getByRole('button', { name: `Tomorrow: ${TUE}` }));
    await waitFor(async () =>
      expect(await read(storage)).toBe('# 2026-11\n\n## 2026-11-23\n- [ ] Store art #kp\n\n## 2026-11-24\n- [ ] Taxes\n'),
    );

    await user.click(within(await day(MON)).getByRole('button', { name: 'Move “Store art”' }));
    dialog = await screen.findByRole('dialog', { name: 'Move item' });
    const picker = within(dialog).getByLabelText('Pick a date');
    await user.clear(picker);
    await user.type(picker, '2026-12-01');
    await user.click(within(dialog).getByRole('button', { name: 'Move to this day' }));
    await waitFor(async () => expect(await read(storage, '2026-12')).toBe('# 2026-12\n\n## 2026-12-01\n- [ ] Store art #kp\n'));
    expect(await read(storage)).toBe('# 2026-11\n\n## 2026-11-24\n- [ ] Taxes\n');
  });

  it('reorders inside a day with the Move action', async () => {
    const { storage, user } = renderPlanner({ 'plan/2026-11.md': '## 2026-11-23\n- [ ] a\n- [ ] b\n' });
    await user.click(within(await day(MON)).getByRole('button', { name: 'Move “a”' }));
    const dialog = await screen.findByRole('dialog', { name: 'Move item' });
    await user.click(within(dialog).getByRole('button', { name: 'Down' }));
    await waitFor(async () => expect(await read(storage)).toBe('## 2026-11-23\n- [ ] b\n- [ ] a\n'));
    expect(await within(dialog).findByText('2 of 2 on Mon, Nov 23')).toBeInTheDocument();
  });

  it('edits title, project and day', async () => {
    const { storage, user } = renderPlanner({ 'plan/2026-11.md': '## 2026-11-23\n- [ ] Taxes\n' });
    await user.click(within(await day(MON)).getByRole('button', { name: 'Taxes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit item' });
    await user.clear(within(dialog).getByLabelText('Title'));
    await user.selectOptions(within(dialog).getByLabelText('Project'), 'dl');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await read(storage)).toBe('## 2026-11-23\n- [ ] #dl\n'));
    expect(within(await day(MON)).getByRole('checkbox', { name: 'Mark “Work on Ledgerbird” done' })).toBeInTheDocument();
  });

  it('opens on the day given in the URL', async () => {
    renderPlanner({}, '/plan/2027-01-01');
    expect(await screen.findByText('Dec 27, 2026 – Jan 2, 2027')).toBeInTheDocument();
    expect(await day('Friday, January 1, 2027')).toBeInTheDocument();
  });

  it('offers to move unfinished items of earlier days to today', async () => {
    const { storage, user } = renderPlanner({
      'plan/2026-11.md': '## 2026-11-20\n- [ ] Late #kp\n- [x] Done\n\n## 2026-11-23\n- [ ] Today\n',
    });
    expect(await screen.findByText('1 unfinished from earlier days')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move all to today' }));
    await waitFor(async () =>
      expect(await read(storage)).toBe('## 2026-11-20\n- [x] Done\n\n## 2026-11-23\n- [ ] Today\n- [ ] Late #kp\n'),
    );
    await waitFor(() => expect(screen.queryByText(/unfinished from earlier days/)).not.toBeInTheDocument());
  });
});

describe('PlannerPage backlog', () => {
  it('lists open roadmap cards of active projects and adds them to the selected day with +', async () => {
    const { storage, user } = renderPlanner();
    await user.click(await screen.findByRole('button', { name: 'Backlog (3)' }));
    const kp = await screen.findByRole('region', { name: 'Pebble Quest' });
    expect(within(kp).queryByText('Shipped')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Old' })).not.toBeInTheDocument();

    await user.click(within(kp).getByRole('button', { name: 'Add “Store art” to Mon, Nov 23' }));
    await waitFor(async () => expect(await read(storage)).toBe('# 2026-11\n\n## 2026-11-23\n- [ ] Store art #kp\n'));
    expect(await within(kp).findByText('· planned', { exact: false })).toBeInTheDocument();

    // Selecting another day changes where "+" adds; the project's own "+" adds "work on this project".
    await user.click(within(await day(TUE)).getByRole('button', { name: `Open ${TUE}` }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Done' }));
    await user.click(within(kp).getByRole('button', { name: 'Add “work on Pebble Quest” to Tue, Nov 24' }));
    await waitFor(async () =>
      expect(await read(storage)).toBe('# 2026-11\n\n## 2026-11-23\n- [ ] Store art #kp\n\n## 2026-11-24\n- [ ] #kp\n'),
    );
  });
});

describe('PlannerPage backlog with milestones', () => {
  it('shows and plans roadmap cards without their milestone tag', async () => {
    const { storage, user } = renderPlanner({
      'projects/dl/project.json': project('Ledgerbird', { milestones: [{ id: 'v1.0', name: 'v1.0' }] }),
      'projects/dl/roadmap.md': '# Roadmap\n\n## Now\n- [ ] Landing @v1.0\n- [ ] Ask @alice\n',
    });
    await user.click(await screen.findByRole('button', { name: 'Backlog (4)' }));
    const dl = await screen.findByRole('region', { name: 'Ledgerbird' });
    expect(within(dl).getByText('Landing')).toBeInTheDocument();
    expect(within(dl).getByText('Ask @alice')).toBeInTheDocument();
    await user.click(within(dl).getByRole('button', { name: 'Add “Landing” to Mon, Nov 23' }));
    await waitFor(async () => expect(await read(storage)).toBe('# 2026-11\n\n## 2026-11-23\n- [ ] Landing #dl\n'));
    expect(await within(dl).findByText('· planned', { exact: false })).toBeInTheDocument();
  });
});

describe('PlannerPage month view', () => {
  it('shows project chips with counts and opens a day', async () => {
    const { user } = renderPlanner({
      'plan/2026-11.md': '## 2026-11-23\n- [ ] a #kp\n- [ ] b #kp\n- [ ] c #dl\n- [ ] d\n- [x] e #x\n- [ ] f #old\n',
    });
    await user.click(await screen.findByRole('tab', { name: 'Month' }));
    expect(screen.getByText('November 2026')).toBeInTheDocument();
    const cell = screen.getByRole('button', { name: `${MON}, 6 items` });
    expect(cell).toHaveTextContent(/Pebble Quest\s*2/);
    expect(cell).toHaveTextContent(/Ledgerbird\s*1/);
    expect(cell).toHaveTextContent(/Old\s*1/);
    expect(cell).toHaveTextContent('+2'); // the two general items
    await user.click(cell);
    expect(await screen.findByRole('dialog', { name: MON })).toBeInTheDocument();
  });
});

describe('PlannerPage task picker', () => {
  const WITH_MILESTONES = {
    'projects/kp/project.json': project('Pebble Quest', {
      emoji: '🎮',
      color: '#0ea5e9',
      milestones: [{ id: 'v2', name: 'v2.0' }],
    }),
    'projects/kp/roadmap.md': '# Roadmap\n\n## Now\n- [ ] Store art @v2\n- [x] Shipped @v2\n- [ ] Icons\n',
  };

  it('quick add offers the open cards of every active project, grouped, and picking adds title + project', async () => {
    const { storage, user } = renderPlanner(WITH_MILESTONES);
    const input = within(await day(TUE)).getByRole('combobox', { name: `Add an item to ${TUE}` });
    await user.click(input);
    const list = await screen.findByRole('listbox', { name: `Add an item to ${TUE}` });
    const kp = within(list).getByRole('group', { name: '🎮 Pebble Quest' });
    expect(within(kp).getAllByRole('option').map((o) => o.textContent)).toEqual(['Store art Milestone: v2.0', 'Icons']);
    expect(within(list).getByRole('group', { name: 'Ledgerbird' })).toBeInTheDocument();
    expect(within(list).queryByRole('option', { name: /Shipped|Hidden/ })).not.toBeInTheDocument(); // done / archived

    await user.click(within(list).getByRole('option', { name: 'Landing' }));
    await waitFor(async () => expect(await read(storage)).toBe('# 2026-11\n\n## 2026-11-24\n- [ ] Landing #dl\n'));
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();

    // Keyboard: filter, ArrowDown, Enter adds the card right away.
    await user.type(input, 'ICO{ArrowDown}{Enter}');
    await waitFor(async () => expect(await read(storage)).toBe('# 2026-11\n\n## 2026-11-24\n- [ ] Landing #dl\n- [ ] Icons #kp\n'));
    expect(input).toHaveValue('');

    // Free text with no active option still adds the typed text.
    await user.type(input, 'Store{Enter}');
    await waitFor(async () =>
      expect(await read(storage)).toBe('# 2026-11\n\n## 2026-11-24\n- [ ] Landing #dl\n- [ ] Icons #kp\n- [ ] Store\n'),
    );
  });

  it('with a project chosen offers only its cards and marks the ones already planned', async () => {
    const { storage, user } = renderPlanner({ ...WITH_MILESTONES, 'plan/2026-11.md': '## 2026-11-23\n- [ ] Store art #kp\n' });
    await user.click(within(await day(TUE)).getByRole('button', { name: `Open ${TUE}` }));
    const dialog = await screen.findByRole('dialog', { name: TUE });
    await user.selectOptions(within(dialog).getByRole('combobox', { name: `Project of the item to add to ${TUE}` }), 'kp');
    const input = within(dialog).getByRole('combobox', { name: `Add an item to ${TUE}` });
    await user.click(input);
    const list = await screen.findByRole('listbox');
    expect(within(list).queryByRole('group')).not.toBeInTheDocument();
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual(['Store art Milestone: v2.0 · planned', 'Icons']);

    // Escape closes the suggestions first; the dialog stays open.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: TUE })).toBeInTheDocument();

    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(async () => expect(await read(storage)).toBe('## 2026-11-23\n- [ ] Store art #kp\n\n## 2026-11-24\n- [ ] Store art #kp\n'));
  });

  it('the item editor turns a "work on this project" item into one of its cards', async () => {
    const { storage, user } = renderPlanner({ ...WITH_MILESTONES, 'plan/2026-11.md': '## 2026-11-23\n- [ ] #kp\n' });
    await user.click(within(await day(MON)).getByRole('button', { name: 'Pebble Quest' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit item' });
    const title = within(dialog).getByRole('combobox', { name: 'Title' });
    // An empty title opens the project's cards right away.
    await waitFor(() => expect(title).toHaveAttribute('aria-expanded', 'true'));
    await user.click(screen.getByRole('option', { name: 'Icons' }));
    expect(title).toHaveValue('Icons');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await read(storage)).toBe('## 2026-11-23\n- [ ] Icons #kp\n'));
  });

  it('the item editor sets the project when a card is picked for a general item', async () => {
    const { storage, user } = renderPlanner({ 'plan/2026-11.md': '## 2026-11-23\n- [ ] Lan\n' });
    await user.click(within(await day(MON)).getByRole('button', { name: 'Lan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit item' });
    const title = within(dialog).getByRole('combobox', { name: 'Title' });
    await user.click(title);
    await user.keyboard('{ArrowDown}{Enter}');
    expect(title).toHaveValue('Landing');
    expect(within(dialog).getByLabelText('Project')).toHaveValue('dl');
    // Changing the project changes the suggestions.
    await user.selectOptions(within(dialog).getByLabelText('Project'), 'kp');
    await user.clear(title);
    expect(within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Store art', 'Icons']);
    await user.keyboard('{Escape}');
    await user.type(title, 'Landing');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await read(storage)).toBe('## 2026-11-23\n- [ ] Landing #kp\n'));
  });

  it('shows the milestone of the linked roadmap card on plan items (open or done card) and in the backlog', async () => {
    const { user } = renderPlanner({
      ...WITH_MILESTONES,
      'plan/2026-11.md': '## 2026-11-23\n- [ ] Store art #kp\n- [x] Shipped #kp\n- [ ] Icons #kp\n- [ ] Store art\n',
    });
    const monday = await day(MON);
    expect(await within(monday).findByRole('button', { name: 'Store art Milestone: v2.0' })).toBeInTheDocument();
    expect(within(monday).getByRole('button', { name: 'Shipped Milestone: v2.0' })).toBeInTheDocument();
    expect(within(monday).getByRole('button', { name: 'Icons' })).toBeInTheDocument();
    // Same title without the project: not linked.
    expect(within(monday).getByRole('button', { name: 'Store art' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Backlog (3)' }));
    const kp = await screen.findByRole('region', { name: 'Pebble Quest' });
    expect(within(kp).getByTitle('Milestone: v2.0')).toHaveTextContent('v2.0');
  });
});
