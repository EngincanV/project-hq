// The dashboard's active-project order: optimistic moves, persisted by renumbering `order` in project.json.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseProjectMeta, projectPath, saveProjectMeta, type Project, type ProjectMeta } from '../../data';
import { useMessages } from '../../i18n';
import { useStorage } from '../../storage';
import { useToast } from '../../ui';
import { dashboardMessages } from './messages';
import { applyOrder, moveItem, orderChanges, sameOrder } from './reorder';

interface Pending {
  /** The order shown until the stored one catches up. */
  slugs: string[];
  /** Id of the write batch that produced it. */
  batch: number;
  /** Set when that batch finished: the `projects` list current at that moment. */
  settledOn?: Project[];
}

/**
 * `projects` = every project from useProjects (archived ones included; they are never touched).
 * Returns the active projects in display order and `move(slug, to)`, which reorders them at once and writes
 * the new `order` values (1..n) to the project.json files whose stored value differs. Writes run one batch
 * after another; the shown order stays until the reloaded projects match it, or falls back on a failed write
 * (unless a newer move is still queued, which then writes its full order).
 */
export function useProjectOrder(projects: Project[]) {
  const storage = useStorage();
  const toast = useToast();
  const t = useMessages(dashboardMessages);
  const [pending, setPending] = useState<Pending | null>(null);
  const active = useMemo(() => projects.filter((p) => p.meta.status !== 'archived'), [projects]);
  const stored = useMemo(() => active.map((p) => p.slug), [active]);
  const ordered = useMemo(() => (pending ? applyOrder(active, pending.slugs) : active), [active, pending]);

  const queue = useRef<Promise<void>>(Promise.resolve());
  const batchId = useRef(0);
  const latest = useRef({ projects, ordered });
  latest.current = { projects, ordered };

  useEffect(() => {
    if (!pending?.settledOn) return;
    if (sameOrder(stored, pending.slugs) || projects !== pending.settledOn) setPending(null);
  }, [pending, stored, projects]);

  /**
   * Queues a write of `slugs` as the stored order. What to write is worked out when the batch runs, from the
   * files as they are then, so a batch never relies on an earlier one having succeeded. A batch that a newer
   * one has replaced by the time it runs is skipped: the newer one writes the full order itself.
   */
  const persist = useCallback(
    (slugs: string[], batch: number) => {
      const run = async () => {
        if (batch !== batchId.current) return;
        // Pass each file's own fields back unchanged (not the parsed meta, which drops invalid values), so only
        // `order` changes and edits made meanwhile are kept.
        const files = new Map<string, Record<string, unknown>>();
        for (const slug of slugs) {
          const text = await storage.readText(projectPath(slug, 'project.json'));
          if (text !== null && parseProjectMeta(text)) files.set(slug, JSON.parse(text) as Record<string, unknown>);
        }
        const changes = orderChanges(
          slugs.filter((slug) => files.has(slug)),
          (slug) => {
            const order = files.get(slug)?.order;
            return typeof order === 'number' ? order : undefined;
          },
        );
        for (const { slug, order } of changes) {
          await saveProjectMeta(storage, slug, { ...files.get(slug), order } as ProjectMeta);
        }
      };
      queue.current = queue.current.then(run).then(
        () => {
          setPending((p) => (p && p.batch === batch ? { ...p, settledOn: latest.current.projects } : p));
        },
        (err: unknown) => {
          toast.show(t.reorderFailed(err instanceof Error ? err.message : String(err)), 'error');
          // A newer order still queued will be written from the files as they are now: keep showing it.
          // Otherwise fall back to the stored order.
          setPending((p) => (p && p.batch === batch ? null : p));
        },
      );
    },
    [storage, toast, t],
  );

  /** Moves the active project `slug` to position `to` (0-based). Returns false when nothing changed. */
  const move = useCallback(
    (slug: string, to: number): boolean => {
      const current = latest.current.ordered;
      const from = current.findIndex((p) => p.slug === slug);
      if (from === -1 || to < 0 || to >= current.length || to === from) return false;
      const slugs = moveItem(
        current.map((p) => p.slug),
        from,
        to,
      );
      const batch = ++batchId.current;
      setPending({ slugs, batch });
      persist(slugs, batch);
      return true;
    },
    [persist],
  );

  return { ordered, move };
}
