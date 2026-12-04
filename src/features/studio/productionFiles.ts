// Pure helpers for the files of a production folder: the artefact tabs (the format's starter artefacts first,
// then any other text file in the folder, sub-folders included), the images, the rest, and the rules for a new file
// name. Nothing in the folder is left out: an AI assistant may put files anywhere in it.
import {
  checkStudioFile,
  isImageFileName,
  isStudioFileName,
  listArtifacts,
  PRODUCTION_FILE,
  type StudioFormat,
} from './model';

export interface ArtifactTab {
  file: string;
  /** The artefact title from the format, or the file name for loose files. */
  title: string;
  /** The file is in the folder (a starter artefact may not exist yet; it is created on first edit). */
  exists: boolean;
  /** Id of the stage the artefact belongs to, when the format says so. */
  stage?: string;
  /** Listed by the format (false = a file someone added). */
  fromFormat: boolean;
}

/** A text file the artefact editor can open: a plain name directly in the folder, text type, not production.json. */
export function isArtifactFileName(name: string): boolean {
  if (!isStudioFileName(name) || name === PRODUCTION_FILE) return false;
  const check = checkStudioFile(name, 0);
  return check.ok && check.type === 'text';
}

/** A text file in a sub-folder the editor can open: sane segments (no hidden ones), a text type. */
function isNestedTextFile(path: string): boolean {
  const parts = path.split('/');
  if (parts.length < 2 || parts.some((p) => !p || p.startsWith('.'))) return false;
  const check = checkStudioFile(parts[parts.length - 1], 0);
  return check.ok && check.type === 'text';
}

/**
 * Tabs for every text file in the production folder: the format's artefacts in order, then loose files by name,
 * then text files in sub-folders by their relative path.
 */
export function artifactTabs(format: StudioFormat | undefined, files: readonly string[]): ArtifactTab[] {
  const topLevel = files.filter((f) => !f.includes('/'));
  const tabs: ArtifactTab[] = listArtifacts(format, topLevel)
    .filter((a) => isArtifactFileName(a.file))
    .map((a) => ({ file: a.file, title: a.title || a.file, exists: a.exists, stage: a.stage, fromFormat: true }));
  const listed = new Set(tabs.map((t) => t.file));
  const loose = topLevel
    .filter((f) => isArtifactFileName(f) && !listed.has(f))
    .sort((a, b) => a.localeCompare(b))
    .map((file) => ({ file, title: file, exists: true, fromFormat: false }));
  const nested = files
    .filter((f) => f.includes('/') && isNestedTextFile(f))
    .sort((a, b) => a.localeCompare(b))
    .map((file) => ({ file, title: file, exists: true, fromFormat: false }));
  return [...tabs, ...loose, ...nested];
}

/** Every image in the production folder (assets/ and anywhere else), by relative path. */
export function productionImages(files: readonly string[]): string[] {
  return files
    .filter((f) => !f.split('/').some((p) => p.startsWith('.')) && isImageFileName(f.slice(f.lastIndexOf('/') + 1)))
    .sort((a, b) => a.localeCompare(b));
}

/** Files that are neither production.json, a text tab nor an image (e.g. a video an agent put there by mistake). */
export function otherProductionFiles(files: readonly string[]): string[] {
  const tabs = new Set(artifactTabs(undefined, files).map((t) => t.file));
  const images = new Set(productionImages(files));
  return files
    .filter((f) => f !== PRODUCTION_FILE && !tabs.has(f) && !images.has(f))
    .sort((a, b) => a.localeCompare(b));
}

export type FileNameProblem = 'required' | 'invalid' | 'type' | 'reserved' | 'exists';

/** Why `name` cannot be a new file in the production folder, or undefined when it can. */
export function fileNameProblem(name: string, existing: readonly string[]): FileNameProblem | undefined {
  const value = name.trim();
  if (!value) return 'required';
  if (value === PRODUCTION_FILE) return 'reserved';
  if (!isStudioFileName(value)) return 'invalid';
  const check = checkStudioFile(value, 0);
  if (!check.ok || check.type !== 'text') return 'type';
  if (existing.includes(value)) return 'exists';
  return undefined;
}

/** The text a new file starts with: a heading for Markdown, nothing for other text files. */
export function newFileText(name: string): string {
  return name.toLowerCase().endsWith('.md') ? `# ${name.replace(/\.md$/i, '')}\n\n` : '';
}
