import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt, renderWith } from '../../project-shared/testUtils';
import { production, RacingStorage, readJson, SLUG, STUDIO, studioFiles } from '../testFixtures';

vi.mock('../../../components/markdown/MarkdownDoc', () => ({
  MarkdownDoc: ({ path, assetsDir }: { path: string; assetsDir?: string }) => (
    <div data-testid="markdown-doc">
      {path} | {assetsDir}
    </div>
  ),
}));

const DIR = `${STUDIO}/productions/harbor-lights`;
const PATH = `${DIR}/production.json`;
const at = `/p/${SLUG}/studio/productions/harbor-lights`;

function open(files = studioFiles()) {
  const user = userEvent.setup();
  const utils = renderAt(at, files);
  return { user, ...utils, read: () => readJson(utils.storage, PATH) };
}

const stage = (name: string) => screen.getByRole('heading', { name: new RegExp(`${name}$`), level: 4 }).closest('li')!;
const actions = (name: string) => within(stage(name)).getByRole('group', { name: `Actions for ${name}` });

describe('ProductionPage stages', () => {
  it('walks the pipeline: finish, request approval, approve with a confirmation, then the next stage', async () => {
    const { user, read } = open();
    await screen.findByRole('heading', { name: 'Harbor lights', level: 2 });
    expect(screen.getByRole('region', { name: 'Next step' })).toHaveTextContent('Outline is in progress.');

    await user.click(within(actions('Outline')).getByRole('button', { name: 'Finish (Outline)' }));
    await waitFor(async () => expect((await read()).stages.outline.state).toBe('done'));
    // The Finish button is gone with the new state: focus stays at the stage, and the change is announced.
    await waitFor(() => expect(within(stage('Outline')).getByRole('heading', { level: 4 })).toHaveFocus());
    expect(within(stage('Outline')).getByRole('status')).toHaveTextContent('Outline: Done');
    // A stage after the gated Script stage cannot start (or be skipped) until Script is approved. The buttons stay
    // focusable and say why (aria-describedby), and a click does nothing.
    const recordStart = within(actions('Record')).getByRole('button', { name: 'Start (Record)' });
    expect(recordStart).toHaveAttribute('aria-disabled', 'true');
    expect(within(actions('Record')).getByRole('button', { name: 'Skip (Record)' })).toHaveAttribute('aria-disabled', 'true');
    expect(recordStart).toHaveAccessibleDescription('Waiting for approval of Script');
    await user.click(recordStart);
    expect((await read()).stages.record).toBeUndefined();

    await user.click(within(actions('Script')).getByRole('button', { name: 'Start (Script)' }));
    await user.click(within(actions('Script')).getByRole('button', { name: 'Request approval (Script)' }));
    await waitFor(async () => expect((await read()).stages.script.state).toBe('review'));
    expect(screen.getByRole('region', { name: 'Next step' })).toHaveTextContent('Script is waiting for your approval.');

    // Approve is the human decision: it needs the confirmation that names the stage.
    await user.click(within(actions('Script')).getByRole('button', { name: 'Approve (Script)' }));
    const confirm = screen.getByRole('dialog', { name: 'Approve Script?' });
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect((await read()).stages.script.state).toBe('review');

    await user.click(within(actions('Script')).getByRole('button', { name: 'Approve (Script)' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Approve Script?' })).getByRole('button', { name: 'Approve Script' }));
    await waitFor(async () => expect((await read()).stages.script).toMatchObject({ state: 'approved' }));
    await waitFor(() => expect(within(stage('Script')).getByRole('heading', { level: 4 })).toHaveFocus());
    expect((await read()).stages.script.approvedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    await user.click(within(screen.getByRole('region', { name: 'Next step' })).getByRole('button', { name: 'Start Record' }));
    await waitFor(async () => expect(await read()).toMatchObject({ stage: 'record', stages: { record: { state: 'doing' } } }));
    expect((await read()).futureField).toEqual({ keep: true });
  });

  it('ticks checklist items and keeps a stage note', async () => {
    const { user, read } = open();
    await screen.findByRole('heading', { name: 'Harbor lights', level: 2 });
    await user.click(within(stage('Outline')).getByRole('checkbox', { name: 'Sources listed' }));
    await waitFor(async () => expect((await read()).stages.outline.checks).toEqual(['Sources listed']));
    // the counter is spelled out for screen readers
    expect(within(stage('Outline')).getByText(/^1 of \d+ checks done$/)).toHaveClass('visually-hidden');
    expect(within(stage('Outline')).getByRole('checkbox', { name: 'Sources listed' })).toBeChecked();

    await user.type(within(stage('Outline')).getByLabelText('Note'), 'Ask about the lighthouse');
    await user.tab();
    await waitFor(async () => expect((await read()).stages.outline).toEqual({ state: 'doing', checks: ['Sources listed'], note: 'Ask about the lighthouse' }));
  });
});

describe('ProductionPage and outside changes', () => {
  it('keeps an assistant change made between the read and the write of a stage action, and applies the action too', async () => {
    const storage = new RacingStorage(studioFiles());
    const user = userEvent.setup();
    renderWith(storage, at);
    await screen.findByRole('heading', { name: 'Harbor lights', level: 2 });
    // The MCP server appends a log entry right after the app read production.json for its save.
    storage.race(PATH, (text) => {
      const p = JSON.parse(text!);
      p.log = [...(p.log ?? []), { at: '2026-12-05T10:00:00.000Z', by: 'agent', text: 'Drafted the outline' }];
      return JSON.stringify(p, null, 2);
    });
    await user.click(within(actions('Outline')).getByRole('button', { name: 'Finish (Outline)' }));
    await waitFor(async () => expect((await readJson(storage, PATH)).stages.outline.state).toBe('done'));
    const saved = await readJson(storage, PATH);
    expect(saved.log).toEqual([expect.objectContaining({ by: 'agent', text: 'Drafted the outline' })]);
    expect(storage.outsideWrites).toBe(1);
  });

  it('says so when production.json keeps changing elsewhere, and writes nothing of its own', async () => {
    const storage = new RacingStorage(studioFiles());
    const user = userEvent.setup();
    renderWith(storage, at);
    await screen.findByRole('heading', { name: 'Harbor lights', level: 2 });
    storage.race(PATH, (text) => JSON.stringify({ ...JSON.parse(text!), summary: `agent ${Math.random()}` }), 1000);
    await user.click(within(actions('Outline')).getByRole('button', { name: 'Finish (Outline)' }));
    expect(await screen.findByText(/production.json was not saved because it kept changing elsewhere/)).toBeInTheDocument();
    expect((await readJson(storage, PATH)).stages.outline.state).toBe('doing');
  });
});

describe('ProductionPage details', () => {
  it('edits deliverables, asset links and the log, keeping unknown keys', async () => {
    const { user, read } = open();
    await screen.findByRole('heading', { name: 'Harbor lights', level: 2 });

    const deliverables = screen.getByRole('region', { name: 'Deliverables' });
    await user.click(within(deliverables).getByRole('checkbox', { name: 'Main cut is ready' }));
    await user.type(within(deliverables).getByLabelText('URL (Main cut)'), 'https://video.example/watch{Enter}');
    await waitFor(async () => expect((await read()).deliverables).toEqual({ main: { done: true, url: 'https://video.example/watch' } }));

    const assets = screen.getByRole('region', { name: 'External files' });
    expect(assets).toHaveTextContent('not stored in the repo');
    await user.click(within(assets).getByRole('button', { name: 'Link a file' }));
    const dialog = screen.getByRole('dialog', { name: 'Link a file' });
    await user.type(within(dialog).getByLabelText('Link or path'), '/media/harbor/final.mov');
    await user.type(within(dialog).getByLabelText('Name'), 'Final render');
    await user.type(within(dialog).getByLabelText('Kind'), 'render');
    await user.type(within(dialog).getByLabelText('Size'), '2 GB');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () =>
      expect((await read()).assets).toEqual([{ id: 'a-1', kind: 'render', label: 'Final render', uri: '/media/harbor/final.mov', size: '2 GB' }]),
    );

    await user.click(within(assets).getByRole('button', { name: 'Edit Final render' }));
    const edit = screen.getByRole('dialog', { name: 'Edit Final render' });
    await user.clear(within(edit).getByLabelText('Size'));
    await user.click(within(edit).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await read()).assets[0]).not.toHaveProperty('size'));

    await user.click(within(assets).getByRole('button', { name: 'Remove Final render' }));
    await waitFor(async () => expect((await read()).assets ?? []).toEqual([]));

    const activity = screen.getByRole('region', { name: 'Activity' });
    await user.type(within(activity).getByLabelText('Add a note to the activity'), 'Picked the harbor angle');
    await user.click(within(activity).getByRole('button', { name: 'Add note' }));
    await waitFor(async () => expect((await read()).log).toEqual([expect.objectContaining({ by: 'user', text: 'Picked the harbor angle' })]));
    expect(within(activity).getByText('Picked the harbor angle')).toBeInTheDocument();

    const saved = await read();
    expect(saved.futureField).toEqual({ keep: true });
  });

  it('edits the title, status and dates', async () => {
    const { user, read } = open();
    await screen.findByRole('heading', { name: 'Harbor lights', level: 2 });
    await user.click(screen.getByRole('button', { name: 'Edit title' }));
    const title = screen.getByRole('textbox', { name: 'Title' });
    await user.clear(title);
    await user.type(title, 'Harbor lights at dawn{Enter}');
    await waitFor(async () => expect((await read()).title).toBe('Harbor lights at dawn'));

    await user.selectOptions(screen.getByLabelText('Status'), 'paused');
    await waitFor(async () => expect((await read()).status).toBe('paused'));
    expect(screen.getByRole('region', { name: 'Next step' })).toHaveTextContent('paused');
  });

  it('shows the production files with editors and adds a new file', async () => {
    const files = { ...studioFiles(), [`${DIR}/outline.md`]: '# Outline\n', [`${DIR}/notes.txt`]: 'loose' };
    const { user, storage } = open(files);
    const panel = await screen.findByRole('region', { name: 'Files' });
    const tabs = within(panel).getByRole('tablist', { name: 'Production files' });
    expect(within(tabs).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Outline', 'Script', 'notes.txt']);
    expect(within(panel).getByTestId('markdown-doc')).toHaveTextContent(`${DIR}/outline.md | ${DIR}/assets`);

    await user.click(within(panel).getByRole('button', { name: 'Add file' }));
    const dialog = screen.getByRole('dialog', { name: 'Add file' });
    await user.type(within(dialog).getByLabelText('File name'), 'cut.mp4');
    await user.click(within(dialog).getByRole('button', { name: 'Add file' }));
    expect(within(dialog).getByText(/cannot be stored here/)).toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText('File name'));
    await user.type(within(dialog).getByLabelText('File name'), 'shots.md');
    await user.click(within(dialog).getByRole('button', { name: 'Add file' }));
    await waitFor(async () => expect(await storage.readText(`${DIR}/shots.md`)).toBe('# shots\n\n'));
    expect(await within(panel).findByRole('tab', { name: 'shots.md', selected: true })).toBeInTheDocument();
  });

  it('lists text files in sub-folders as tabs and shows the images and any other file of the folder', async () => {
    const files = {
      ...studioFiles(),
      [`${DIR}/notes/sources.csv`]: 'a,b',
      [`${DIR}/assets/frame.png`]: new Uint8Array([137, 80, 78, 71]) as unknown as string,
      [`${DIR}/raw/take.mov`]: 'x',
    };
    open(files);
    const panel = await screen.findByRole('region', { name: 'Files' });
    expect(within(panel).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Outline', 'Script', 'notes/sources.csv']);
    const images = screen.getByRole('region', { name: 'Images' });
    expect(within(images).getByText('assets/frame.png')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Other files' })).getByText('raw/take.mov')).toBeInTheDocument();
  });

  it('picks visual and character sets, showing ids whose folder is gone', async () => {
    const files = {
      ...studioFiles({ 'harbor-lights': production({ characters: ['ghost'] }) }),
      [`${STUDIO}/visuals/night/visual.json`]: '{"schema":1,"name":"Night palette"}',
      [`${STUDIO}/characters/host/character.json`]: '{"schema":1,"name":"The host"}',
    };
    const { user, read } = open(files);
    const sets = await screen.findByRole('region', { name: 'Sets' });
    await waitFor(() => expect(within(sets).getByRole('checkbox', { name: 'The host (host)' })).toBeInTheDocument());
    expect(within(sets).getByRole('checkbox', { name: 'ghost (folder missing)' })).toBeChecked();
    await user.selectOptions(within(sets).getByLabelText('Visual set'), 'night');
    await user.click(within(sets).getByRole('checkbox', { name: 'The host (host)' }));
    await waitFor(async () => expect(await read()).toMatchObject({ visual: 'night', characters: ['ghost', 'host'] }));
  });

  it('deletes the production after a confirmation', async () => {
    const { user, storage } = open();
    await screen.findByRole('heading', { name: 'Harbor lights', level: 2 });
    await user.click(screen.getByRole('button', { name: 'Delete production' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Delete Harbor lights?' })).getByRole('button', { name: 'Delete production' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(`/p/${SLUG}/studio`));
    expect(await storage.list(DIR)).toEqual([]);
  });
});
