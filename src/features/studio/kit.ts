// The starter kits: loaded on demand (they are large and only "Set up Studio" needs them), and written into a
// project's studio folder. Files that already exist are never overwritten, so running setup on a folder that already
// holds docs (or a half-finished setup) only adds what is missing.
import type { Storage } from '../../storage';
import { studioDir, type StarterKitInfo, type StudioLang } from './model';
import { AlreadyExistsError, createFile } from './queue';

/** The kits module (shared/studio/kits), as its own chunk. */
export function loadKits() {
  return import('../../../shared/studio/kits/index.mjs');
}

/** The starter kits offered in a language. */
export async function listStarterKits(lang: StudioLang): Promise<StarterKitInfo[]> {
  return (await loadKits()).listKits(lang);
}

export interface KitResult {
  /** Content paths written. */
  written: string[];
  /** Content paths left alone because they existed. */
  skipped: string[];
}

export async function installKit(storage: Storage, slug: string, kitId: string, lang: StudioLang): Promise<KitResult> {
  const kit = (await loadKits()).buildKit(kitId, lang);
  if (!kit) throw new Error(`Unknown starter kit "${kitId}"`);
  const existing = new Set(await storage.list(studioDir(slug)));
  const result: KitResult = { written: [], skipped: [] };
  // studio.json last: the tab switches from "Set up Studio" to the studio once it exists, by then all docs are there.
  const entries = Object.entries(kit.files).sort(([a], [b]) => Number(a === 'studio.json') - Number(b === 'studio.json'));
  for (const [rel, text] of entries) {
    const path = studioDir(slug, rel);
    if (existing.has(path)) {
      result.skipped.push(path);
      continue;
    }
    try {
      await createFile(storage, path, text);
      result.written.push(path);
    } catch (err) {
      if (!(err instanceof AlreadyExistsError)) throw err;
      result.skipped.push(path);
    }
  }
  return result;
}
