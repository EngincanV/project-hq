// How much of its 100 MB budget a studio folder uses, for the upload checks and the Setup meter. Sizes are measured
// lazily and kept per storage and project for the session: each measurement lists the folder (cheap) and reads only
// the files it has not sized yet (the first one reads every file once; later ones only what is new, e.g. images an
// assistant added through MCP). Files written or removed through the app update the cache directly, so an upload
// never re-reads the studio.
import type { Storage } from '../../storage';
import { studioDir, studioUsage, wouldExceedBudget, type StudioUsage } from './model';

type Sizes = Map<string, number>;

const caches = new WeakMap<Storage, Map<string, { sizes: Sizes; running?: Promise<Sizes> }>>();

function entryFor(storage: Storage, slug: string) {
  let bySlug = caches.get(storage);
  if (!bySlug) caches.set(storage, (bySlug = new Map()));
  let entry = bySlug.get(slug);
  if (!entry) bySlug.set(slug, (entry = { sizes: new Map() }));
  return entry;
}

async function refresh(storage: Storage, slug: string): Promise<Sizes> {
  const entry = entryFor(storage, slug);
  if (entry.running) return entry.running;
  const run = (async () => {
    const paths = await storage.list(studioDir(slug));
    const listed = new Set(paths);
    for (const path of [...entry.sizes.keys()]) if (!listed.has(path)) entry.sizes.delete(path);
    const unknown = paths.filter((p) => !entry.sizes.has(p));
    const sizes = await Promise.all(unknown.map(async (path) => (await storage.readBytes(path))?.byteLength ?? 0));
    unknown.forEach((path, i) => entry.sizes.set(path, sizes[i]));
    return entry.sizes;
  })();
  entry.running = run;
  try {
    return await run;
  } finally {
    entry.running = undefined;
  }
}

/** The studio's usage (see the file comment for what is read). */
export async function measureStudio(storage: Storage, slug: string, { fresh = false } = {}): Promise<StudioUsage> {
  if (fresh) entryFor(storage, slug).sizes.clear();
  const sizes = await refresh(storage, slug);
  return studioUsage([...sizes].map(([path, size]) => ({ path, size })));
}

/** Records a file the app wrote into the studio (no-op for paths outside it). */
export function noteStudioWrite(storage: Storage, slug: string, path: string, size: number): void {
  if (path.startsWith(`${studioDir(slug)}/`)) entryFor(storage, slug).sizes.set(path, size);
}

/** Records files the app removed from the studio: one path or every path under a folder. */
export function noteStudioRemove(storage: Storage, slug: string, pathOrDir: string): void {
  const { sizes } = entryFor(storage, slug);
  for (const path of [...sizes.keys()]) if (path === pathOrDir || path.startsWith(`${pathOrDir}/`)) sizes.delete(path);
}

export type BudgetCheck =
  | { ok: true; usage: StudioUsage; /** the studio is at the warning level after the addition */ warn: boolean }
  | { ok: false; usage: StudioUsage };

/** Whether `addBytes` more still fit in the studio's budget, and whether it is then at the warning level. */
export async function checkStudioBudget(storage: Storage, slug: string, addBytes: number): Promise<BudgetCheck> {
  const usage = await measureStudio(storage, slug);
  if (wouldExceedBudget(usage, addBytes)) return { ok: false, usage };
  const after = studioUsage([{ path: '', size: usage.bytes + Math.max(0, addBytes) }], usage.budget);
  return { ok: true, usage, warn: after.level !== 'ok' };
}

/** "12.4 MB", "830 KB" in the given locale (powers of 1024, like the limits). */
export function formatBytes(bytes: number, locale: string): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}
