// All productions of a project in one query (list productions/, read every production.json in parallel), plus
// create (scaffolded from a format and its templates) and remove.
import { useCallback, useMemo } from 'react';
import { flushAll, slugify, useStorageQuery } from '../../data';
import { useStorage, type Storage } from '../../storage';
import { noteStudioRemove, noteStudioWrite } from './budget';
import { localToday } from './clock';
import {
  docPath,
  findFormat,
  isStudioName,
  uniqueStudioName,
  parseProduction,
  PRODUCTION_FILE,
  productionDir,
  productionsDir,
  scaffoldProduction,
  type Production,
  type Refusal,
  type StudioConfig,
} from './model';
import { AlreadyExistsError, createFile } from './queue';

export interface ProductionEntry {
  /** Folder name under productions/. */
  id: string;
  /** Content path of its production.json. */
  path: string;
  /** null when production.json is not a JSON object (still listed, so nothing disappears silently). */
  production: Production | null;
}

export interface NewProductionRequest {
  title: string;
  formatId: string;
  due?: string;
  summary?: string;
}

/** Thrown by `create` when the shared model refuses the new production. */
export class ProductionRefusedError extends Error {
  constructor(readonly refusal: Refusal) {
    super(refusal.message);
  }
}

/** Ids of the production folders that hold a production.json, from a listing of productions/. */
export function productionIds(dir: string, paths: readonly string[]): string[] {
  const ids: string[] = [];
  for (const path of paths) {
    const rest = path.slice(dir.length + 1).split('/');
    if (rest.length === 2 && rest[1] === PRODUCTION_FILE && rest[0]) ids.push(rest[0]);
  }
  return ids;
}

/** Folder names in use under productions/ (with or without production.json). */
function folderNames(dir: string, paths: readonly string[]): Set<string> {
  return new Set(paths.map((p) => p.slice(dir.length + 1).split('/')[0]).filter(Boolean));
}

/** A new production id from its title: a slug, unique among `taken`, that always follows the studio name rule. */
export function newProductionId(title: string, taken: Iterable<string>): string {
  return uniqueStudioName(slugify(title), taken, 'production');
}

/** Loads every production of a project. */
export async function loadProductions(storage: Storage, slug: string): Promise<ProductionEntry[]> {
  const dir = productionsDir(slug);
  const ids = productionIds(dir, await storage.list(dir));
  const texts = await Promise.all(ids.map((id) => storage.readText(productionDir(slug, id, PRODUCTION_FILE))));
  return ids.map((id, i) => ({
    id,
    path: productionDir(slug, id, PRODUCTION_FILE),
    production: texts[i] === null ? null : parseProduction(texts[i] ?? ''),
  }));
}

/**
 * Scaffolds a production of `formatId` and writes its files (production.json plus the format's starter
 * artefacts, rendered from the templates in storage) into a NEW folder: the id is one no folder under productions/
 * uses, and no file is ever written over an existing one (a folder that appears in the meantime, e.g. made by the
 * MCP server, makes the write refuse with `AlreadyExistsError`). Returns the new id.
 */
export async function createProductionFiles(
  storage: Storage,
  slug: string,
  config: StudioConfig,
  request: NewProductionRequest,
  today: string = localToday(),
): Promise<string> {
  const dir = productionsDir(slug);
  const id = newProductionId(request.title, folderNames(dir, await storage.list(dir)));
  const format = findFormat(config, request.formatId);
  const names = [...new Set((format?.artifacts ?? []).map((a) => a.template).filter((n): n is string => !!n && isStudioName(n)))];
  const texts = await Promise.all(names.map((name) => storage.readText(docPath(slug, 'template', name))));
  const templates: Record<string, string> = {};
  names.forEach((name, i) => {
    const text = texts[i];
    if (text !== null && text !== undefined) templates[name] = text;
  });
  const result = scaffoldProduction({
    config,
    formatId: request.formatId,
    title: request.title,
    id,
    today,
    templates,
    summary: request.summary?.trim() || undefined,
    due: request.due || undefined,
  });
  if (!result.ok) throw new ProductionRefusedError(result);
  // production.json last: the board only lists a production once its folder is complete.
  const entries = Object.entries(result.files).sort(([a], [b]) => Number(a === PRODUCTION_FILE) - Number(b === PRODUCTION_FILE));
  if ((await storage.list(productionDir(slug, id))).length > 0) throw new AlreadyExistsError(productionDir(slug, id));
  for (const [file, text] of entries) {
    const path = productionDir(slug, id, file);
    try {
      await createFile(storage, path, text);
    } catch (err) {
      throw err instanceof AlreadyExistsError ? new AlreadyExistsError(productionDir(slug, id)) : err;
    }
    noteStudioWrite(storage, slug, path, new TextEncoder().encode(text).byteLength);
  }
  return id;
}

export function useProductions(slug: string) {
  const storage = useStorage();
  const query = useStorageQuery(`studio-productions:${slug}`, (s) => loadProductions(s, slug));
  const productions = useMemo(() => query.data ?? [], [query.data]);

  const create = useCallback(
    (config: StudioConfig, request: NewProductionRequest) => createProductionFiles(storage, slug, config, request),
    [storage, slug],
  );

  /** Deletes the production folder with every file in it. */
  const remove = useCallback(
    async (id: string) => {
      await flushAll(); // an open artefact editor would otherwise write its pending edit back
      await storage.removeDir(productionDir(slug, id));
      noteStudioRemove(storage, slug, productionDir(slug, id));
    },
    [storage, slug],
  );

  return { productions, loading: query.loading, error: query.error, reload: query.reload, create, remove };
}
