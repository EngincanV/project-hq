// The one write path for Studio files. Read -> modify -> write cycles on the same file run one after another (per
// storage adapter and file path), so two quick edits in the app can never overwrite each other. Each write also
// carries the text it was computed from (`WriteOptions.expected`): when someone else (the MCP server, another tab, an
// editor) changed the file between our read and our write, the storage refuses with `FileChangedError`, and the
// edit is applied again to the fresh text, a few times at most. Storage that cannot check (GitHub drafts) simply
// writes. Each queue entry settles before the next starts, and a failure does not block the queue.
import { FileChangedError, type Storage } from '../../storage';

const queues = new WeakMap<Storage, Map<string, Promise<unknown>>>();

/** How often an edit is computed and written before a file that keeps changing elsewhere wins. */
export const MAX_WRITE_ATTEMPTS = 3;

/** Runs `task` after every earlier task for the same storage and key. */
export function enqueue<T>(storage: Storage, key: string, task: () => Promise<T>): Promise<T> {
  let byKey = queues.get(storage);
  if (!byKey) queues.set(storage, (byKey = new Map()));
  const run = (byKey.get(key) ?? Promise.resolve()).then(task);
  const settled = run.catch(() => undefined);
  byKey.set(key, settled);
  void settled.then(() => {
    if (byKey.get(key) === settled) byKey.delete(key);
  });
  return run;
}

/** Thrown when a JSON file exists but cannot be read; the file is then left untouched. */
export class UnreadableFileError extends Error {
  constructor(readonly path: string) {
    super(`${path} is not valid JSON`);
    this.name = 'UnreadableFileError';
  }
}

/** Thrown when a file kept changing elsewhere while we tried to save an edit; nothing of ours was written. */
export class ChangedElsewhereError extends Error {
  constructor(readonly path: string) {
    super(`${path} kept changing elsewhere`);
    this.name = 'ChangedElsewhereError';
  }
}

/** Thrown when a new file or folder would land on one that already exists; nothing was written. */
export class AlreadyExistsError extends Error {
  constructor(readonly path: string) {
    super(`${path} already exists`);
    this.name = 'AlreadyExistsError';
  }
}

/**
 * An edit of one file: gets the text on disk (null = missing) and returns the text to write, or null to leave the
 * file as it is. It may run more than once (after an outside change), so it must only depend on its input; throw
 * to cancel.
 */
export type FileEdit = (disk: string | null) => string | null;

/**
 * Applies `edit` to `path` in the file's queue, with compare-and-swap: when the file changes between the read and
 * the write, `edit` runs again on the fresh text (at most `MAX_WRITE_ATTEMPTS` times, then `ChangedElsewhereError`).
 * Resolves true when something was written.
 */
export function updateFile(storage: Storage, path: string, edit: FileEdit): Promise<boolean> {
  return enqueue(storage, path, async () => {
    for (let attempt = 1; ; attempt++) {
      const disk = await storage.readText(path);
      const next = edit(disk);
      if (next === null || next === disk) return false;
      try {
        await storage.writeText(path, next, { expected: disk ?? '' });
        return true;
      } catch (err) {
        if (!(err instanceof FileChangedError)) throw err;
        if (attempt >= MAX_WRITE_ATTEMPTS) throw new ChangedElsewhereError(path);
      }
    }
  });
}

/**
 * Writes a file that must not exist yet: refuses (`AlreadyExistsError`) when it does, also when it appears between
 * the check and the write (storage that can check, see `updateFile`).
 */
export function createFile(storage: Storage, path: string, text: string): Promise<void> {
  return enqueue(storage, path, async () => {
    if ((await storage.readText(path)) !== null) throw new AlreadyExistsError(path);
    try {
      await storage.writeText(path, text, { expected: '' });
    } catch (err) {
      throw err instanceof FileChangedError ? new AlreadyExistsError(path) : err;
    }
  });
}

/**
 * Replaces a file with `text` only if it still holds `expected` (what the caller's edit started from; null =
 * missing). A file changed elsewhere in the meantime is left alone (`ChangedElsewhereError`): for whole-text edits,
 * which cannot be re-applied to the fresh text.
 */
export function replaceFile(storage: Storage, path: string, text: string, expected: string | null): Promise<void> {
  return enqueue(storage, path, async () => {
    if ((await storage.readText(path)) !== expected) throw new ChangedElsewhereError(path);
    try {
      await storage.writeText(path, text, { expected: expected ?? '' });
    } catch (err) {
      throw err instanceof FileChangedError ? new ChangedElsewhereError(path) : err;
    }
  });
}
