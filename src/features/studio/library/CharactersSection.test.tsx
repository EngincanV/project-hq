import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { CharactersSection } from './index';
import { MemoryStorage } from '../../../storage/memory';
import { RacingStorage } from '../testFixtures';
import { location, readJson, renderSection, STUDIO } from './testUtils';

vi.mock('../../../components/markdown/MarkdownDoc', () => ({
  MarkdownDoc: ({ path, assetsDir }: { path: string; assetsDir?: string }) => (
    <div data-testid="markdown-doc" data-assets={assetsDir}>
      {path}
    </div>
  ),
}));

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => 'blob:test');
  URL.revokeObjectURL = vi.fn();
});

const routes = ['/p/:slug/studio/characters', '/p/:slug/studio/characters/:id'];
const DIR = `${STUDIO}/characters/nova`;
const JSON_PATH = `${DIR}/character.json`;
const MB = 1024 * 1024;

const seed = () => ({
  [JSON_PATH]: JSON.stringify({
    schema: 1,
    name: 'Captain Nova',
    description: 'A cheerful space pilot.',
    images: [{ file: 'front.png', label: 'Front view', custom: 'x' }],
    mood: 'kept',
  }),
  [`${DIR}/front.png`]: new Uint8Array([137, 80, 78, 71]),
});

const fileInput = (container: HTMLElement) => container.querySelector<HTMLInputElement>('input[type="file"]')!;
const pick = (container: HTMLElement, files: File[]) => fireEvent.change(fileInput(container), { target: { files } });

describe('CharactersSection', () => {
  it('lists sets as cards and creates a new one', async () => {
    const { storage } = renderSection(<CharactersSection />, routes, '/p/demo/studio/characters', seed());
    const card = await screen.findByRole('link', { name: 'Captain Nova' });
    expect(card).toHaveAttribute('href', '/p/demo/studio/characters/nova');
    expect(screen.getByText('1 image')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Front view' })).toHaveAttribute('src', 'blob:test');

    fireEvent.click(screen.getByRole('button', { name: 'New character' }));
    const dialog = screen.getByRole('dialog', { name: 'New character' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Robo Ömer' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(location()).toBe('/p/demo/studio/characters/robo-omer'));
    expect(await readJson(storage, `${STUDIO}/characters/robo-omer/character.json`)).toEqual({ schema: 1, name: 'Robo Ömer' });
  });

  it('edits name and description, keeping unknown keys', async () => {
    const { storage } = renderSection(<CharactersSection />, routes, '/p/demo/studio/characters/nova', seed());
    const name = await screen.findByLabelText('Name');
    fireEvent.change(name, { target: { value: 'Captain Nova II' } });
    fireEvent.blur(name);
    await waitFor(async () => expect((await readJson(storage, JSON_PATH)).name).toBe('Captain Nova II'));
    const description = screen.getByLabelText('Description');
    fireEvent.change(description, { target: { value: '' } });
    fireEvent.blur(description);
    await waitFor(async () => expect((await readJson(storage, JSON_PATH)).description).toBeUndefined());
    const saved = await readJson(storage, JSON_PATH);
    expect(saved.mood).toBe('kept');
    expect(saved.images).toEqual([{ file: 'front.png', label: 'Front view', custom: 'x' }]);
    expect(screen.getByTestId('markdown-doc')).toHaveTextContent(`${DIR}/guide.md`);
    expect(screen.getByTestId('markdown-doc')).toHaveAttribute('data-assets', DIR);
    expect(screen.getByText(/Think twice before storing photos of real people/)).toBeInTheDocument();
  });

  it('uploads images and refuses wrong types and files over the limit', async () => {
    const { storage, container } = renderSection(<CharactersSection />, routes, '/p/demo/studio/characters/nova', seed());
    await screen.findByLabelText('Name');
    pick(container, [
      new File([new Uint8Array([1, 2, 3])], 'Front.png', { type: 'image/png' }),
      new File(['x'], 'voice.mp3', { type: 'audio/mpeg' }),
      new File([new Uint8Array(5 * MB + 1)], 'huge.jpg', { type: 'image/jpeg' }),
    ]);
    expect(await screen.findByText(/voice\.mp3 was not added: only PNG/)).toBeInTheDocument();
    expect(await screen.findByText(/huge\.jpg was not added: it is over the 5 MB limit/)).toBeInTheDocument();
    await waitFor(async () =>
      expect((await readJson(storage, JSON_PATH)).images).toEqual([
        { file: 'front.png', label: 'Front view', custom: 'x' },
        { file: 'front-2.png', label: 'Front' },
      ]),
    );
    expect(await storage.readBytes(`${DIR}/front-2.png`)).toEqual(new Uint8Array([1, 2, 3]));
    expect(await storage.readBytes(`${DIR}/huge.jpg`)).toBeNull();
    expect(await storage.readBytes(`${DIR}/voice.mp3`)).toBeNull();
  });

  it('edits an image label and removes an image with its file', async () => {
    const { storage } = renderSection(<CharactersSection />, routes, '/p/demo/studio/characters/nova', seed());
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Front view' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit image' });
    fireEvent.change(within(dialog).getByLabelText('Note'), { target: { value: 'Use for intros' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () =>
      expect((await readJson(storage, JSON_PATH)).images).toEqual([{ file: 'front.png', label: 'Front view', note: 'Use for intros', custom: 'x' }]),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove Front view' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Remove this image?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(async () => expect((await readJson(storage, JSON_PATH)).images).toBeUndefined()); // the last image removes the key
    expect(await storage.readBytes(`${DIR}/front.png`)).toBeNull();
  });

  it('links external sources and refuses data URLs', async () => {
    const { storage } = renderSection(<CharactersSection />, routes, '/p/demo/studio/characters/nova', seed());
    fireEvent.click(await screen.findByRole('button', { name: 'Add link' }));
    const dialog = screen.getByRole('dialog', { name: 'New external source' });
    fireEvent.change(within(dialog).getByLabelText('Location'), { target: { value: 'data:image/png;base64,AAAA' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(await screen.findByText(/the file itself cannot be stored here/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Location'), { target: { value: 'https://example.com/voice' } });
    fireEvent.change(within(dialog).getByLabelText('Label'), { target: { value: 'Voice samples' } });
    fireEvent.change(within(dialog).getByLabelText('Kind'), { target: { value: 'voice' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(async () =>
      expect((await readJson(storage, JSON_PATH)).external).toEqual([
        { id: 'a-1', kind: 'voice', label: 'Voice samples', uri: 'https://example.com/voice' },
      ]),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Voice samples' }));
    await waitFor(async () => expect((await readJson(storage, JSON_PATH)).external).toBeUndefined()); // the last link removes the key
  });

  it('deletes the whole set folder after confirmation', async () => {
    const { storage } = renderSection(<CharactersSection />, routes, '/p/demo/studio/characters/nova', seed());
    fireEvent.click(await screen.findByRole('button', { name: 'Delete set' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete this character set?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(location()).toBe('/p/demo/studio/characters'));
    expect(await storage.list(DIR)).toEqual([]);
  });

  it('never overwrites an unparseable set file', async () => {
    const { storage } = renderSection(<CharactersSection />, routes, '/p/demo/studio/characters/nova', { [JSON_PATH]: '{"name": ' });
    expect(await screen.findByText('character.json cannot be read')).toBeInTheDocument();
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    expect(await storage.readText(JSON_PATH)).toBe('{"name": ');
  });

  it('refuses an upload that would take the studio over its budget, saying what to do instead, and warns near it', async () => {
    // A studio that already holds 99.5 MB (sizes are measured once, then kept for the session).
    class FullStorage extends MemoryStorage {
      reads = 0;
      override async readBytes(path: string) {
        this.reads++;
        if (path.endsWith('big.png')) return { byteLength: 99.5 * MB } as Uint8Array;
        return super.readBytes(path);
      }
    }
    const storage = new FullStorage({ ...seed(), [`${STUDIO}/assets/big.png`]: 'x' });
    const { container } = renderSection(<CharactersSection />, routes, '/p/demo/studio/characters/nova', storage);
    await screen.findByLabelText('Name');
    pick(container, [new File([new Uint8Array(MB)], 'side.png', { type: 'image/png' })]);
    expect(await screen.findByText(/side\.png was not added: the studio would go over its 100 MB budget/)).toBeInTheDocument();
    expect(screen.getByText(/Link large media instead/)).toBeInTheDocument();
    expect(await storage.readBytes(`${DIR}/side.png`)).toBeNull();

    // A small one still fits, with a warning; the studio is not read again for it.
    const readsBefore = storage.reads;
    pick(container, [new File([new Uint8Array(10)], 'tiny.png', { type: 'image/png' })]);
    expect(await screen.findByText(/The studio now uses 100% of its 100 MB budget/)).toBeInTheDocument();
    await waitFor(async () => expect(await storage.readText(`${DIR}/tiny.png`)).not.toBeNull());
    expect(storage.reads - readsBefore).toBeLessThanOrEqual(2); // the new file and our own check, not the whole studio
  });

  it('keeps an image the assistant added between the read and the write of a label edit', async () => {
    const storage = new RacingStorage(seed());
    renderSection(<CharactersSection />, routes, '/p/demo/studio/characters/nova', storage);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Front view' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit image' });
    storage.race(JSON_PATH, (text) => {
      const set = JSON.parse(text!);
      set.images.push({ file: 'side.png', label: 'Side' });
      return JSON.stringify(set);
    });
    fireEvent.change(within(dialog).getByLabelText('Note'), { target: { value: 'Use for intros' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () =>
      expect((await readJson(storage, JSON_PATH)).images).toEqual([
        { file: 'front.png', label: 'Front view', note: 'Use for intros', custom: 'x' },
        { file: 'side.png', label: 'Side' },
      ]),
    );
  });

  it('lists a set whose folder name breaks the rule, flagged, instead of hiding it', async () => {
    renderSection(<CharactersSection />, routes, '/p/demo/studio/characters', {
      ...seed(),
      [`${STUDIO}/characters/Old Host/character.json`]: JSON.stringify({ schema: 1, name: 'Old host' }),
    });
    const card = (await screen.findByRole('link', { name: 'Old host' })).closest('li')!;
    expect(within(card).getByText('Invalid name')).toBeInTheDocument();
  });

  it('never creates a set into a folder that appeared meanwhile', async () => {
    const storage = new RacingStorage(seed());
    renderSection(<CharactersSection />, routes, '/p/demo/studio/characters', storage);
    fireEvent.click(await screen.findByRole('button', { name: 'New character' }));
    const dialog = screen.getByRole('dialog', { name: 'New character' });
    // another tab creates "host" right after our check
    storage.race(`${STUDIO}/characters/host/character.json`, () => JSON.stringify({ schema: 1, name: 'Theirs' }));
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Host' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(location()).toBe('/p/demo/studio/characters/host-2'));
    expect(await readJson(storage, `${STUDIO}/characters/host/character.json`)).toEqual({ schema: 1, name: 'Theirs' });
    expect(await readJson(storage, `${STUDIO}/characters/host-2/character.json`)).toEqual({ schema: 1, name: 'Host' });
  });
});
