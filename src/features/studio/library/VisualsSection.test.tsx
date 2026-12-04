import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VisualsSection } from './index';
import { readJson, renderSection, STUDIO } from './testUtils';

vi.mock('../../../components/markdown/MarkdownDoc', () => ({
  MarkdownDoc: ({ path }: { path: string }) => <div data-testid="markdown-doc">{path}</div>,
}));

const routes = ['/p/:slug/studio/visuals', '/p/:slug/studio/visuals/:id'];
const JSON_PATH = `${STUDIO}/visuals/night/visual.json`;
const seed = () => ({
  [JSON_PATH]: JSON.stringify({ schema: 1, name: 'Night series', palette: [{ name: 'Ink', value: '#101820' }], grid: 8 }),
});

describe('VisualsSection', () => {
  it('shows colour counts on the card', async () => {
    renderSection(<VisualsSection />, routes, '/p/demo/studio/visuals', seed());
    expect(await screen.findByRole('link', { name: 'Night series' })).toBeInTheDocument();
    expect(screen.getByText('1 colour')).toBeInTheDocument();
  });

  it('validates and saves palette colours, keeping unknown keys', async () => {
    const { storage } = renderSection(<VisualsSection />, routes, '/p/demo/studio/visuals/night', seed());
    fireEvent.click(await screen.findByRole('button', { name: 'Add colour' }));
    const dialog = screen.getByRole('dialog', { name: 'New colour' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Accent' } });
    fireEvent.change(within(dialog).getByLabelText('Value'), { target: { value: 'url(x)' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(within(dialog).getByText(/Not a valid CSS colour/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Value'), { target: { value: 'oklch(70% 0.15 40)' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(async () =>
      expect((await readJson(storage, JSON_PATH)).palette).toEqual([
        { name: 'Ink', value: '#101820' },
        { name: 'Accent', value: 'oklch(70% 0.15 40)' },
      ]),
    );
    expect((await readJson(storage, JSON_PATH)).grid).toBe(8);

    fireEvent.click(await screen.findByRole('button', { name: 'Remove colour Ink' }));
    await waitFor(async () => expect((await readJson(storage, JSON_PATH)).palette).toEqual([{ name: 'Accent', value: 'oklch(70% 0.15 40)' }]));
  });

  it('adds and edits font roles', async () => {
    const { storage } = renderSection(<VisualsSection />, routes, '/p/demo/studio/visuals/night', seed());
    fireEvent.click(await screen.findByRole('button', { name: 'Add font' }));
    let dialog = screen.getByRole('dialog', { name: 'New font' });
    fireEvent.change(within(dialog).getByLabelText('Role'), { target: { value: 'Title' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(within(dialog).getByText('Fill in this field.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Font family'), { target: { value: 'Sample Sans' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(async () => expect((await readJson(storage, JSON_PATH)).fonts).toEqual([{ role: 'Title', family: 'Sample Sans' }]));

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Title font' }));
    dialog = screen.getByRole('dialog', { name: 'Edit font' });
    fireEvent.change(within(dialog).getByLabelText('Font family'), { target: { value: 'Sample Serif' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await readJson(storage, JSON_PATH)).fonts).toEqual([{ role: 'Title', family: 'Sample Serif' }]));
  });

  it('never puts a palette value that is not a colour into a style (no remote url() beacons)', async () => {
    const { container } = renderSection(<VisualsSection />, routes, '/p/demo/studio/visuals', {
      [JSON_PATH]: JSON.stringify({ schema: 1, name: 'Night series', palette: [{ name: 'Bad', value: 'url(https://tracker.example/p.png)' }, { name: 'Ink', value: '#101820' }] }),
    });
    await screen.findByRole('link', { name: 'Night series' });
    const html = container.innerHTML;
    expect(html).not.toContain('tracker.example');
    expect(html).toContain('background: rgb(16, 24, 32)');
  });

  it('only puts a sanitised font family into the preview style', async () => {
    const { container } = renderSection(<VisualsSection />, routes, '/p/demo/studio/visuals/night', {
      [JSON_PATH]: JSON.stringify({ schema: 1, name: 'Night', fonts: [{ role: 'Title', family: 'Inter; background: url(https://tracker.example/f)' }] }),
    });
    await screen.findByText('Title');
    const styles = [...container.querySelectorAll<HTMLElement>('[style]')].map((el) => el.getAttribute('style') ?? '');
    expect(styles.some((st) => st.includes('font-family'))).toBe(true);
    expect(styles.join(' ')).not.toMatch(/url\(|;\s*background/);
  });
});
