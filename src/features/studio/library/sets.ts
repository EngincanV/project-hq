// Character and visual sets share one shape on disk (`<kind>s/<id>/<kind>.json` + guide.md + small images). A
// SetSpec holds what differs per kind; the hooks and components take one.
import { assetBaseName, uniqueAssetName } from '../../../components/markdown/assets';
import { slugify } from '../../../data';
import {
  characterDir,
  charactersDir,
  checkStudioFile,
  CHARACTER_FILE,
  createCharacterSet,
  createVisualSet,
  fileExtension,
  isStudioFileName,
  isStudioName,
  mergeCharacterSetText,
  mergeVisualSetText,
  parseCharacterSet,
  parseVisualSet,
  uniqueStudioName,
  visualDir,
  visualsDir,
  VISUAL_FILE,
  type CharacterSet,
  type VisualSet,
} from '../model';

export type SetKind = 'character' | 'visual';

/** A new set id from its name: a slug no folder uses yet, at most 60 characters with any "-2" suffix. */
export function newSetId(name: string, taken: Iterable<string>, kind: SetKind): string {
  return uniqueStudioName(slugify(name), taken, kind);
}
export type AnySet = CharacterSet | VisualSet;

export interface SetSpec<S extends AnySet = AnySet> {
  kind: SetKind;
  /** Route segment under `/p/:slug/studio/`. */
  route: 'characters' | 'visuals';
  /** JSON file name inside the set folder. */
  jsonFile: string;
  /** Folder holding all sets of this kind. */
  listDir: (slug: string) => string;
  /** A set's folder, or a file inside it. */
  dir: (slug: string, id: string, file?: string) => string;
  parse: (text: string) => S | null;
  merge: (existingText: string | null, next: S) => string;
  create: (name: string) => S;
}

export const CHARACTER_SPEC: SetSpec<CharacterSet> = {
  kind: 'character',
  route: 'characters',
  jsonFile: CHARACTER_FILE,
  listDir: charactersDir,
  dir: characterDir,
  parse: parseCharacterSet,
  merge: mergeCharacterSetText,
  create: (name) => createCharacterSet(name),
};

export const VISUAL_SPEC: SetSpec<VisualSet> = {
  kind: 'visual',
  route: 'visuals',
  jsonFile: VISUAL_FILE,
  listDir: visualsDir,
  dir: visualDir,
  parse: parseVisualSet,
  merge: mergeVisualSetText,
  create: (name) => createVisualSet(name),
};

/** A set folder from a listing: its folder name and whether that name follows the studio name rule. */
export interface SetFolder {
  id: string;
  valid: boolean;
}

/**
 * The sets in a listing of `listDir`: folders that hold the kind's JSON file, in listing order. Folders whose name
 * breaks the studio name rule are included (flagged), so a set made by hand or by another tool never vanishes.
 */
export function setFoldersIn(listDir: string, jsonFile: string, paths: readonly string[]): SetFolder[] {
  const folders: SetFolder[] = [];
  for (const p of paths) {
    if (!p.startsWith(`${listDir}/`)) continue;
    const [id, file, ...more] = p.slice(listDir.length + 1).split('/');
    if (more.length === 0 && file === jsonFile && id) folders.push({ id, valid: isStudioName(id) });
  }
  return folders;
}

/** File names directly inside a set folder (nested files keep their sub path). */
export function filesIn(dir: string, paths: readonly string[]): string[] {
  return paths.filter((p) => p.startsWith(`${dir}/`)).map((p) => p.slice(dir.length + 1));
}

export type ImageCheck =
  | { ok: true; name: string }
  | { ok: false; reason: 'type' }
  | { ok: false; reason: 'size'; maxBytes: number };

/**
 * Whether an uploaded file may become a set image (studio limits: images only, 5 MB, SVG 1 MB), and the unique,
 * file-safe name it is stored under: "Side View.PNG" -> "side-view.png" (or "side-view-2.png" when taken).
 */
export function checkSetImage(file: { name: string; size: number }, taken: Iterable<string>): ImageCheck {
  const check = checkStudioFile(file.name, file.size);
  if (!check.ok) return check.reason === 'size' ? { ok: false, reason: 'size', maxBytes: check.maxBytes } : { ok: false, reason: 'type' };
  if (check.type !== 'image') return { ok: false, reason: 'type' };
  const name = uniqueAssetName(assetBaseName(file.name), fileExtension(file.name).slice(1), taken);
  return isStudioFileName(name) ? { ok: true, name } : { ok: false, reason: 'type' };
}

/** "5 MB" / "1 MB" for a byte limit. */
export function formatLimit(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}
