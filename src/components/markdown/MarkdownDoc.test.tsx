import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { flushAll } from '../../data';
import { StorageProvider } from '../../storage';
import { MemoryStorage } from '../../storage/memory';
import { MarkdownDoc } from './MarkdownDoc';

// jsdom has no layout; CodeMirror only needs these to exist.
beforeAll(() => {
  const rect = { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON: () => ({}) };
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => rect as DOMRect;
  URL.createObjectURL = vi.fn(() => 'blob:test');
  URL.revokeObjectURL = vi.fn();
});

beforeEach(() => {
  localStorage.setItem('hq.lang', 'en');
});

const PATH = 'projects/a/notes/n.md';

function setup(files: Record<string, string> = { [PATH]: 'Hello' }) {
  const storage = new MemoryStorage(files);
  const utils = render(
    <StorageProvider storage={storage}>
      <MarkdownDoc path={PATH} />
    </StorageProvider>,
  );
  return { storage, ...utils };
}

async function getView(container: HTMLElement): Promise<EditorView> {
  const dom = await waitFor(() => {
    const el = container.querySelector<HTMLElement>('.cm-editor');
    if (!el) throw new Error('editor not ready');
    return el;
  });
  return EditorView.findFromDOM(dom)!;
}

function type(view: EditorView, text: string, at = view.state.doc.length) {
  act(() => view.dispatch({ changes: { from: at, insert: text }, selection: { anchor: at + text.length }, userEvent: 'input.type' }));
}

describe('MarkdownDoc', () => {
  it('loads the file and autosaves edits', async () => {
    const { storage, container } = setup();
    const view = await getView(container);
    expect(view.state.doc.toString()).toBe('Hello');
    type(view, ' world');
    // The autosave waits 600 ms of quiet before writing; the global 5 s async timeout (src/test/setup.ts) covers that
    // with room for a slow runner, so no tighter per-call timeout here.
    await waitFor(() => expect(screen.getByText('Saved')).toBeInTheDocument());
    expect(await storage.readText(PATH)).toBe('Hello world');
  });

  it('creates a missing file only on the first edit', async () => {
    const { storage, container } = setup({});
    const view = await getView(container);
    expect(await storage.readText(PATH)).toBeNull();
    type(view, '# New');
    await act(() => flushAll());
    expect(await storage.readText(PATH)).toBe('# New');
  });

  it('takes outside changes when clean, but never over unsaved typing', async () => {
    const { storage, container } = setup();
    const view = await getView(container);
    await act(() => storage.writeText(PATH, 'Hello from elsewhere'));
    await waitFor(() => expect(view.state.doc.toString()).toBe('Hello from elsewhere'));

    type(view, '!');
    await act(() => storage.writeText(PATH, 'Clobber'));
    expect(view.state.doc.toString()).toBe('Hello from elsewhere!');
  });

  describe('when the file changes on disk while typing is unsaved', () => {
    // Claude Code (or a pull) rewrites the file while the user's typing waits for its autosave.
    async function conflicted() {
      const ctx = setup();
      const view = await getView(ctx.container);
      type(view, '!');
      await act(() => ctx.storage.writeText(PATH, 'Changed by Claude Code'));
      let held: string[] = [];
      await act(async () => {
        held = await flushAll();
      });
      return { ...ctx, view, held };
    }

    it('does not overwrite the file, warns and makes publishing stop', async () => {
      const { storage, view, held } = await conflicted();
      expect(held).toEqual([PATH]);
      expect(await storage.readText(PATH)).toBe('Changed by Claude Code');
      expect(view.state.doc.toString()).toBe('Hello!');
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('This file was changed outside the app');
      expect(screen.getByText('Not saved: the file changed outside the app')).toBeInTheDocument();
      // Further typing stays held back too.
      type(view, '?');
      await act(async () => {
        expect(await flushAll()).toEqual([PATH]);
      });
      expect(await storage.readText(PATH)).toBe('Changed by Claude Code');
    });

    it('"Use mine" writes the editor text over the disk version', async () => {
      const { storage } = await conflicted();
      fireEvent.click(await screen.findByRole('button', { name: 'Use mine' }));
      await waitFor(async () => expect(await storage.readText(PATH)).toBe('Hello!'));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await act(async () => {
        expect(await flushAll()).toEqual([]);
      });
    });

    it('"Load the version on disk" drops the unsaved typing and shows the file', async () => {
      const { storage, view } = await conflicted();
      fireEvent.click(await screen.findByRole('button', { name: 'Load the version on disk' }));
      await waitFor(() => expect(view.state.doc.toString()).toBe('Changed by Claude Code'));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await act(async () => {
        expect(await flushAll()).toEqual([]);
      });
      expect(await storage.readText(PATH)).toBe('Changed by Claude Code');
    });

    it('"Cancel" closes the question but still writes nothing; leaving keeps the text in a side file', async () => {
      const { storage, unmount } = await conflicted();
      fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await act(async () => {
        expect(await flushAll()).toEqual([PATH]);
      });
      expect(await storage.readText(PATH)).toBe('Changed by Claude Code');
      unmount();
      await waitFor(async () => {
        const aside = (await storage.list('projects/a/notes')).find((p) => p.includes('.unsaved-'));
        expect(aside).toMatch(/^projects\/a\/notes\/n\.unsaved-\d{4}-\d{2}-\d{2}-\d{6}\.md$/);
        expect(await storage.readText(aside!)).toBe('Hello!');
      });
      expect(await storage.readText(PATH)).toBe('Changed by Claude Code');
    });
  });

  it('flushes pending edits on unmount', async () => {
    const { storage, container, unmount } = setup();
    const view = await getView(container);
    type(view, '?');
    unmount();
    await waitFor(async () => expect(await storage.readText(PATH)).toBe('Hello?'));
  });

  it('keeps the text and shows the error when saving fails', async () => {
    const { storage, container } = setup();
    storage.writeText = () => Promise.reject(new Error('disk full'));
    const view = await getView(container);
    type(view, '!');
    await act(() => flushAll());
    expect(await screen.findByText(/disk full/)).toBeInTheDocument();
    expect(view.state.doc.toString()).toBe('Hello!');
  });

  it('formats the selection from the toolbar', async () => {
    const { container } = setup();
    const view = await getView(container);
    act(() => view.dispatch({ selection: { anchor: 0, head: 5 } }));
    fireEvent.click(screen.getByRole('button', { name: /^Bold/ }));
    expect(view.state.doc.toString()).toBe('**Hello**');
  });

  it('toggles a task in the source when its preview checkbox is clicked', async () => {
    const { container } = setup({ [PATH]: '- [ ] one\n- [ ] two' });
    const view = await getView(container);
    fireEvent.click(screen.getByRole('button', { name: 'Split' }));
    const boxes = await waitFor(() => {
      const found = container.querySelectorAll<HTMLInputElement>('input.task-list-item-checkbox');
      expect(found).toHaveLength(2);
      return found;
    });
    fireEvent.click(boxes[1]);
    expect(view.state.doc.toString()).toBe('- [ ] one\n- [x] two');
  });

  it('uploads a picked image into the project assets and links it relatively', async () => {
    const { storage, container } = setup({ [PATH]: '' });
    const view = await getView(container);
    fireEvent.click(screen.getByRole('button', { name: 'Split' }));
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'Screen Shot.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(view.state.doc.toString()).toBe('![Screen Shot](../assets/screen-shot.png)\n'));
    expect(await storage.readBytes('projects/a/assets/screen-shot.png')).toEqual(new Uint8Array([137, 80, 78, 71]));
    await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:test'));
  });

  it('rejects files that are not supported images', async () => {
    const { storage, container } = setup();
    await getView(container);
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(['x'], 'notes.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/notes\.pdf/);
    expect(await storage.list('projects/a/assets')).toEqual([]);
  });

  it('applies the image rule and folder a caller passes, naming its limit', async () => {
    const storage = new MemoryStorage({ [PATH]: '' });
    const checkImage = (f: { size: number }) => (f.size > 3 ? { ok: false as const, reason: 'size' as const, maxBytes: 1024 * 1024 } : { ok: true as const, ext: 'png' });
    const { container } = render(
      <StorageProvider storage={storage}>
        <MarkdownDoc path={PATH} assetsDir="projects/a/studio/assets" checkImage={checkImage} />
      </StorageProvider>,
    );
    const view = await getView(container);
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [new File([new Uint8Array(4)], 'big.png', { type: 'image/png' })] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('big.png is larger than 1 MB and was not added.');
    fireEvent.change(input, { target: { files: [new File([new Uint8Array(2)], 'ok.png', { type: 'image/png' })] } });
    await waitFor(() => expect(view.state.doc.toString()).toBe('![ok](../studio/assets/ok.png)\n'));
    expect(await storage.readBytes('projects/a/studio/assets/ok.png')).toEqual(new Uint8Array(2));
  });

  it('asks an upload guard before storing, shows its refusal or warning and tells it what was stored', async () => {
    const storage = new MemoryStorage({ [PATH]: '' });
    const stored: [string, number][] = [];
    const guard = {
      allow: async (f: { name: string }) => (f.name === 'no.png' ? { ok: false as const, message: 'Over the budget: link it instead.' } : { ok: true as const }),
      stored: (path: string, size: number) => void stored.push([path, size]),
    };
    const { container } = render(
      <StorageProvider storage={storage}>
        <MarkdownDoc path={PATH} assetsDir="projects/a/studio/assets" uploadGuard={guard} />
      </StorageProvider>,
    );
    const view = await getView(container);
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [new File([new Uint8Array(2)], 'no.png', { type: 'image/png' })] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Over the budget: link it instead.');
    expect(await storage.readBytes('projects/a/studio/assets/no.png')).toBeNull();
    fireEvent.change(input, { target: { files: [new File([new Uint8Array(3)], 'yes.png', { type: 'image/png' })] } });
    await waitFor(() => expect(view.state.doc.toString()).toBe('![yes](../studio/assets/yes.png)\n'));
    expect(stored).toEqual([['projects/a/studio/assets/yes.png', 3]]);
  });
});
