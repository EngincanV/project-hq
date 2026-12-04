// Routes of the Studio tab: the sections of its navigation and a helper that builds their paths.

export type StudioSection =
  | 'productions'
  | 'instructions'
  | 'context'
  | 'playbooks'
  | 'templates'
  | 'lessons'
  | 'characters'
  | 'visuals'
  | 'setup';

/** Sections in the order the navigation shows them. Productions is the index route (`/p/<slug>/studio`). */
export const STUDIO_SECTIONS: readonly StudioSection[] = [
  'productions',
  'instructions',
  'context',
  'playbooks',
  'templates',
  'lessons',
  'characters',
  'visuals',
  'setup',
];

/**
 * App path of a Studio section, optionally of one item in it: `studioPath('app')` = `/p/app/studio`,
 * `studioPath('app', 'context', 'audience')` = `/p/app/studio/context/audience`,
 * `studioPath('app', 'productions', 'ep-1')` = `/p/app/studio/productions/ep-1`.
 */
export function studioPath(slug: string, section: StudioSection = 'productions', item?: string): string {
  const base = `/p/${encodeURIComponent(slug)}/studio`;
  if (section === 'productions') return item ? `${base}/productions/${encodeURIComponent(item)}` : base;
  return item ? `${base}/${section}/${encodeURIComponent(item)}` : `${base}/${section}`;
}
