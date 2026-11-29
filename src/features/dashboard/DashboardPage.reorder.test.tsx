import { act, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { meta, readMeta, renderAt } from '../project-shared/testUtils';

const files = () => ({
  'projects/alpha/project.json': meta({ name: 'Alpha', order: 1 }),
  'projects/beta/project.json': meta({ name: 'Beta', order: 2 }),
  'projects/gamma/project.json': meta({ name: 'Gamma', order: 3 }),
  'projects/old/project.json': meta({ name: 'Old', status: 'archived', order: 1 }),
});

/** Names of the active project cards, in rendered order. */
function cardNames(): string[] {
  const list = screen.getAllByRole('list').find((ul) => ul.querySelector('[data-sort-index], article'));
  return within(list!)
    .getAllByRole('heading', { level: 2 })
    .map((h) => h.textContent ?? '');
}

async function orders(storage: ReturnType<typeof renderAt>['storage'], ...slugs: string[]) {
  return Promise.all(slugs.map(async (slug) => (await readMeta(storage, slug)).order));
}

describe('DashboardPage reordering', () => {
  afterEach(() => vi.restoreAllMocks());

  it('moves a card with the arrow keys, keeps focus, announces and writes only changed orders', async () => {
    const user = userEvent.setup();
    const { storage } = renderAt('/', files());
    await screen.findByRole('heading', { name: 'Gamma' });
    const oldBefore = await storage.readText('projects/old/project.json');
    const write = vi.spyOn(storage, 'writeText');

    const handle = screen.getByRole('button', { name: 'Reorder Beta' });
    handle.focus();
    await user.keyboard('{ArrowLeft}');

    expect(cardNames()).toEqual(['Beta', 'Alpha', 'Gamma']);
    expect(screen.getByRole('button', { name: 'Reorder Beta' })).toHaveFocus();
    expect(screen.getByText('Beta moved to position 1 of 3')).toBeInTheDocument();

    await waitFor(async () => expect(await orders(storage, 'alpha', 'beta', 'gamma')).toEqual([2, 1, 3]));
    expect(write.mock.calls.map(([path]) => path).sort()).toEqual([
      'projects/alpha/project.json',
      'projects/beta/project.json',
    ]);
    expect(await storage.readText('projects/old/project.json')).toBe(oldBefore);
    expect(await readMeta(storage, 'beta')).toMatchObject({ name: 'Beta', type: 'mobile-game', status: 'building' });

    // Down / End move it later; the order stays put after the reload.
    await user.keyboard('{End}');
    expect(cardNames()).toEqual(['Alpha', 'Gamma', 'Beta']);
    expect(screen.getByRole('button', { name: 'Reorder Beta' })).toHaveFocus();
    await waitFor(async () => expect(await orders(storage, 'alpha', 'beta', 'gamma')).toEqual([1, 3, 2]));
    expect(cardNames()).toEqual(['Alpha', 'Gamma', 'Beta']);
    expect(await storage.readText('projects/old/project.json')).toBe(oldBefore);
  });

  it('numbers projects without an order, keeps other fields as they are and leaves archived ones alone', async () => {
    const user = userEvent.setup();
    const { storage } = renderAt('/', {
      'projects/b/project.json': meta({ name: 'Beta', color: 'not-a-colour', custom: { keep: true } }),
      'projects/a/project.json': meta({ name: 'Alpha' }),
      'projects/z/project.json': meta({ name: 'Zed', status: 'archived' }),
    });
    await screen.findByRole('heading', { name: 'Beta' });
    expect(cardNames()).toEqual(['Alpha', 'Beta']);

    await user.click(screen.getByRole('button', { name: 'Show archived (1)' }));
    expect(screen.queryByRole('button', { name: 'Reorder Zed' })).not.toBeInTheDocument();

    screen.getByRole('button', { name: 'Reorder Beta' }).focus();
    await user.keyboard('{ArrowUp}');
    expect(cardNames()).toEqual(['Beta', 'Alpha']);
    await waitFor(async () => expect(await orders(storage, 'a', 'b')).toEqual([2, 1]));
    expect(await readMeta(storage, 'b')).toEqual({
      schema: 1,
      name: 'Beta',
      type: 'mobile-game',
      status: 'building',
      color: 'not-a-colour',
      custom: { keep: true },
      order: 1,
    });
    expect((await readMeta(storage, 'z')).order).toBeUndefined();
  });

  it('moves a card from the grip menu (touch path)', async () => {
    const user = userEvent.setup();
    const { storage } = renderAt('/', files());
    await screen.findByRole('heading', { name: 'Gamma' });

    await user.click(screen.getByRole('button', { name: 'Reorder Alpha' }));
    const menu = screen.getByRole('group', { name: 'Move Alpha' });
    expect(within(menu).getByRole('button', { name: 'Move earlier' })).toBeDisabled();
    await user.click(within(menu).getByRole('button', { name: 'Move later' }));

    expect(cardNames()).toEqual(['Beta', 'Alpha', 'Gamma']);
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
    expect(screen.getByText('Alpha moved to position 2 of 3')).toBeInTheDocument();
    await waitFor(async () => expect(await orders(storage, 'alpha', 'beta', 'gamma')).toEqual([2, 1, 3]));

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Move Alpha' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reorder Alpha' })).toHaveFocus();
  });

  it('shows no handle with a single active project', async () => {
    renderAt('/', {
      'projects/a/project.json': meta({ name: 'Alpha' }),
      'projects/z/project.json': meta({ name: 'Zed', status: 'archived' }),
    });
    await screen.findByRole('heading', { name: 'Alpha' });
    expect(screen.queryByRole('button', { name: /^Reorder/ })).not.toBeInTheDocument();
    expect(document.querySelector('[draggable="true"]')).toBeNull();
    expect(screen.getByRole('link', { name: 'Alpha' })).not.toHaveAttribute('draggable');
  });

  it('reorders cards with dragstart / dragover / drop and shows feedback meanwhile', async () => {
    const { storage } = renderAt('/', files());
    await screen.findByRole('heading', { name: 'Gamma' });

    // Lay the three cards out in one row: x 0–100, 120–220, 240–340.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const index = Number(this.dataset.sortIndex ?? 0);
      return { left: index * 120, top: 0, width: 100, height: 80, right: index * 120 + 100, bottom: 80, x: index * 120, y: 0, toJSON() {} } as DOMRect;
    });
    const items = () => [...document.querySelectorAll<HTMLElement>('[data-sort-index]')];
    const list = items()[0]!.parentElement!;
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
    const fireAt = (type: 'dragOver' | 'drop', x: number) => {
      const event = createEvent[type](list, { dataTransfer });
      Object.defineProperty(event, 'clientX', { value: x });
      Object.defineProperty(event, 'clientY', { value: 40 });
      fireEvent(list, event);
    };

    const gamma = items()[2]!;
    expect(screen.getByRole('link', { name: 'Gamma' })).toHaveAttribute('draggable', 'false');
    fireEvent.dragStart(gamma, { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', 'Gamma');
    expect(gamma.className).toMatch(/dragging/);

    // Over its own place: no indicator. Over Alpha's left half: indicator before Alpha.
    fireAt('dragOver', 300);
    expect(document.querySelector('[class*="dropBefore"], [class*="dropAfter"]')).toBeNull();
    fireAt('dragOver', 20);
    expect(items()[0]!.className).toMatch(/dropBeforeX/);

    await act(async () => fireAt('drop', 20));
    fireEvent.dragEnd(gamma);
    expect(cardNames()).toEqual(['Gamma', 'Alpha', 'Beta']);
    expect(document.querySelector('[class*="dragging"]')).toBeNull();
    expect(screen.getByText('Gamma moved to position 1 of 3')).toBeInTheDocument();
    await waitFor(async () => expect(await orders(storage, 'alpha', 'beta', 'gamma')).toEqual([2, 3, 1]));
    expect(cardNames()).toEqual(['Gamma', 'Alpha', 'Beta']);

    // A click right after the drop does not open the project.
    fireEvent.click(screen.getByRole('link', { name: 'Gamma' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it('accepts a drop right after dragenter on another card, without a dragover there', async () => {
    const { storage } = renderAt('/', files());
    await screen.findByRole('heading', { name: 'Gamma' });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const index = Number(this.dataset.sortIndex ?? 0);
      return { left: index * 120, top: 0, width: 100, height: 80, right: index * 120 + 100, bottom: 80, x: index * 120, y: 0, toJSON() {} } as DOMRect;
    });
    const items = () => [...document.querySelectorAll<HTMLElement>('[data-sort-index]')];
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
    const fireAt = (type: 'dragEnter' | 'drop', target: HTMLElement, x: number) => {
      const event = createEvent[type](target, { dataTransfer });
      Object.defineProperty(event, 'clientX', { value: x });
      Object.defineProperty(event, 'clientY', { value: 40 });
      fireEvent(target, event);
      return event;
    };

    // Without a card drag (e.g. a file from the desktop) nothing is accepted.
    const alphaLink = screen.getByRole('link', { name: 'Alpha' });
    expect(fireAt('dragEnter', alphaLink, 20).defaultPrevented).toBe(false);

    const gamma = items()[2]!;
    fireEvent.dragStart(gamma, { dataTransfer });
    // Blink takes drop acceptance from this dragenter when the element under the pointer changes.
    const enter = fireAt('dragEnter', alphaLink, 20);
    expect(enter.defaultPrevented).toBe(true);
    expect(dataTransfer.dropEffect).toBe('move');
    expect(items()[0]!.className).toMatch(/dropBeforeX/);

    await act(async () => fireAt('drop', alphaLink, 20));
    fireEvent.dragEnd(gamma);
    expect(cardNames()).toEqual(['Gamma', 'Alpha', 'Beta']);
    await waitFor(async () => expect(await orders(storage, 'alpha', 'beta', 'gamma')).toEqual([2, 3, 1]));

    // After the drag has ended, a dragenter is not accepted any more.
    expect(fireAt('dragEnter', alphaLink, 20).defaultPrevented).toBe(false);
  });

  it('falls back to the stored order and shows an error when saving fails', async () => {
    const user = userEvent.setup();
    const { storage } = renderAt('/', files());
    await screen.findByRole('heading', { name: 'Gamma' });
    vi.spyOn(storage, 'writeText').mockRejectedValue(new Error('disk full'));

    screen.getByRole('button', { name: 'Reorder Gamma' }).focus();
    await user.keyboard('{Home}');
    expect(await screen.findByText('Could not save the new order: disk full')).toBeInTheDocument();
    expect(cardNames()).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(await orders(storage, 'alpha', 'beta', 'gamma')).toEqual([1, 2, 3]);
  });

  it('keeps stored orders unique when a write fails while another move is queued', async () => {
    const user = userEvent.setup();
    const { storage } = renderAt('/', files());
    await screen.findByRole('heading', { name: 'Gamma' });
    const original = storage.writeText.bind(storage);
    let failed = false;
    // The first project.json write fails a little later, so the second move is queued behind it by then.
    vi.spyOn(storage, 'writeText').mockImplementation((path, ...rest) => {
      if (!failed && path === 'projects/gamma/project.json') {
        failed = true;
        return new Promise((_, reject) => setTimeout(() => reject(new Error('disk full')), 30));
      }
      return original(path, ...rest);
    });

    screen.getByRole('button', { name: 'Reorder Gamma' }).focus();
    await user.keyboard('{ArrowLeft}'); // Alpha, Gamma, Beta
    await user.keyboard('{ArrowLeft}'); // Gamma, Alpha, Beta (queued behind the failing batch)
    expect(failed).toBe(true);
    expect(await screen.findByText('Could not save the new order: disk full')).toBeInTheDocument();

    // The last requested order ends up stored, with unique values, and the reloaded dashboard shows it.
    await waitFor(async () => expect(await orders(storage, 'alpha', 'beta', 'gamma')).toEqual([2, 3, 1]));
    await waitFor(() => expect(cardNames()).toEqual(['Gamma', 'Alpha', 'Beta']));
    expect((await readMeta(storage, 'old')).order).toBe(1);
  });
});
