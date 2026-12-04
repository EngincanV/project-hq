// studio.json of one project: the parsed config plus `update(fn)`, which applies an edit optimistically and saves
// it through the Studio write path (queue.ts): the file is re-read, `fn` is applied to it and the result merged into
// the text on disk (unknown keys survive); a change made elsewhere in between makes `fn` run again on that.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStorageQuery } from '../../data';
import { useMessages } from '../../i18n';
import { useStorage } from '../../storage';
import { useToast } from '../../ui';
import { EditRefusedError, studioErrorText } from './errors';
import { studioMessages } from './messages';
import {
  mergeStudioConfigText,
  parseStudioConfig,
  studioConfigPath,
  validateStudioConfig,
  type StudioConfig,
} from './model';
import { updateFile } from './queue';

export type StudioConfigUpdate = (config: StudioConfig) => StudioConfig;

export interface StudioConfigState {
  /** The parsed config (with edits still being saved); null when the file is missing or not a JSON object. */
  config: StudioConfig | null;
  /** The file text as stored; null when the file is missing. */
  text: string | null;
  loading: boolean;
  error: Error | null;
  /** studio.json does not exist: Studio is not set up yet. */
  missing: boolean;
  /** studio.json exists but is not a JSON object: never overwrite it, let the user fix it as text. */
  invalid: boolean;
  /**
   * Applies `fn` to the config and saves it. The edit shows at once; the save re-reads studio.json, applies `fn`
   * to that and merges the result into the text on disk (again on a fresh read when the file changed elsewhere in
   * between). A result that `validateStudioConfig` rejects is not saved; `fn` may throw `EditRefusedError` to
   * cancel with its own message. Resolves true when saved; failures show a toast and resolve false.
   */
  update: (fn: StudioConfigUpdate) => Promise<boolean>;
}

export function useStudioConfig(slug: string): StudioConfigState {
  const storage = useStorage();
  const toast = useToast();
  const t = useMessages(studioMessages);
  const path = studioConfigPath(slug);
  const query = useStorageQuery(`studio-config:${path}`, (s) => s.readText(path));
  const [optimistic, setOptimistic] = useState<StudioConfig | null>(null);
  const pending = useRef(0);

  const text = query.data ?? null;
  const parsed = useMemo(() => (text === null ? null : parseStudioConfig(text)), [text]);

  // Once nothing is being saved, storage is the truth again (this also picks up edits made elsewhere).
  useEffect(() => {
    if (pending.current === 0) setOptimistic(null);
  }, [text]);

  useEffect(() => {
    setOptimistic(null);
  }, [path]);

  const config = optimistic ?? parsed;
  const latest = useRef(config);
  latest.current = config;

  const update = useCallback(
    async (fn: StudioConfigUpdate) => {
      const base = latest.current;
      if (!base) {
        toast.show(t.configUnavailable, 'error');
        return false;
      }
      let next: StudioConfig;
      try {
        next = fn(base);
      } catch (err) {
        toast.show(studioErrorText(err, t), 'error');
        return false;
      }
      if (validateStudioConfig(next).length > 0) {
        toast.show(t.configInvalidNotSaved, 'error');
        return false;
      }
      latest.current = next;
      setOptimistic(next);
      pending.current++;
      try {
        await updateFile(storage, path, (disk) => {
          const fresh = disk === null ? null : parseStudioConfig(disk);
          if (!fresh) throw new EditRefusedError(t.configUnavailable);
          const result = fn(fresh);
          if (validateStudioConfig(result).length > 0) throw new EditRefusedError(t.configInvalidNotSaved);
          return mergeStudioConfigText(disk, result);
        });
        return true;
      } catch (err) {
        setOptimistic(null);
        toast.show(studioErrorText(err, t), 'error');
        return false;
      } finally {
        pending.current--;
      }
    },
    [storage, path, toast, t],
  );

  return {
    config,
    text,
    loading: query.loading,
    error: query.error,
    missing: !query.loading && !query.error && text === null,
    invalid: text !== null && parsed === null,
    update,
  };
}
