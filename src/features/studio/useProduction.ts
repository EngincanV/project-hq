// One production: its production.json, its format (from studio.json) and the files in its folder, plus
// `apply(op)`, which runs a pure shared operation optimistically and saves the result through the Studio write path
// (queue.ts): the file is re-read, the op applied to it and the result merged (unknown keys survive); when the MCP
// server or another tab changed the file in between, the op runs again on that. Refusals become translated toasts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStorageQuery } from '../../data';
import { useMessages } from '../../i18n';
import { useStorage } from '../../storage';
import { useToast } from '../../ui';
import { studioClock } from './clock';
import { EditRefusedError, studioErrorText } from './errors';
import { studioMessages } from './messages';
import {
  findFormat,
  mergeProductionText,
  parseProduction,
  PRODUCTION_FILE,
  productionDir,
  type Actor,
  type Production,
  type ProductionResult,
  type RefusalCode,
  type StudioConfig,
  type StudioFormat,
} from './model';
import { updateFile } from './queue';

/** What an operation gets besides the production: its format and who acts when (always the user in the app). */
export interface OpContext {
  format: StudioFormat | undefined;
  by: Actor;
  /** ISO time. */
  now: string;
  /** Local date, YYYY-MM-DD. */
  today: string;
}

/** A pure edit of a production: a shared operation's result (which may be a refusal) or a production. */
export type ProductionOp = (production: Production, ctx: OpContext) => ProductionResult | Production;

export interface ProductionState {
  production: Production | null;
  format: StudioFormat | undefined;
  /** Paths inside the production folder, e.g. "script.md", "assets/frame.png" (production.json included). */
  files: string[];
  loading: boolean;
  error: Error | null;
  /** No production.json in this folder. */
  missing: boolean;
  /** production.json exists but is not a JSON object. */
  invalid: boolean;
  /** Runs `op` and saves. Resolves true when saved; refusals and failures show a toast and resolve false. */
  apply: (op: ProductionOp) => Promise<boolean>;
}

class RefusedError extends Error {
  constructor(readonly code: RefusalCode) {
    super(code);
  }
}

function run(op: ProductionOp, production: Production, ctx: OpContext): Production | RefusalCode {
  const result = op(production, ctx);
  if ('ok' in result) return result.ok ? result.production : result.code;
  return result;
}

export function useProduction(slug: string, id: string, config: StudioConfig | null): ProductionState {
  const storage = useStorage();
  const toast = useToast();
  const t = useMessages(studioMessages);
  const dir = productionDir(slug, id);
  const path = productionDir(slug, id, PRODUCTION_FILE);

  const query = useStorageQuery(`studio-production:${dir}`, async (s) => {
    const [text, paths] = await Promise.all([s.readText(path), s.list(dir)]);
    return { text, files: paths.map((p) => p.slice(dir.length + 1)) };
  });
  const text = query.data?.text ?? null;
  const parsed = useMemo(() => (text === null ? null : parseProduction(text)), [text]);
  const [optimistic, setOptimistic] = useState<Production | null>(null);
  const pending = useRef(0);

  useEffect(() => {
    if (pending.current === 0) setOptimistic(null);
  }, [text]);

  useEffect(() => {
    setOptimistic(null);
  }, [path]);

  const production = optimistic ?? parsed;
  const format = production ? findFormat(config, production.format) : undefined;
  const latest = useRef({ production, config });
  latest.current = { production, config };

  const apply = useCallback(
    async (op: ProductionOp) => {
      const { production: base, config: cfg } = latest.current;
      if (!base) return false;
      const clock = studioClock();
      const ctx = (p: Production): OpContext => ({ format: findFormat(cfg, p.format), by: 'user', ...clock });
      const shown = run(op, base, ctx(base));
      if (typeof shown === 'string') {
        toast.show(t.refusals[shown], 'error');
        return false;
      }
      latest.current = { production: shown, config: cfg };
      setOptimistic(shown);
      pending.current++;
      try {
        await updateFile(storage, path, (disk) => {
          const fresh = disk === null ? null : parseProduction(disk);
          if (!fresh) throw new EditRefusedError(t.productionUnavailable);
          const next = run(op, fresh, ctx(fresh));
          if (typeof next === 'string') throw new RefusedError(next);
          return mergeProductionText(disk, next);
        });
        return true;
      } catch (err) {
        setOptimistic(null);
        toast.show(err instanceof RefusedError ? t.refusals[err.code] : studioErrorText(err, t), 'error');
        return false;
      } finally {
        pending.current--;
      }
    },
    [storage, path, toast, t],
  );

  return {
    production,
    format,
    files: query.data?.files ?? [],
    loading: query.loading,
    error: query.error,
    missing: !query.loading && !query.error && text === null,
    invalid: text !== null && parsed === null,
    apply,
  };
}
