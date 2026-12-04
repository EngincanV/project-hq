// Sets of one kind: the list (one query that lists the folder and reads every set's JSON in parallel; images are
// not read here, cards load their one thumbnail lazily) and the detail of one set, saved through the Studio write
// path (queue.ts: re-read, change, write; again on a fresh read when the file changed elsewhere in between).
import { useCallback, useMemo } from 'react';
import { flushAll, useStorageQuery } from '../../../data';
import { useLang } from '../../../i18n';
import { useStorage } from '../../../storage';
import { noteStudioRemove, noteStudioWrite } from '../budget';
import { removeSetImage, upsertSetImage } from '../model';
import { AlreadyExistsError, createFile, UnreadableFileError, updateFile } from '../queue';
import { useUploadBudget } from '../useUploadBudget';
import { checkSetImage, filesIn, newSetId, setFoldersIn, type AnySet, type ImageCheck, type SetSpec } from './sets';

export interface SetEntry<S extends AnySet> {
  id: string;
  /** null when the JSON file cannot be read (or is missing). */
  set: S | null;
  /** The folder name breaks the studio name rule: listed so it does not vanish, but it cannot be opened in the app. */
  invalidName?: boolean;
}

/** Reads every set of a kind: id + parsed JSON, with folders that break the name rule flagged. */
export async function loadSetEntries<S extends AnySet>(
  storage: { list(prefix: string): Promise<string[]>; readText(path: string): Promise<string | null> },
  spec: SetSpec<S>,
  slug: string,
): Promise<SetEntry<S>[]> {
  const dir = spec.listDir(slug);
  const folders = setFoldersIn(dir, spec.jsonFile, await storage.list(dir));
  const texts = await Promise.all(folders.map((f) => storage.readText(spec.dir(slug, f.id, spec.jsonFile))));
  return folders.map((f, i): SetEntry<S> => {
    const text = texts[i];
    const set = text ? spec.parse(text) : null;
    return f.valid ? { id: f.id, set } : { id: f.id, set, invalidName: true };
  });
}

export function useSetList<S extends AnySet>(spec: SetSpec<S>, slug: string) {
  const storage = useStorage();
  const [lang] = useLang();
  const dir = spec.listDir(slug);

  const query = useStorageQuery(`studio-sets:${dir}`, (s) => loadSetEntries(s, spec, slug));

  const sets = useMemo(() => {
    const collator = new Intl.Collator(lang, { sensitivity: 'base', numeric: true });
    return [...(query.data ?? [])].sort((a, b) => collator.compare(a.set?.name || a.id, b.set?.name || b.id));
  }, [query.data, lang]);

  /**
   * Creates the set folder with its JSON file; returns the new id. The id is a slug of the name that no folder uses
   * yet; a folder that appears in the meantime is never written into (the next free id is taken instead).
   */
  const create = useCallback(
    async (name: string) => {
      const taken = new Set((await storage.list(dir)).map((p) => p.slice(dir.length + 1).split('/')[0]));
      for (let attempt = 0; attempt < 5; attempt++) {
        const id = newSetId(name, taken, spec.kind);
        const path = spec.dir(slug, id, spec.jsonFile);
        try {
          const text = spec.merge(null, spec.create(name));
          await createFile(storage, path, text);
          noteStudioWrite(storage, slug, path, new TextEncoder().encode(text).byteLength);
          return id;
        } catch (err) {
          if (!(err instanceof AlreadyExistsError)) throw err;
          taken.add(id);
        }
      }
      throw new AlreadyExistsError(dir);
    },
    [storage, dir, slug, spec],
  );

  return { sets, loading: query.loading, error: query.error, create };
}

export class SetMissingError extends Error {
  constructor() {
    super('The set no longer exists');
    this.name = 'SetMissingError';
  }
}

/** What happened to one file of an upload: its type and size check, then (when that passed) the budget check. */
export type UploadResult = { file: string; check: ImageCheck | { ok: false; reason: 'budget'; message: string }; warning?: string };

export function useSet<S extends AnySet>(spec: SetSpec<S>, slug: string, id: string) {
  const storage = useStorage();
  const budget = useUploadBudget(slug);
  const folder = spec.dir(slug, id);
  const jsonPath = spec.dir(slug, id, spec.jsonFile);

  const query = useStorageQuery(`studio-set:${jsonPath}`, async (s) => {
    const text = await s.readText(jsonPath);
    return { exists: text !== null, set: text === null ? null : spec.parse(text) };
  });

  /** Read -> change -> write of the JSON (Studio write path). Refuses a missing or unreadable file. */
  const change = useCallback(
    async (fn: (set: S) => S) => {
      await updateFile(storage, jsonPath, (text) => {
        if (text === null) throw new SetMissingError();
        const set = spec.parse(text);
        if (!set) throw new UnreadableFileError(jsonPath);
        return spec.merge(text, fn(set));
      });
    },
    [storage, jsonPath, spec],
  );

  /**
   * Checks and stores each file (type, size, then the studio budget), then adds its entry. Returns what happened
   * to each file. The JSON must be readable before any image is stored.
   */
  const addImages = useCallback(
    async (files: File[]) => {
      const results: UploadResult[] = [];
      const text = await storage.readText(jsonPath);
      if (text === null) throw new SetMissingError();
      if (!spec.parse(text)) throw new UnreadableFileError(jsonPath);
      const taken = filesIn(folder, await storage.list(folder));
      for (const file of files) {
        const check = checkSetImage(file, taken);
        if (!check.ok) {
          results.push({ file: file.name, check });
          continue;
        }
        const allowed = await budget.allow(file);
        if (!allowed.ok) {
          results.push({ file: file.name, check: { ok: false, reason: 'budget', message: allowed.message } });
          continue;
        }
        results.push({ file: file.name, check, warning: allowed.warning });
        taken.push(check.name);
        const bytes = new Uint8Array(await file.arrayBuffer());
        const path = `${folder}/${check.name}`;
        await storage.writeBytes(path, bytes);
        budget.stored?.(path, bytes.byteLength);
        const label = file.name.replace(/\.[a-z0-9]+$/i, '').trim();
        await change((set) => upsertSetImage(set, { file: check.name, label }));
      }
      return results;
    },
    [storage, jsonPath, spec, folder, change, budget],
  );

  const removeImage = useCallback(
    async (file: string) => {
      await change((set) => removeSetImage(set, file));
      await storage.remove(`${folder}/${file}`);
      noteStudioRemove(storage, slug, `${folder}/${file}`);
    },
    [storage, slug, folder, change],
  );

  /** Deletes the whole set folder. */
  const removeSet = useCallback(async () => {
    await flushAll(); // the guide editor may still hold typing
    await storage.removeDir(folder);
    noteStudioRemove(storage, slug, folder);
  }, [storage, slug, folder]);

  const data = query.data;
  return {
    set: data?.set ?? null,
    missing: data !== undefined && !data.exists,
    unreadable: data !== undefined && data.exists && data.set === null,
    loading: query.loading,
    error: query.error,
    folder,
    change,
    addImages,
    removeImage,
    removeSet,
  };
}
