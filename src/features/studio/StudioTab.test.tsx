import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { meta, renderAt } from '../project-shared/testUtils';
import { buildKit } from '../../../shared/studio/kits/index.mjs';
import { readJson, SLUG, STUDIO, studioFiles } from './testFixtures';

// The markdown editor is tested on its own; here only its `path` matters.
vi.mock('../../components/markdown/MarkdownDoc', () => ({
  MarkdownDoc: ({ path }: { path: string }) => <div data-testid="markdown-doc">{path}</div>,
}));

const projectTabs = () => screen.getByRole('navigation', { name: 'Project tabs' });

describe('Studio module flag', () => {
  it('shows the Studio tab only when the module is on', async () => {
    const { unmount } = renderAt('/p/game', { 'projects/game/project.json': meta() });
    await screen.findByRole('heading', { name: 'Game' });
    expect(within(projectTabs()).queryByRole('link', { name: 'Studio' })).not.toBeInTheDocument();
    unmount();

    renderAt('/p/game', { 'projects/game/project.json': meta({ modules: { studio: true } }) });
    await screen.findByRole('heading', { name: 'Game' });
    expect(within(projectTabs()).getByRole('link', { name: 'Studio' })).toHaveAttribute('href', '/p/game/studio');
  });
});

describe('Studio first run', () => {
  const project = { 'projects/game/project.json': meta({ modules: { studio: true } }) };

  it('explains Studio and writes the chosen starter kit', async () => {
    const user = userEvent.setup();
    const { storage } = renderAt('/p/game/studio', project);
    await screen.findByRole('heading', { name: 'Set up Studio' });
    // the starter kits are a separate chunk, loaded when this screen needs them
    await user.click(await screen.findByRole('radio', { name: /Video channel/ }));
    await user.click(screen.getByRole('button', { name: 'Set up Studio' }));

    // Once studio.json exists the studio opens on the productions board.
    await screen.findByRole('navigation', { name: 'Studio sections' });
    const kit = buildKit('video', 'en')!.files;
    for (const [rel, text] of Object.entries(kit)) {
      expect(await storage.readText(`projects/game/studio/${rel}`)).toBe(text);
    }
    expect(await screen.findByRole('heading', { name: 'No productions yet' })).toBeInTheDocument();
  });

  it('never overwrites files that are already there', async () => {
    const user = userEvent.setup();
    const { storage } = renderAt('/p/game/studio', {
      ...project,
      'projects/game/studio/instructions.md': '# My own instructions\n',
      'projects/game/studio/lessons.json': '{"schema":1,"lessons":[],"mine":true}\n',
    });
    await screen.findByRole('radio', { name: /Blank/ });
    await user.click(await screen.findByRole('button', { name: 'Set up Studio' }));
    await screen.findByRole('navigation', { name: 'Studio sections' });
    expect(await storage.readText('projects/game/studio/instructions.md')).toBe('# My own instructions\n');
    expect(await storage.readText('projects/game/studio/lessons.json')).toContain('"mine":true');
    expect(await storage.readText('projects/game/studio/studio.json')).toContain('"kit": "blank"');
  });
});

describe('Studio shell', () => {
  it('marks the current section in the section navigation', async () => {
    renderAt(`/p/${SLUG}/studio/setup`, studioFiles());
    const nav = await screen.findByRole('navigation', { name: 'Studio sections' });
    expect(within(nav).getByRole('link', { name: 'Setup' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Productions' })).not.toHaveAttribute('aria-current');
  });

  it('shows an error with a way to fix a broken studio.json, and never overwrites it', async () => {
    const user = userEvent.setup();
    const files = { ...studioFiles(), [`${STUDIO}/studio.json`]: '{ "schema": 1, broken' };
    const { storage } = renderAt(`/p/${SLUG}/studio`, files);
    expect(await screen.findByRole('heading', { name: 'studio.json could not be read' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Edit studio.json as text' }));
    const box = await screen.findByRole('textbox', { name: 'studio.json text' });
    expect(box).toHaveValue('{ "schema": 1, broken');
    // typing more broken JSON writes nothing; Save stays off until the text is a valid studio.json
    await user.type(box, ' still');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(await storage.readText(`${STUDIO}/studio.json`)).toBe('{ "schema": 1, broken');
    await user.clear(box);
    await user.click(box);
    await user.paste(JSON.stringify({ schema: 1, formats: [{ id: 'post', name: 'Post', stages: [{ id: 'draft', name: 'Draft' }] }] }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(JSON.parse((await storage.readText(`${STUDIO}/studio.json`))!).formats[0].id).toBe('post'));
  });
});

describe('Productions board', () => {
  it('groups productions by stage and keeps unknown ones in Other', async () => {
    renderAt(
      `/p/${SLUG}/studio`,
      studioFiles({
        'harbor-lights': { schema: 1, title: 'Harbor lights', format: 'episode', status: 'active', stage: 'outline', created: '2026-11-01' },
        'night-market': {
          schema: 1,
          title: 'Night market',
          format: 'episode',
          status: 'active',
          stage: 'script',
          created: '2026-11-02',
          stages: { script: { state: 'review' } },
        },
        'old-pier': { schema: 1, title: 'Old pier', format: 'radio', status: 'active', stage: 'x', created: '2026-11-03' },
        'paused-one': { schema: 1, title: 'Paused one', format: 'episode', status: 'paused', stage: 'gone', created: '2026-11-04' },
        archived: { schema: 1, title: 'Archived one', format: 'episode', status: 'archived', stage: 'record', created: '2026-11-04' },
      }),
    );
    const outline = await screen.findByRole('region', { name: 'Outline' });
    expect(within(outline).getByRole('link', { name: 'Harbor lights' })).toHaveAttribute('href', `/p/${SLUG}/studio/productions/harbor-lights`);
    const script = screen.getByRole('region', { name: 'Script' });
    expect(within(script).getByText('Awaiting approval')).toBeInTheDocument();
    const other = screen.getByRole('region', { name: 'Other' });
    expect(within(other).getByRole('link', { name: 'Old pier' })).toBeInTheDocument();
    expect(within(other).getByText('Unknown format')).toBeInTheDocument();
    expect(within(other).getByRole('link', { name: 'Paused one' })).toBeInTheDocument();
    expect(within(other).getByText('Unknown stage')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Archived one' })).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Archived' }));
    expect(within(screen.getByRole('region', { name: 'Record' })).getByRole('link', { name: 'Archived one' })).toBeInTheDocument();
  });

  it('switches between formats', async () => {
    const user = userEvent.setup();
    renderAt(
      `/p/${SLUG}/studio`,
      studioFiles({ short: { schema: 1, title: 'Short one', format: 'clip', status: 'active', stage: 'cut', created: '2026-11-01' } }),
    );
    await screen.findByRole('region', { name: 'Outline' });
    await user.selectOptions(screen.getByLabelText('Format'), 'clip');
    expect(within(await screen.findByRole('region', { name: 'Cut' })).getByRole('link', { name: 'Short one' })).toBeInTheDocument();
  });

  it('creates a production from its format and templates and opens it', async () => {
    const user = userEvent.setup();
    const { storage } = renderAt(`/p/${SLUG}/studio`, studioFiles());
    await user.click(await screen.findByRole('button', { name: 'New production' }));
    const dialog = screen.getByRole('dialog', { name: 'New production' });
    await user.type(within(dialog).getByLabelText('Title'), 'Harbor Lights');
    expect(within(dialog).getByText('Folder: productions/harbor-lights-2')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Summary'), 'Why the harbor glows at night');
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(`/p/${SLUG}/studio/productions/harbor-lights-2`));
    const dir = `${STUDIO}/productions/harbor-lights-2`;
    const created = await readJson(storage, `${dir}/production.json`);
    expect(created).toMatchObject({ schema: 1, title: 'Harbor Lights', format: 'episode', status: 'active', stage: 'outline', summary: 'Why the harbor glows at night' });
    expect(await storage.readText(`${dir}/outline.md`)).toBe('# Outline: Harbor Lights\n\nFormat: Episode\n');
    expect(await storage.readText(`${dir}/script.md`)).toBe('# Script\n');
    expect(await screen.findByRole('heading', { name: 'Harbor Lights', level: 2 })).toBeInTheDocument();
  });
});
