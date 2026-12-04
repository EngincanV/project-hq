// The character and visual sets of a project as id + name, for pickers. Built on the library's set loader (one
// listing per kind, every set's JSON read for its name); a set without a readable JSON is still offered, by id.
// Sets whose folder name breaks the studio name rule cannot be referenced by a production, so they are left out.
import { useStorageQuery } from '../../data';
import { loadSetEntries, type SetEntry } from './library/useSets';
import { CHARACTER_SPEC, VISUAL_SPEC, type AnySet } from './library/sets';

export interface SetOption {
  id: string;
  name: string;
}

function toOptions(entries: SetEntry<AnySet>[]): SetOption[] {
  return entries
    .filter((e) => !e.invalidName)
    .map((e) => ({ id: e.id, name: e.set?.name.trim() || e.id }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function useStudioSets(slug: string) {
  const query = useStorageQuery(`studio-set-options:${slug}`, async (s) => {
    const [characters, visuals] = await Promise.all([loadSetEntries(s, CHARACTER_SPEC, slug), loadSetEntries(s, VISUAL_SPEC, slug)]);
    return { characters: toOptions(characters), visuals: toOptions(visuals) };
  });
  return {
    characters: query.data?.characters ?? [],
    visuals: query.data?.visuals ?? [],
    loading: query.loading,
  };
}
