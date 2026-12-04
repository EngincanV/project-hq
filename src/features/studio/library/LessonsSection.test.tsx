import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { LessonsSection } from './index';
import { RacingStorage } from '../testFixtures';
import { readJson, renderSection, STUDIO } from './testUtils';

const FILE = `${STUDIO}/lessons.json`;
const routes = ['/p/:slug/studio/lessons'];
const at = '/p/demo/studio/lessons';

const seed = () => ({
  [FILE]: JSON.stringify({
    schema: 1,
    owner: 'kept',
    lessons: [
      { id: 'l-1', text: 'Open with the question.', area: 'script', status: 'active', date: '2026-11-02', extra: 1 },
      { id: 'l-2', text: 'Open with the answer instead.', area: 'script', status: 'proposed', date: '2026-11-20', source: 'ep-3', supersedes: 'l-1' },
      { id: 'l-3', text: 'Keep thumbnails to three words.', area: 'packaging', status: 'active', date: '2026-11-05' },
      { id: 'l-4', text: 'Old colour rule.', area: 'visual', status: 'retired', date: '2026-10-01' },
    ],
  }),
});

const lessons = async (storage: Parameters<typeof readJson>[0]) =>
  (await readJson(storage, FILE)).lessons as { id: string; status: string; text: string; area?: string; extra?: number }[];
const actions = (text: string) => screen.getByRole('group', { name: `Lesson: ${text}` });

describe('LessonsSection', () => {
  it('groups lessons and explains what accepting a superseding proposal does', async () => {
    renderSection(<LessonsSection />, routes, at, seed());
    expect(await screen.findByRole('heading', { name: /Proposed/ })).toBeInTheDocument();
    expect(screen.getByText('Replaces l-1: "Open with the question". Accepting this retires it.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ep-3' })).toHaveAttribute('href', '/p/demo/studio/productions/ep-3');
    // Retired lessons are collapsed by default.
    expect(screen.queryByText('Old colour rule.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show retired (1)' }));
    expect(screen.getByText('Old colour rule.')).toBeInTheDocument();
  });

  it('accepting a proposal retires the lesson it supersedes and keeps unknown keys', async () => {
    const { storage } = renderSection(<LessonsSection />, routes, at, seed());
    fireEvent.click(within(await screen.findByRole('group', { name: 'Lesson: Open with the answer instead.' })).getByRole('button', { name: 'Accept' }));
    await waitFor(async () => expect((await lessons(storage)).find((l) => l.id === 'l-2')?.status).toBe('active'));
    const list = await lessons(storage);
    expect(list.find((l) => l.id === 'l-1')).toMatchObject({ status: 'retired', extra: 1 });
    expect((await readJson(storage, FILE)).owner).toBe('kept');
  });

  it('rejects, retires, reactivates and deletes', async () => {
    const { storage } = renderSection(<LessonsSection />, routes, at, seed());
    fireEvent.click(within(await screen.findByRole('group', { name: 'Lesson: Open with the answer instead.' })).getByRole('button', { name: 'Reject' }));
    await waitFor(async () => expect((await lessons(storage)).some((l) => l.id === 'l-2')).toBe(false));

    fireEvent.click(within(actions('Keep thumbnails to three words.')).getByRole('button', { name: 'Retire' }));
    await waitFor(async () => expect((await lessons(storage)).find((l) => l.id === 'l-3')?.status).toBe('retired'));

    fireEvent.click(screen.getByRole('button', { name: 'Show retired (2)' }));
    fireEvent.click(within(actions('Keep thumbnails to three words.')).getByRole('button', { name: 'Reactivate' }));
    await waitFor(async () => expect((await lessons(storage)).find((l) => l.id === 'l-3')?.status).toBe('active'));

    fireEvent.click(within(actions('Old colour rule.')).getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete this lesson?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(async () => expect((await lessons(storage)).some((l) => l.id === 'l-4')).toBe(false));
  });

  it('adds a lesson that is active at once and edits it', async () => {
    const { storage } = renderSection(<LessonsSection />, routes, at);
    fireEvent.click(await screen.findByRole('button', { name: 'Add the first lesson' }));
    let dialog = screen.getByRole('dialog', { name: 'New lesson' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(within(dialog).getByText('Write the rule.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Rule'), { target: { value: 'End with one clear next step.' } });
    fireEvent.change(within(dialog).getByLabelText('Area'), { target: { value: 'script' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(async () =>
      expect(await lessons(storage)).toEqual([expect.objectContaining({ id: 'l-1', status: 'active', area: 'script', text: 'End with one clear next step.' })]),
    );

    fireEvent.click(within(await screen.findByRole('group', { name: 'Lesson: End with one clear next step.' })).getByRole('button', { name: 'Edit' }));
    dialog = screen.getByRole('dialog', { name: 'Edit lesson' });
    fireEvent.change(within(dialog).getByLabelText('Area'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await lessons(storage))[0].area).toBeUndefined());
  });

  it('filters by area', async () => {
    renderSection(<LessonsSection />, routes, at, seed());
    fireEvent.change(await screen.findByRole('combobox', { name: 'Area' }), { target: { value: 'packaging' } });
    expect(screen.getByText('Keep thumbnails to three words.')).toBeInTheDocument();
    expect(screen.queryByText('Open with the question.')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Proposed/ })).not.toBeInTheDocument();
  });

  it('shows an unparseable file as an error and never overwrites it', async () => {
    const { storage } = renderSection(<LessonsSection />, routes, at, { [FILE]: '[not an object' });
    expect(await screen.findByText('lessons.json cannot be read')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add/ })).not.toBeInTheDocument();
    expect(await storage.readText(FILE)).toBe('[not an object');
  });

  it('keeps a lesson the assistant proposed between the read and the write of an accept', async () => {
    const storage = new RacingStorage(seed());
    renderSection(<LessonsSection />, routes, at, storage);
    const group = await screen.findByRole('group', { name: 'Lesson: Open with the answer instead.' });
    storage.race(FILE, (text) => {
      const file = JSON.parse(text!);
      file.lessons.push({ id: 'l-5', text: 'Name the source on screen.', status: 'proposed', date: '2026-12-05' });
      return JSON.stringify(file);
    });
    fireEvent.click(within(group).getByRole('button', { name: 'Accept' }));
    await waitFor(async () => expect((await lessons(storage)).find((l) => l.id === 'l-2')?.status).toBe('active'));
    expect((await lessons(storage)).find((l) => l.id === 'l-5')).toMatchObject({ status: 'proposed' });
  });
});
