import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ContextSection, InstructionsSection, PlaybooksSection, TemplatesSection } from './index';
import { location, readJson, renderSection, STUDIO } from './testUtils';

// The editor has its own tests; here only the path it edits matters.
vi.mock('../../../components/markdown/MarkdownDoc', () => ({
  MarkdownDoc: ({ path, assetsDir, checkImage }: { path: string; assetsDir?: string; checkImage?: (f: object) => unknown }) => (
    <div
      data-testid="markdown-doc"
      data-assets={assetsDir}
      data-svg-limit={JSON.stringify(checkImage?.({ name: 'a.svg', type: 'image/svg+xml', size: 2 * 1024 * 1024 }))}
    >
      {path}
    </div>
  ),
}));

const CONFIG = `${STUDIO}/studio.json`;
const config = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({ schema: 1, kit: 'blank', formats: [{ id: 'post', name: 'Post', stages: [{ id: 'draft', name: 'Draft' }] }], custom: { keep: true }, ...extra });

const contextFiles = (pinned?: string[]) => ({
  [CONFIG]: config(pinned ? { pinned } : {}),
  [`${STUDIO}/context/audience.md`]: '# Audience\n\nCurious beginners.',
  [`${STUDIO}/context/style.md`]: '# Style guide\n\nShort sentences.',
  [`${STUDIO}/context/process.md`]: '# Process\n\nDraft, review, publish.',
});

const contextRoutes = ['/p/:slug/studio/context', '/p/:slug/studio/context/:name'];
const playbookRoutes = ['/p/:slug/studio/playbooks', '/p/:slug/studio/playbooks/:name'];

const pinnedList = () => screen.getByRole('list', { name: 'Docs read first, in order' });
const pinnedNames = () => within(pinnedList()).getAllByRole('listitem').map((li) => li.textContent);

describe('InstructionsSection', () => {
  it('edits instructions.md with an explanation', () => {
    renderSection(<InstructionsSection />, ['/p/:slug/studio/instructions'], '/p/demo/studio/instructions');
    expect(screen.getByText(/always reads first/)).toBeInTheDocument();
    expect(screen.getByTestId('markdown-doc')).toHaveTextContent(`${STUDIO}/instructions.md`);
    // pasted images go to the studio's own assets folder under the Studio limits (1 MB for SVG)
    expect(screen.getByTestId('markdown-doc')).toHaveAttribute('data-assets', `${STUDIO}/assets`);
    expect(screen.getByTestId('markdown-doc')).toHaveAttribute('data-svg-limit', JSON.stringify({ ok: false, reason: 'size', maxBytes: 1024 * 1024 }));
  });
});

describe('doc sections', () => {
  it('invites the first playbook, creates, renames (keeping the text) and deletes it', async () => {
    const { storage } = renderSection(<PlaybooksSection />, playbookRoutes, '/p/demo/studio/playbooks');
    fireEvent.click(await screen.findByRole('button', { name: 'Create the first playbook' }));
    let dialog = screen.getByRole('dialog', { name: 'New playbook' });
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Script Draft' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(location()).toBe('/p/demo/studio/playbooks/script-draft'));
    expect(await storage.readText(`${STUDIO}/playbooks/script-draft.md`)).toBe('# Script Draft\n\n');
    expect(await screen.findByTestId('markdown-doc')).toHaveTextContent(`${STUDIO}/playbooks/script-draft.md`);
    expect(screen.getByTestId('markdown-doc')).toHaveAttribute('data-assets', `${STUDIO}/assets`);

    await storage.writeText(`${STUDIO}/playbooks/script-draft.md`, '# Script Draft\n\n1. Outline\n');
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    dialog = screen.getByRole('dialog', { name: 'Rename file' });
    fireEvent.change(within(dialog).getByLabelText('File name'), { target: { value: 'First Draft' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(location()).toBe('/p/demo/studio/playbooks/first-draft'));
    expect(await storage.readText(`${STUDIO}/playbooks/first-draft.md`)).toBe('# Script Draft\n\n1. Outline\n');
    expect(await storage.readText(`${STUDIO}/playbooks/script-draft.md`)).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete this playbook?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(location()).toBe('/p/demo/studio/playbooks'));
    expect(await storage.readText(`${STUDIO}/playbooks/first-draft.md`)).toBeNull();
    expect(await screen.findByText('No playbooks yet')).toBeInTheDocument();
  });

  it('lists docs by title and searches them', async () => {
    renderSection(<ContextSection />, contextRoutes, '/p/demo/studio/context', contextFiles());
    await waitFor(() => expect(location()).toBe('/p/demo/studio/context/audience'));
    const nav = screen.getByRole('navigation', { name: 'Context docs' });
    expect(within(nav).getAllByRole('link').map((l) => l.querySelector('span span')?.textContent)).toEqual([
      'Audience',
      'Process',
      'Style guide',
    ]);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search context docs' }), { target: { value: 'short' } });
    expect(within(nav).getAllByRole('link')).toHaveLength(1);
  });

  it('shows the placeholders a template can use', async () => {
    renderSection(<TemplatesSection />, ['/p/:slug/studio/templates', '/p/:slug/studio/templates/:name'], '/p/demo/studio/templates/script', {
      [`${STUDIO}/templates/script.md`]: '# Script template\n\nTitle: {{title}}\n',
    });
    expect(await screen.findByText('{{title}}')).toBeInTheDocument();
    for (const p of ['{{date}}', '{{format}}', '{{slug}}']) expect(screen.getByText(p)).toBeInTheDocument();
  });
});

describe('pinned context docs', () => {
  it('pins, reorders and unpins, keeping unknown keys of studio.json', async () => {
    const { storage } = renderSection(<ContextSection />, contextRoutes, '/p/demo/studio/context/style', contextFiles());
    const toggle = await screen.findByRole('button', { name: 'Always read' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    await waitFor(async () => expect((await readJson(storage, CONFIG)).pinned).toEqual(['style']));

    fireEvent.click(within(screen.getByRole('navigation', { name: 'Context docs' })).getByText('Process'));
    fireEvent.click(await screen.findByRole('button', { name: 'Always read' }));
    await waitFor(async () => expect((await readJson(storage, CONFIG)).pinned).toEqual(['style', 'process']));
    await waitFor(() => expect(pinnedNames()).toEqual(['Style guide', 'Process']));

    fireEvent.click(screen.getByRole('button', { name: 'Move Process up' }));
    await waitFor(async () => expect((await readJson(storage, CONFIG)).pinned).toEqual(['process', 'style']));

    fireEvent.click(screen.getByRole('button', { name: 'Stop always reading Process' }));
    await waitFor(async () => expect((await readJson(storage, CONFIG)).pinned).toEqual(['style']));

    const saved = await readJson(storage, CONFIG);
    expect(saved.custom).toEqual({ keep: true });
    expect(saved.kit).toBe('blank');
    expect(saved.formats).toEqual(JSON.parse(config()).formats);
  });

  it('pins through the frame\'s studio.json queue, which re-reads the file and keeps edits made elsewhere', async () => {
    const { storage } = renderSection(<ContextSection />, contextRoutes, '/p/demo/studio/context/style', contextFiles());
    const toggle = await screen.findByRole('button', { name: 'Always read' });
    // another writer (Setup, an agent) adds a format after the page loaded
    const onDisk = JSON.parse(config());
    onDisk.formats.push({ id: 'clip', name: 'Clip', stages: [{ id: 'cut', name: 'Cut' }] });
    await storage.writeText(CONFIG, JSON.stringify(onDisk));
    fireEvent.click(toggle);
    await waitFor(async () => expect((await readJson(storage, CONFIG)).pinned).toEqual(['style']));
    expect(((await readJson(storage, CONFIG)) as { formats: { id: string }[] }).formats.map((f) => f.id)).toEqual(['post', 'clip']);
  });

  it('shows a pinned name without a file as missing until it is removed', async () => {
    const { storage } = renderSection(<ContextSection />, contextRoutes, '/p/demo/studio/context/style', contextFiles(['gone', 'style']));
    await screen.findByText('gone');
    expect(screen.getByText('File missing')).toBeInTheDocument();
    expect((await readJson(storage, CONFIG)).pinned).toEqual(['gone', 'style']);
    fireEvent.click(screen.getByRole('button', { name: 'Remove gone from the list' }));
    await waitFor(async () => expect((await readJson(storage, CONFIG)).pinned).toEqual(['style']));
  });

  it('updates the pinned name on rename and drops it on delete', async () => {
    const { storage } = renderSection(<ContextSection />, contextRoutes, '/p/demo/studio/context/style', contextFiles(['style', 'process']));
    fireEvent.click(await screen.findByRole('button', { name: 'Rename' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename file' });
    fireEvent.change(within(dialog).getByLabelText('File name'), { target: { value: 'voice' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await readJson(storage, CONFIG)).pinned).toEqual(['voice', 'process']));

    await waitFor(() => expect(location()).toBe('/p/demo/studio/context/voice'));
    expect(await storage.readText(`${STUDIO}/context/style.md`)).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    // A doc in use is only deleted together with its references, on an explicit second step that lists them.
    const confirm = screen.getByRole('dialog', { name: 'This doc is in use' });
    expect(within(confirm).getByRole('listitem')).toHaveTextContent('The always-read list');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Remove the references and delete' }));
    await waitFor(async () => expect((await readJson(storage, CONFIG)).pinned).toEqual(['process']));
    expect(await storage.readText(`${STUDIO}/context/voice.md`)).toBeNull();
  });

  it('marks pinned docs as locked for the assistant unless the Setup switch allows edits', async () => {
    renderSection(<ContextSection />, contextRoutes, '/p/demo/studio/context/style', contextFiles(['style']));
    expect(await screen.findByText('Locked for the assistant')).toBeInTheDocument();
    expect(screen.getByText(/cannot change the instructions or the always-read context docs/)).toBeInTheDocument();
  });

  it('does not mark pinned docs when the assistant may edit them', async () => {
    renderSection(<ContextSection />, contextRoutes, '/p/demo/studio/context/style', {
      ...contextFiles(['style']),
      [CONFIG]: config({ pinned: ['style'], agentGuidance: 'open' }),
    });
    await screen.findByRole('button', { name: 'Always read' });
    expect(screen.queryByText('Locked for the assistant')).not.toBeInTheDocument();
  });

  it('lists a doc whose file name breaks the rule, flagged, and renames it to a valid name', async () => {
    const files = { ...contextFiles(), [`${STUDIO}/context/My Notes.md`]: '# My notes\n' };
    const { storage } = renderSection(<ContextSection />, contextRoutes, '/p/demo/studio/context/style', files);
    const list = await screen.findByRole('navigation', { name: 'Context docs' });
    const item = within(list).getByText('My notes').closest('a')!;
    expect(within(item).getByText('Invalid name')).toBeInTheDocument();
    fireEvent.click(item);
    expect(await screen.findByText(/breaks the Studio naming rule/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename file' });
    fireEvent.change(within(dialog).getByLabelText('File name'), { target: { value: 'My Notes' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await storage.readText(`${STUDIO}/context/my-notes.md`)).toBe('# My notes\n'));
    expect(await storage.readText(`${STUDIO}/context/My Notes.md`)).toBeNull();
  });

  it('never overwrites an unparseable studio.json', async () => {
    const broken = '{ "schema": 1, "formats": [ ';
    const { storage } = renderSection(<ContextSection />, contextRoutes, '/p/demo/studio/context/style', {
      ...contextFiles(),
      [CONFIG]: broken,
    });
    expect(await screen.findByRole('button', { name: 'Always read' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename file' });
    fireEvent.change(within(dialog).getByLabelText('File name'), { target: { value: 'voice' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    // The references cannot be checked, so the rename is refused instead of leaving a dangling name behind.
    expect(await screen.findByText(/studio.json cannot be read/)).toBeInTheDocument();
    expect(location()).toBe('/p/demo/studio/context/style');
    expect(await storage.readText(`${STUDIO}/context/style.md`)).not.toBeNull();
    expect(await storage.readText(`${STUDIO}/context/voice.md`)).toBeNull();
    expect(await storage.readText(CONFIG)).toBe(broken);
  });
});

type Formats = { formats: { stages: unknown[]; artifacts?: unknown[] }[] };
const formatsOf = async (storage: Parameters<typeof readJson>[0]) => ((await readJson(storage, CONFIG)) as unknown as Formats).formats;

describe('docs that studio.json refers to', () => {
  const refConfig = () =>
    JSON.stringify({
      schema: 1,
      formats: [
        {
          id: 'post',
          name: 'Post',
          stages: [
            { id: 'draft', name: 'Draft', playbook: 'drafting', custom: 1 },
            { id: 'edit', name: 'Edit', playbook: 'drafting' },
          ],
          artifacts: [{ file: 'post.md', title: 'Post', template: 'post' }],
        },
      ],
    });
  const files = () => ({
    [CONFIG]: refConfig(),
    [`${STUDIO}/playbooks/drafting.md`]: '# Drafting\n',
    [`${STUDIO}/templates/post.md`]: '# {{title}}\n',
  });

  it('moves every stage reference with a renamed playbook, in one write', async () => {
    const { storage } = renderSection(<PlaybooksSection />, playbookRoutes, '/p/demo/studio/playbooks/drafting', files());
    fireEvent.click(await screen.findByRole('button', { name: 'Rename' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename file' });
    fireEvent.change(within(dialog).getByLabelText('File name'), { target: { value: 'writing' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () =>
      expect((await formatsOf(storage))[0].stages).toEqual([
        { id: 'draft', name: 'Draft', playbook: 'writing', custom: 1 },
        { id: 'edit', name: 'Edit', playbook: 'writing' },
      ]),
    );
    expect(await storage.readText(`${STUDIO}/playbooks/writing.md`)).toBe('# Drafting\n');
    expect(await storage.readText(`${STUDIO}/playbooks/drafting.md`)).toBeNull();
  });

  it('moves the artefact reference with a renamed template', async () => {
    const { storage } = renderSection(<TemplatesSection />, ['/p/:slug/studio/templates', '/p/:slug/studio/templates/:name'], '/p/demo/studio/templates/post', files());
    fireEvent.click(await screen.findByRole('button', { name: 'Rename' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename file' });
    fireEvent.change(within(dialog).getByLabelText('File name'), { target: { value: 'article' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await formatsOf(storage))[0].artifacts).toEqual([{ file: 'post.md', title: 'Post', template: 'article' }]));
  });

  it('lists what uses a playbook before deleting it, and removes the references only on the explicit second step', async () => {
    const { storage } = renderSection(<PlaybooksSection />, playbookRoutes, '/p/demo/studio/playbooks/drafting', files());
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    const confirm = screen.getByRole('dialog', { name: 'This doc is in use' });
    expect(within(confirm).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Format Post, playbook of the stage Draft',
      'Format Post, playbook of the stage Edit',
    ]);
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(await storage.readText(`${STUDIO}/playbooks/drafting.md`)).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'This doc is in use' })).getByRole('button', { name: 'Remove the references and delete' }));
    await waitFor(async () => expect(await storage.readText(`${STUDIO}/playbooks/drafting.md`)).toBeNull());
    expect((await formatsOf(storage))[0].stages).toEqual([{ id: 'draft', name: 'Draft', custom: 1 }, { id: 'edit', name: 'Edit' }]);
  });
});
