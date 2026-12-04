import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from '../../project-shared/testUtils';
import { readJson, SLUG, STUDIO, studioFiles } from '../testFixtures';

vi.mock('../../../components/markdown/MarkdownDoc', () => ({
  MarkdownDoc: ({ path }: { path: string }) => <div data-testid="markdown-doc">{path}</div>,
}));

const CONFIG = `${STUDIO}/studio.json`;

function open() {
  const user = userEvent.setup();
  const utils = renderAt(`/p/${SLUG}/studio/setup`, studioFiles());
  return { user, ...utils, read: () => readJson(utils.storage, CONFIG) };
}

const format = (name: string) => screen.getByRole('region', { name });

describe('SetupPage formats editor', () => {
  it('renames and adds items without changing ids, and keeps unknown keys', async () => {
    const { user, read } = open();
    await screen.findByRole('region', { name: 'Episode' });
    const episode = format('Episode');
    const name = within(episode).getByLabelText('Format name');
    await user.clear(name);
    await user.type(name, 'Long episode');

    await user.click(within(format('Long episode')).getByRole('button', { name: 'Show settings of Outline' }));
    const stageName = within(format('Long episode')).getByLabelText('Stage name');
    await user.clear(stageName);
    await user.type(stageName, 'Plan');
    await user.click(within(format('Long episode')).getByRole('switch', { name: 'Needs approval' }));

    await user.type(within(format('Long episode')).getByLabelText('Name of the new stage'), 'Voice Over{Enter}');
    await user.type(within(format('Long episode')).getByLabelText('Name of the new deliverable'), 'Thumbnail{Enter}');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(async () => expect((await read()).formats[0].name).toBe('Long episode'));
    const saved = await read();
    expect(saved.futureSetting).toEqual({ keep: true });
    expect(saved.formats[0].id).toBe('episode');
    expect(saved.formats[0].customFormatKey).toBe('kept');
    expect(saved.formats[0].stages.map((s: { id: string }) => s.id)).toEqual(['outline', 'script', 'record', 'voice-over']);
    expect(saved.formats[0].stages[0]).toMatchObject({ id: 'outline', name: 'Plan', gate: true, checklist: ['Hook written', 'Sources listed'] });
    expect(saved.formats[0].stages[1].customStageKey).toBe(1);
    expect(saved.formats[0].deliverables).toEqual([
      { id: 'main', name: 'Main cut', spec: '16:9' },
      { id: 'thumbnail', name: 'Thumbnail' },
    ]);
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('shows problems next to the field and does not save an invalid config', async () => {
    const { user, storage } = open();
    const before = await storage.readText(CONFIG);
    await screen.findByRole('region', { name: 'Episode' });
    await user.clear(within(format('Episode')).getByLabelText('Format name'));
    expect(screen.getByText('Enter a name.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'You have unsaved changes.' })).getByText('Fix 1 problem before saving.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    const files = screen.getAllByLabelText('File name')[0];
    await user.clear(files);
    await user.type(files, 'cut.mp4');
    expect(screen.getByText('Enter a plain text file name such as script.md.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(within(format('Episode')).getByLabelText('Format name')).toHaveValue('Episode');
    expect(await storage.readText(CONFIG)).toBe(before);
  });

  it('guards an unsaved draft: in-app links ask first, closing the tab asks the browser', async () => {
    const { user } = open();
    await screen.findByRole('region', { name: 'Episode' });
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(unload()).toBe(false); // nothing to lose yet
    await user.type(within(format('Episode')).getByLabelText('Format name'), ' 2');
    expect(screen.getByRole('region', { name: 'You have unsaved changes.' })).toBeInTheDocument();
    expect(unload()).toBe(true);

    await user.click(screen.getByRole('link', { name: 'Productions' }));
    const ask = screen.getByRole('dialog', { name: 'Leave without saving?' });
    expect(screen.getByTestId('location')).toHaveTextContent(`/p/${SLUG}/studio/setup`);
    await user.click(within(ask).getByRole('button', { name: 'Stay on this page' }));
    expect(within(format('Episode 2')).getByLabelText('Format name')).toHaveValue('Episode 2');

    await user.click(screen.getByRole('link', { name: 'Productions' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Leave without saving?' })).getByRole('button', { name: 'Discard and leave' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/p/${SLUG}/studio`)); // the board
    expect(unload()).toBe(false);
  });

  it('asks before removing a stage that productions use, and says how many', async () => {
    const { user, read } = open();
    await screen.findByRole('region', { name: 'Episode' });
    await user.click(within(format('Episode')).getByRole('button', { name: 'Remove Record' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); // unused: removed right away

    await user.click(within(format('Episode')).getByRole('button', { name: 'Remove Outline' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove the stage Outline?' });
    expect(dialog).toHaveTextContent('1 production uses this stage.');
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(async () => expect((await read()).formats[0].stages.map((s: { id: string }) => s.id)).toEqual(['script']));
    // The artefact that pointed at the removed stage no longer does.
    expect((await read()).formats[0].artifacts[0]).toEqual({ file: 'outline.md', title: 'Outline', template: 'outline' });

    await user.click(within(format('Episode')).getByRole('button', { name: 'Remove Episode' }));
    expect(screen.getByRole('dialog', { name: 'Remove Episode?' })).toHaveTextContent('1 production uses this format.');
  });

  it('adds a format whose id comes from its name', async () => {
    const { user, read } = open();
    await screen.findByRole('region', { name: 'Episode' });
    await user.type(screen.getByLabelText('Name of the new format'), 'Episode{Enter}');
    const added = screen.getAllByRole('region', { name: 'Episode' })[1];
    expect(within(added).getByText('id: episode-2')).toBeInTheDocument();
    expect(within(added).getByText('Add at least one stage to this format.')).toBeInTheDocument();
    await user.type(within(added).getByLabelText('Name of the new stage'), 'Draft{Enter}');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(async () => expect((await read()).formats[2]).toEqual({ id: 'episode-2', name: 'Episode', stages: [{ id: 'draft', name: 'Draft' }] }));
  });
});

describe('SetupPage storage and text editor', () => {
  it('measures the studio folder', async () => {
    open();
    const storage = await screen.findByRole('region', { name: 'Storage' });
    expect(storage).toHaveTextContent('Studio keeps only text files');
    await waitFor(() => expect(within(storage).getByRole('meter', { name: 'Studio folder usage' })).toBeInTheDocument());
    expect(storage).toHaveTextContent(/of 100 MB \(0%\)/);
  });

  it('edits studio.json as a draft: nothing is written while typing, broken JSON and problems cannot be saved', async () => {
    const { user, storage } = open();
    await screen.findByRole('region', { name: 'Episode' });
    const before = await storage.readText(CONFIG);
    await user.click(screen.getByRole('button', { name: 'Open text editor' }));
    const box = screen.getByRole('textbox', { name: 'studio.json text' });
    expect(box).toHaveValue(before);

    await user.type(box, '{{', { initialSelectionStart: 1, initialSelectionEnd: 1 });
    expect(await storage.readText(CONFIG)).toBe(before); // never saved as you type
    expect(screen.getByText(/The JSON is not valid/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    // Valid JSON that is not a valid studio.json: the problems are listed, Save stays off.
    await user.clear(box);
    await user.click(box);
    await user.paste('{"schema":1,"formats":[]}');
    expect(screen.getByText('Fix these problems before saving:')).toBeInTheDocument();
    expect(screen.getByText('Add at least one format.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(await storage.readText(CONFIG)).toBe(before);

    // A valid edit is saved with Save.
    const next = JSON.parse(before!);
    next.formats[0].name = 'Renamed by hand';
    await user.clear(box);
    await user.click(box);
    await user.paste(JSON.stringify(next, null, 2));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(JSON.parse((await storage.readText(CONFIG))!).formats[0].name).toBe('Renamed by hand'));
  });

  it('never overwrites a studio.json that changed elsewhere while the draft was open', async () => {
    const { user, storage, read } = open();
    await screen.findByRole('region', { name: 'Episode' });
    await user.click(screen.getByRole('button', { name: 'Open text editor' }));
    const box = screen.getByRole('textbox', { name: 'studio.json text' });
    const mine = JSON.parse((box as HTMLTextAreaElement).value);
    mine.formats[0].name = 'Mine';
    await user.clear(box);
    await user.click(box);
    await user.paste(JSON.stringify(mine));
    // the assistant (MCP) changes the file in the meantime
    const theirs = await read();
    theirs.pinned = ['from-the-assistant'];
    await storage.writeText(CONFIG, JSON.stringify(theirs, null, 2));
    expect(await screen.findByText(/changed elsewhere while you were editing/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Load the latest version (drops my edits)' }));
    expect(JSON.parse((screen.getByRole('textbox', { name: 'studio.json text' }) as HTMLTextAreaElement).value).pinned).toEqual([
      'from-the-assistant',
    ]);
    expect((await read()).pinned).toEqual(['from-the-assistant']);
  });
});

describe('SetupPage assistant guidance switch', () => {
  it('is off (locked) by default and writes agentGuidance when switched', async () => {
    const { user, read } = open();
    const toggle = await screen.findByRole('switch', { name: 'Let the assistant edit instructions and pinned context' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(toggle).toHaveAccessibleDescription(/Off by default/);
    await user.click(toggle);
    await waitFor(async () => expect((await read()).agentGuidance).toBe('open'));
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    await user.click(toggle);
    await waitFor(async () => expect((await read()).agentGuidance).toBe('locked'));
  });
});

describe('SetupPage formats editor and outside changes', () => {
  it('keeps a pin the assistant added while the formats draft was open, and refuses when the formats changed', async () => {
    const { user, storage, read } = open();
    await screen.findByRole('region', { name: 'Episode' });
    const name = within(format('Episode')).getByLabelText('Format name');
    await user.clear(name);
    await user.type(name, 'Long episode');
    // an outside change to another part of studio.json
    const outside = await read();
    outside.pinned = ['style'];
    await storage.writeText(CONFIG, JSON.stringify(outside, null, 2));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(async () => expect((await read()).formats[0].name).toBe('Long episode'));
    expect((await read()).pinned).toEqual(['style']);

    // now the formats themselves change elsewhere while a new draft is open
    await user.type(within(format('Long episode')).getByLabelText('Format name'), '!');
    const changed = await read();
    changed.formats[0].description = 'Set by the assistant';
    await storage.writeText(CONFIG, JSON.stringify(changed, null, 2));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/The formats changed elsewhere/)).toBeInTheDocument();
    expect((await read()).formats[0]).toMatchObject({ name: 'Long episode', description: 'Set by the assistant' });
  });
});
