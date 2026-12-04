// The file layer of the content folder, shared by the local API (api.mjs) and the MCP server (mcp/).
// createContentFs({ root, contentDir }) → list / read / write / remove / stamp with the same safety rules
// everywhere: validated content-relative paths (cleanRelPath), realpath containment in the content folder, no
// dot-files or dot-folders (also not through symlinks), atomic tmp + rename writes, and empty parent folders
// removed after a delete. It does not queue anything: callers run writes through their own `serial()` queue.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { git } from './git.mjs';

/** Error with an HTTP status and a stable `code` (see api.mjs CODES). */
export class HttpError extends Error {
  /** @param {number} status @param {string} message @param {string} code */
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const INVALID_PATH = 'invalid_path';
const IS_DIRECTORY = 'is_directory';
const FILE_CHANGED = 'file_changed';

/** SHA-256 (hex) of a string or bytes: the hash the base-hash checks compare. */
export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/**
 * Validate a content-relative POSIX path. Returns the cleaned path (no trailing slash).
 * Rejects empty, absolute, backslash, NUL, `.`/`..` segments and dot-files/dot-folders.
 * @param {unknown} p
 * @param {{ allowEmpty?: boolean }} [opts]
 */
export function cleanRelPath(p, opts = {}) {
  if (typeof p !== 'string') throw new HttpError(400, 'path required', INVALID_PATH);
  let s = p;
  if (s.endsWith('/')) s = s.slice(0, -1);
  if (s === '') {
    if (opts.allowEmpty) return '';
    throw new HttpError(400, 'path required', INVALID_PATH);
  }
  if (s.length > 1024) throw new HttpError(400, 'path too long', INVALID_PATH);
  if (s.includes('\0') || s.includes('\\')) throw new HttpError(400, 'invalid path', INVALID_PATH);
  if (s.startsWith('/') || /^[a-zA-Z]:/.test(s) || path.isAbsolute(s)) throw new HttpError(400, 'absolute paths are not allowed', INVALID_PATH);
  for (const seg of s.split('/')) {
    if (seg === '' || seg === '.' || seg === '..') throw new HttpError(400, 'invalid path segment', INVALID_PATH);
    if (seg.startsWith('.')) throw new HttpError(400, 'dot-files are not allowed', INVALID_PATH);
  }
  return s;
}

/**
 * @param {{ root: string, contentDir?: string }} options
 */
export function createContentFs({ root, contentDir = 'content' }) {
  const rootAbs = path.resolve(root);
  const contentAbs = path.resolve(rootAbs, contentDir);
  if (contentAbs !== rootAbs && !contentAbs.startsWith(rootAbs + path.sep)) {
    throw new Error('contentDir must be inside root');
  }
  /** pathspec for git commands run with cwd = rootAbs */
  const contentSpec = path.relative(rootAbs, contentAbs).split(path.sep).join('/') || '.';

  async function realContent() {
    await fs.mkdir(contentAbs, { recursive: true });
    return fs.realpath(contentAbs);
  }

  /** Absolute path for a validated relative path; resolves symlinks of the nearest existing ancestor. */
  async function resolveSafe(rel) {
    const real = await realContent();
    const abs = path.resolve(contentAbs, ...rel.split('/'));
    let probe = abs;
    const rest = [];
    // walk up to the nearest existing ancestor and resolve it
    for (;;) {
      try {
        const r = await fs.realpath(probe);
        const full = path.join(r, ...rest.reverse());
        if (full !== real && !full.startsWith(real + path.sep)) throw new HttpError(400, 'path escapes the content folder', INVALID_PATH);
        // A symlink must not lead into a dot-folder inside the content folder either (e.g. `.git` when the
        // content folder is the repo root).
        if (path.relative(real, full).split(path.sep).some((seg) => seg.startsWith('.') && seg !== '')) {
          throw new HttpError(400, 'dot-files are not allowed', INVALID_PATH);
        }
        return full;
      } catch (e) {
        if (e instanceof HttpError) throw e;
        if (probe === contentAbs || probe === path.dirname(probe)) throw new HttpError(400, 'invalid path', INVALID_PATH);
        rest.push(path.basename(probe));
        probe = path.dirname(probe);
      }
    }
  }

  /**
   * Like resolveSafe, but resolves only the parent folder: the result names the entry itself, so writes replace a
   * symlink instead of writing through it, and deletes remove the link, never its target (or the content root).
   */
  async function resolveEntry(rel) {
    const slash = rel.lastIndexOf('/');
    const parent = slash === -1 ? await realContent() : await resolveSafe(rel.slice(0, slash));
    return path.join(parent, rel.slice(slash + 1));
  }

  /** Every file under `prefix` (recursive, sorted, dot entries skipped); a file prefix returns `[prefix]`. */
  async function list(prefix = '') {
    const real = await realContent();
    const out = [];
    async function walk(dir, rel) {
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (e.name.startsWith('.')) continue;
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) await walk(path.join(dir, e.name), r);
        else if (e.isFile()) out.push(r);
      }
    }
    let start = real;
    let startRel = '';
    if (prefix) {
      start = await resolveSafe(prefix);
      startRel = prefix;
      try {
        const st = await fs.stat(start);
        if (st.isFile()) return [prefix];
      } catch {
        return [];
      }
    }
    await walk(start, startRel);
    return out.sort();
  }

  /** The bytes of a file, or null when it does not exist or is not a file. */
  async function read(rel) {
    const abs = await resolveSafe(rel);
    try {
      const st = await fs.stat(abs);
      if (!st.isFile()) return null;
      return await fs.readFile(abs);
    } catch {
      return null;
    }
  }

  /** Size in bytes of a file, or null when it does not exist or is not a file. */
  async function size(rel) {
    const abs = await resolveSafe(rel);
    try {
      const st = await fs.stat(abs);
      return st.isFile() ? st.size : null;
    } catch {
      return null;
    }
  }

  /**
   * A fingerprint of the content folder (every file's path, size and mtime) plus the git HEAD. It changes when
   * anything edits the folder, including tools other than this app (an editor, a coding agent, `git pull`).
   */
  async function stamp() {
    const real = await realContent();
    const files = await list('');
    const hash = createHash('sha1');
    const stats = await Promise.all(
      files.map((rel) => fs.stat(path.join(real, ...rel.split('/'))).then((st) => `${st.size}:${st.mtimeMs}`, () => '-')),
    );
    files.forEach((rel, i) => hash.update(`${rel}\0${stats[i]}\n`));
    const head = await git(rootAbs, ['rev-parse', '--verify', '--quiet', 'HEAD']);
    hash.update(`HEAD ${head.code === 0 ? head.stdout.trim() : ''}`);
    return hash.digest('hex');
  }

  async function removeEmptyParents(absFile) {
    const real = await realContent();
    let dir = path.dirname(absFile);
    while (dir.startsWith(real + path.sep)) {
      try {
        await fs.rmdir(dir);
      } catch {
        return;
      }
      dir = path.dirname(dir);
    }
  }

  /**
   * Refuses a write when the caller saw another version of the file than the one on disk now. `expected` is the
   * SHA-256 (hex) of the content the caller last saw; a missing file counts as empty. No `expected` = no check.
   */
  async function checkBaseHash(abs, expected) {
    if (typeof expected !== 'string' || !expected) return;
    let current = Buffer.alloc(0);
    try {
      current = await fs.readFile(abs);
    } catch {
      // missing = empty
    }
    if (sha256(current) !== expected.trim().toLowerCase()) {
      throw new HttpError(409, 'The file was changed outside the app since it was loaded', FILE_CHANGED);
    }
  }

  /**
   * Writes a file atomically (temp file + rename), creating parent folders. With `baseHash`, refuses (409
   * `file_changed`) when the file on disk is not the version the caller saw.
   * @param {string} rel validated content-relative path
   * @param {Buffer | Uint8Array | string} data
   * @param {{ baseHash?: string }} [opts]
   */
  async function write(rel, data, opts = {}) {
    const abs = await resolveEntry(rel);
    await checkBaseHash(abs, opts.baseHash);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    const tmp = path.join(path.dirname(abs), `.${path.basename(abs)}.${process.pid}.${Date.now()}.tmp`);
    await fs.writeFile(tmp, data);
    await fs.rename(tmp, abs);
  }

  /**
   * Deletes a file (or with `dir`, a folder and everything in it), then removes parent folders left empty.
   * A missing entry is not an error; a folder without `dir` is (400 `is_directory`).
   * @param {string} rel @param {{ dir?: boolean, baseHash?: string }} [opts]
   */
  async function remove(rel, opts = {}) {
    const abs = await resolveEntry(rel);
    if (opts.dir) await fs.rm(abs, { recursive: true, force: true });
    else {
      try {
        const st = await fs.lstat(abs);
        if (st.isDirectory()) throw new HttpError(400, 'is a directory (use dir=1)', IS_DIRECTORY);
      } catch (e) {
        if (e instanceof HttpError) throw e;
      }
      await checkBaseHash(abs, opts.baseHash);
      await fs.rm(abs, { force: true });
    }
    await removeEmptyParents(abs);
  }

  return {
    /** absolute repository root */
    root: rootAbs,
    /** absolute content folder (not realpath'd) */
    contentAbs,
    /** git pathspec of the content folder, relative to the root */
    contentSpec,
    realContent,
    resolveSafe,
    resolveEntry,
    list,
    read,
    size,
    stamp,
    write,
    remove,
    removeEmptyParents,
    checkBaseHash,
  };
}

/** @typedef {ReturnType<typeof createContentFs>} ContentFs */
