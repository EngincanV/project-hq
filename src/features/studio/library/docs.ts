// Pure helpers for Studio Markdown docs (context, playbooks, templates): list entries, names and the pinned list.
import { slugify } from '../../../data';
import { noteSnippet } from '../../notes/notes';
import { docTitle, isStudioName, uniqueStudioName, type DocKind } from '../model';

/** The doc kinds that live in a folder and have a list. */
export type FolderDocKind = Exclude<DocKind, 'instructions'>;

export interface StudioDoc {
  /** File name without `.md`; also the `:name` route segment. */
  name: string;
  path: string;
  title: string;
  snippet: string;
  text: string;
  /** The file name breaks the studio name rule (made by hand or another tool): listed, flagged, can be renamed. */
  invalidName: boolean;
}

/** Route segment of each folder kind, under `/p/:slug/studio/`. */
export const DOC_ROUTES: Record<FolderDocKind, string> = { context: 'context', playbook: 'playbooks', template: 'templates' };

/** Fallback name when a title gives no usable slug. */
export const DOC_FALLBACK: Record<FolderDocKind, string> = { context: 'doc', playbook: 'playbook', template: 'template' };

/**
 * A doc name from a title: a slug not in `taken`, at most 60 characters with any "-2" suffix. `fallback` is used
 * when the title gives no slug (a rename passes the current name, so it is kept).
 */
export function newDocName(input: string, taken: Iterable<string>, fallback: string): string {
  return uniqueStudioName(slugify(input), taken, fallback);
}

/** Builds a doc entry from its path and text. */
export function toDoc(path: string, text: string): StudioDoc {
  const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, '');
  return { name, path, text, title: docTitle(text, name), snippet: noteSnippet(text), invalidName: !isStudioName(name) };
}

/**
 * The direct `<name>.md` children of `dir`, also those whose name breaks the studio name rule (`toDoc` flags them),
 * so no doc becomes invisible in the app.
 */
export function docPathsIn(dir: string, paths: readonly string[]): string[] {
  return paths.filter((p) => {
    const rest = p.slice(dir.length + 1);
    return p.startsWith(`${dir}/`) && rest.endsWith('.md') && rest.length > 3 && !rest.includes('/');
  });
}

export interface PinnedEntry {
  name: string;
  /** The doc, or undefined when no file has this name any more. */
  doc?: StudioDoc;
}

/** The pinned names in order, each with its doc when it exists. */
export function pinnedEntries(pinned: readonly string[], docs: readonly StudioDoc[]): PinnedEntry[] {
  return pinned.map((name) => ({ name, doc: docs.find((d) => d.name === name) }));
}

/** `names` with `name` moved one place up (-1) or down (+1); unchanged at the ends or when absent. */
export function moveName(names: readonly string[], name: string, direction: -1 | 1): string[] {
  const list = [...names];
  const from = list.indexOf(name);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= list.length) return list;
  [list[from], list[to]] = [list[to], list[from]];
  return list;
}
