// Studio in GitHub (PWA) mode: the whole flow runs through the `Storage` interface against GitHubStorage and a fake
// GitHub, never through the local API. First-run kit setup, a new production walked up to an approved gate and an
// image uploaded to a character set all end up as drafts in the changes list, ready to publish as one commit.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clear, createStore } from 'idb-keyval';
import { GitHubStorage } from '../../storage/github';
import { FakeGitHub } from '../../storage/github/fakeGitHub';
import { meta, renderWith } from '../project-shared/testUtils';
import { buildKit } from '../../../shared/studio/kits/index.mjs';

vi.mock('../../components/markdown/MarkdownDoc', () => ({
  MarkdownDoc: ({ path }: { path: string }) => <div data-testid="markdown-doc">{path}</div>,
}));

const STUDIO = 'projects/game/studio';

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => 'blob:test');
  URL.revokeObjectURL = vi.fn();
});

beforeEach(async () => {
  localStorage.setItem('hq.lang', 'en');
  for (const [db, store] of [
    ['hq-github-base', 'base'],
    ['hq-github-blobs', 'blobs'],
    ['hq-github-drafts', 'drafts'],
  ]) {
    await clear(createStore(db, store));
  }
});

function setup() {
  const gh = new FakeGitHub({ files: { 'content/projects/game/project.json': meta({ modules: { studio: true } }) } });
  const urls: string[] = [];
  const fetch: typeof gh.fetch = (input, init) => {
    urls.push(String(input));
    return gh.fetch(input, init);
  };
  const storage = new GitHubStorage({ owner: gh.owner, repo: gh.repo, branch: gh.branch, contentDir: 'content', token: 'test-token' }, { fetch });
  return { gh, storage, urls };
}

const stage = (name: string) => screen.getByRole('heading', { name: new RegExp(`${name}$`), level: 4 }).closest('li')!;
const actions = (name: string) => within(stage(name)).getByRole('group', { name: `Actions for ${name}` });

describe('Studio on GitHubStorage', () => {
  it('sets up a kit, runs a production to an approved gate and stores a set image, all as drafts', async () => {
    const user = userEvent.setup();
    const { gh, storage, urls } = setup();
    renderWith(storage, '/p/game/studio');

    // first run: the starter kit
    await user.click(await screen.findByRole('radio', { name: /Video channel/ }));
    await user.click(screen.getByRole('button', { name: 'Set up Studio' }));
    await screen.findByRole('navigation', { name: 'Studio sections' });

    // a production of the short format
    await user.click(await screen.findByRole('button', { name: 'Start the first production' }));
    const dialog = screen.getByRole('dialog', { name: 'New production' });
    await user.type(within(dialog).getByLabelText('Title'), 'Dawn walk');
    await user.selectOptions(within(dialog).getByLabelText('Format'), 'short');
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/p/game/studio/productions/dawn-walk'));
    await screen.findByRole('heading', { name: 'Dawn walk', level: 2 });

    // brief -> done, script -> review -> approved by the person
    await user.click(within(actions('Brief')).getByRole('button', { name: 'Start (Brief)' }));
    await user.click(within(actions('Brief')).getByRole('button', { name: 'Finish (Brief)' }));
    await user.click(within(actions('Script')).getByRole('button', { name: 'Start (Script)' }));
    await user.click(within(actions('Script')).getByRole('button', { name: 'Request approval (Script)' }));
    await user.click(within(actions('Script')).getByRole('button', { name: 'Approve (Script)' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Approve Script?' })).getByRole('button', { name: 'Approve Script' }));
    const productionPath = `${STUDIO}/productions/dawn-walk/production.json`;
    await waitFor(async () => expect(JSON.parse((await storage.readText(productionPath))!).stages.script.state).toBe('approved'));
    // the stage pointer moved on to the next open stage
    expect(JSON.parse((await storage.readText(productionPath))!)).toMatchObject({ stage: 'edit', status: 'active', stages: { brief: { state: 'done' } } });

    // a character set with an image
    await user.click(within(screen.getByRole('navigation', { name: 'Studio sections' })).getByRole('link', { name: 'Characters' }));
    await user.click(await screen.findByRole('button', { name: 'Create the first character' }));
    await user.type(within(screen.getByRole('dialog', { name: 'New character' })).getByLabelText('Name'), 'Host');
    await user.click(within(screen.getByRole('dialog', { name: 'New character' })).getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/p/game/studio/characters/host'));
    const input = await waitFor(() => {
      const el = document.querySelector<HTMLInputElement>('input[type="file"]');
      if (!el) throw new Error('no file input yet');
      return el;
    });
    await user.upload(input, new File([new Uint8Array([137, 80, 78, 71])], 'Front.png', { type: 'image/png' }));
    await waitFor(async () => expect(await storage.readBytes(`${STUDIO}/characters/host/front.png`)).toEqual(new Uint8Array([137, 80, 78, 71])));
    await waitFor(async () => expect(JSON.parse((await storage.readText(`${STUDIO}/characters/host/character.json`))!).images).toMatchObject([{ file: 'front.png' }]));

    // everything is an unpublished draft, nothing was committed yet
    const changes = await storage.changes();
    expect(changes.every((c) => c.kind === 'added')).toBe(true);
    const paths = changes.map((c) => c.path);
    const kit = Object.keys(buildKit('video', 'en')!.files).map((rel) => `${STUDIO}/${rel}`);
    expect(paths).toEqual(
      expect.arrayContaining([
        ...kit,
        productionPath,
        `${STUDIO}/productions/dawn-walk/script.md`,
        `${STUDIO}/characters/host/character.json`,
        `${STUDIO}/characters/host/front.png`,
      ]),
    );
    expect(paths.every((p) => p.startsWith(`${STUDIO}/`))).toBe(true);
    expect(gh.apiCommitCount).toBe(0);
    // only GitHub was asked, never the local API
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every((u) => u.startsWith('https://api.github.com/'))).toBe(true);

    // and it publishes as one commit
    expect(await storage.publish('Studio')).toMatchObject({ ok: true, pushed: true });
    expect(gh.bytesAt(`content/${STUDIO}/characters/host/front.png`)).toEqual(new Uint8Array([137, 80, 78, 71]));
    expect(await storage.changes()).toEqual([]);
  });
});
