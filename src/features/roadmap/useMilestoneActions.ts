// Add / edit / release / delete milestones: project.json through useUpdateMeta, and roadmap.md tags on delete.
import { useCallback, useRef } from 'react';
import type { Milestone } from '../../data';
import { useMessages } from '../../i18n';
import { useToast } from '../../ui';
import { milestoneIdFromName, milestoneIds, todayDate } from '../project-shared/milestones';
import { useUpdateMeta } from '../project-shared/useUpdateMeta';
import { roadmapMessages } from './messages';
import { removeMilestoneTags } from './operations';
import type { Roadmap } from './useRoadmap';

export interface MilestoneFields {
  name: string;
  /** `YYYY-MM-DD`, or '' for none. */
  due: string;
}

export interface MilestoneActions {
  add: (fields: MilestoneFields) => Promise<boolean>;
  edit: (id: string, fields: MilestoneFields) => Promise<boolean>;
  /** true sets `released` to today, false clears it. */
  setReleased: (id: string, released: boolean) => Promise<boolean>;
  /**
   * Removes the milestone from project.json first, then its `@id` tag from the cards. If stripping fails, the tags
   * are only inert text (re-adding the milestone restores the assignment).
   */
  remove: (id: string) => Promise<boolean>;
}

function withDue(milestone: Milestone, due: string): Milestone {
  const { due: _old, ...rest } = milestone;
  return due ? { ...rest, due } : rest;
}

export function useMilestoneActions(
  slug: string,
  roadmap: Roadmap,
  milestones: readonly Milestone[],
): MilestoneActions {
  const update = useUpdateMeta(slug);
  // The ids at the moment a delete starts (the project re-reads once project.json is written).
  const idsRef = useRef(milestoneIds(milestones));
  idsRef.current = milestoneIds(milestones);
  const toast = useToast();
  const t = useMessages(roadmapMessages);
  const { apply } = roadmap;

  const change = useCallback(
    (fn: (list: Milestone[]) => Milestone[]) => update((meta) => ({ ...meta, milestones: fn(meta.milestones ?? []) })),
    [update],
  );

  const add = useCallback(
    ({ name, due }: MilestoneFields) =>
      change((list) => [
        ...list,
        withDue({ id: milestoneIdFromName(name, list.map((m) => m.id)), name: name.trim() }, due),
      ]),
    [change],
  );

  const edit = useCallback(
    (id: string, { name, due }: MilestoneFields) =>
      change((list) => list.map((m) => (m.id === id ? withDue({ ...m, name: name.trim() }, due) : m))),
    [change],
  );

  const setReleased = useCallback(
    (id: string, released: boolean) =>
      change((list) =>
        list.map((m) => {
          if (m.id !== id) return m;
          const { released: _old, ...rest } = m;
          return released ? { ...rest, released: todayDate() } : rest;
        }),
      ),
    [change],
  );

  const remove = useCallback(
    async (id: string) => {
      const ids = idsRef.current;
      if (!(await change((list) => list.filter((m) => m.id !== id)))) return false;
      try {
        await apply((doc) => removeMilestoneTags(doc, id, ids));
        return true;
      } catch {
        toast.show(t.saveError, 'error');
        return false;
      }
    },
    [apply, change, toast, t],
  );

  return { add, edit, setReleased, remove };
}
