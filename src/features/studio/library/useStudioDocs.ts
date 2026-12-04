// Docs of one folder kind (context, playbooks or templates): one storage query that lists the folder and reads every
// doc in parallel, plus create / rename / delete. A rename moves the doc's references in studio.json with it (one
// write of studio.json through the Studio write path); a doc that studio.json uses is only deleted together with
// those references, when the caller asks for that explicitly.
import { useCallback, useMemo } from 'react';
import { flushAll, useStorageQuery } from '../../../data';
import { useLang } from '../../../i18n';
import { useStorage, type Storage } from '../../../storage';
import { sortNotes } from '../../notes/notes';
import { noteStudioRemove, noteStudioWrite } from '../budget';
import {
  docDir,
  docPath,
  isStudioName,
  mergeStudioConfigText,
  parseStudioConfig,
  studioConfigPath,
  validateStudioConfig,
} from '../model';
import { AlreadyExistsError, createFile, UnreadableFileError, updateFile } from '../queue';
import { docUsage, replaceDocRefs, type DocUse } from './docRefs';
import { DOC_FALLBACK, docPathsIn, newDocName, toDoc, type FolderDocKind, type StudioDoc } from './docs';

/** Thrown by `remove` when studio.json still uses the doc (and the caller did not ask to remove the references). */
export class DocInUseError extends Error {
  constructor(readonly uses: DocUse[]) {
    super('The doc is used by studio.json');
    this.name = 'DocInUseError';
  }
}

/** Thrown when the references in studio.json cannot be updated (the config would become invalid). */
export class DocRefsError extends Error {
  constructor() {
    super('studio.json could not be updated');
    this.name = 'DocRefsError';
  }
}

/** Moves (to a name) or removes (null) the doc's references in studio.json; writes nothing when there are none. */
async function changeRefs(storage: Storage, slug: string, kind: FolderDocKind, from: string, to: string | null) {
  const path = studioConfigPath(slug);
  await updateFile(storage, path, (disk) => {
    if (disk === null) return null; // no studio.json: nothing refers to the doc
    const config = parseStudioConfig(disk);
    if (!config) throw new UnreadableFileError(path);
    const next = replaceDocRefs(config, kind, from, to);
    if (next === config) return null;
    if (validateStudioConfig(next).length > 0) throw new DocRefsError();
    return mergeStudioConfigText(disk, next);
  });
}

const bytesOf = (text: string) => new TextEncoder().encode(text).byteLength;

export function useStudioDocs(slug: string, kind: FolderDocKind) {
  const storage = useStorage();
  const [lang] = useLang();
  const dir = docDir(slug, kind);

  const query = useStorageQuery(`studio-docs:${dir}`, async (s) => {
    const paths = docPathsIn(dir, await s.list(dir));
    const texts = await Promise.all(paths.map((p) => s.readText(p)));
    return paths.map((p, i) => toDoc(p, texts[i] ?? ''));
  });

  const docs = useMemo(() => sortNotes(query.data ?? [], lang), [query.data, lang]);

  /** Names in use, read fresh so a just-created doc counts. */
  const takenNames = useCallback(async () => {
    const paths = await storage.list(dir);
    return paths.map((p) => p.slice(dir.length + 1).replace(/\.md$/, ''));
  }, [storage, dir]);

  const freeName = useCallback(
    async (input: string, except?: string, extra: readonly string[] = []) => {
      const taken = [...(await takenNames()).filter((n) => n !== except), ...extra];
      return newDocName(input, taken, except && isStudioName(except) ? except : DOC_FALLBACK[kind]);
    },
    [takenNames, kind],
  );

  /** Writes `text` under a free name made from `input` (never over an existing file); returns the name. */
  const writeNew = useCallback(
    async (input: string, text: string, except?: string) => {
      const lost: string[] = [];
      for (let attempt = 0; attempt < 5; attempt++) {
        const name = await freeName(input, except, lost);
        if (name === except) return name;
        const path = docPath(slug, kind, name);
        try {
          await createFile(storage, path, text);
          noteStudioWrite(storage, slug, path, bytesOf(text));
          return name;
        } catch (err) {
          if (!(err instanceof AlreadyExistsError)) throw err;
          lost.push(name); // someone else took the name between our listing and our write
        }
      }
      throw new AlreadyExistsError(dir);
    },
    [storage, slug, kind, dir, freeName],
  );

  /** Creates `# title` in a new file and returns its name. */
  const create = useCallback((title: string) => writeNew(title, `# ${title.trim()}\n\n`), [writeNew]);

  /**
   * Moves a doc to a new name (slugified, made unique; the content is kept) and points every reference in
   * studio.json at it. When the references cannot be moved, the new file is removed again and the error thrown.
   * Returns the new name.
   */
  const rename = useCallback(
    async (doc: StudioDoc, newName: string) => {
      if ((await freeName(newName, doc.name)) === doc.name) return doc.name;
      await flushAll(); // the editor may still hold typing for the old file
      const text = (await storage.readText(doc.path)) ?? '';
      const name = await writeNew(newName, text, doc.name);
      if (name === doc.name) return name;
      try {
        await changeRefs(storage, slug, kind, doc.name, name);
      } catch (err) {
        await storage.remove(docPath(slug, kind, name));
        noteStudioRemove(storage, slug, docPath(slug, kind, name));
        throw err;
      }
      await storage.remove(doc.path);
      noteStudioRemove(storage, slug, doc.path);
      return name;
    },
    [storage, slug, kind, freeName, writeNew],
  );

  /**
   * Deletes a doc. While studio.json uses it, refuses with `DocInUseError` (listing the uses), unless
   * `removeReferences` is set: then the references are removed first, in one write of studio.json.
   */
  const remove = useCallback(
    async (doc: StudioDoc, { removeReferences = false } = {}) => {
      const configText = await storage.readText(studioConfigPath(slug));
      const config = configText === null ? null : parseStudioConfig(configText);
      if (configText !== null && !config) throw new UnreadableFileError(studioConfigPath(slug));
      const uses = docUsage(config, kind, doc.name);
      if (uses.length > 0 && !removeReferences) throw new DocInUseError(uses);
      await flushAll(); // otherwise the open editor's pending save would bring the file back
      if (uses.length > 0) await changeRefs(storage, slug, kind, doc.name, null);
      await storage.remove(doc.path);
      noteStudioRemove(storage, slug, doc.path);
    },
    [storage, slug, kind],
  );

  return { docs, loading: query.loading, error: query.error, create, rename, remove };
}
