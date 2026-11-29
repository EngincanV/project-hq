import { useCallback } from 'react';
import { loadProject, saveProjectMeta, type ProjectMeta } from '../../data';
import { useMessages } from '../../i18n';
import { useStorage, type Storage } from '../../storage';
import { useToast } from '../../ui';
import { sharedMessages } from './messages';

export type MetaUpdate = (meta: ProjectMeta) => ProjectMeta;

// Updates of one project.json run one after another (per storage and slug), so overlapping read → modify → write
// cycles cannot overwrite each other. Each queue entry settles (never rejects), so a failure does not block the next.
const queues = new WeakMap<Storage, Map<string, Promise<unknown>>>();

function enqueue<T>(storage: Storage, slug: string, task: () => Promise<T>): Promise<T> {
  let bySlug = queues.get(storage);
  if (!bySlug) queues.set(storage, (bySlug = new Map()));
  const run = (bySlug.get(slug) ?? Promise.resolve()).then(task);
  const settled = run.catch(() => undefined);
  bySlug.set(slug, settled);
  void settled.then(() => {
    if (bySlug.get(slug) === settled) bySlug.delete(slug);
  });
  return run;
}

/**
 * Returns `update(fn)`: reads the latest project.json, applies `fn` and saves it with `saveProjectMeta`
 * (unknown keys survive). Updates of the same project are queued: each starts on a fresh read after the
 * previous one finished. To clear a field set it to `undefined` explicitly — omitting it keeps the old value.
 * Resolves true on success; failures are shown as a toast and resolve false.
 */
export function useUpdateMeta(slug: string): (fn: MetaUpdate) => Promise<boolean> {
  const storage = useStorage();
  const toast = useToast();
  const t = useMessages(sharedMessages);
  return useCallback(
    (fn: MetaUpdate) =>
      enqueue(storage, slug, async () => {
        try {
          const project = await loadProject(storage, slug);
          if (!project) throw new Error(t.projectMissing);
          await saveProjectMeta(storage, slug, fn(project.meta));
          return true;
        } catch (err) {
          toast.show(t.saveFailed(err instanceof Error ? err.message : String(err)), 'error');
          return false;
        }
      }),
    [storage, slug, toast, t],
  );
}

/** Trimmed text, or undefined when empty (so the key is cleared on save). */
export function optionalText(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? '';
  return trimmed ? trimmed : undefined;
}
