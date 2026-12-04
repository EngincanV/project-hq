// The `ctx` object every MCP tool, prompt and resource handler receives, bound to one content folder (the API
// handler of the active folder: its file layer, its write queue and its git status). All text reads return a
// `hash` (SHA-256 hex of the text); all writes run through the folder's `serial()` queue, check an optional
// `expectedHash`, enforce the text size limit and refuse obvious credentials (secrets.mjs).
import { HttpError, sha256 } from '../content-fs.mjs';
import { findSecrets } from './secrets.mjs';
import { todayKey } from './model/plan.mjs';
import { parseProjectMeta, projectPath, PROJECTS_DIR } from './model/projects.mjs';

/** Largest text file a tool may write (bytes, UTF-8). */
export const MAX_TEXT_BYTES = 1024 * 1024;

/** A failure the model can act on: becomes a tool result with `isError: true` and this message. */
export class ToolError extends Error {
  /** @param {string} message @param {string} [code] stable machine-readable code */
  constructor(message, code = 'tool_error') {
    super(message);
    this.code = code;
  }
}

/** SHA-256 (hex) of a text, as returned by every read and expected by `expected_hash`. @param {string} text */
export const hashText = (text) => sha256(Buffer.from(text, 'utf8'));

/** Turns file-layer errors into actionable tool errors. */
function toToolError(err, rel) {
  if (err instanceof HttpError) {
    if (err.code === 'file_changed') {
      return new ToolError(
        `${rel} was changed since you read it (expected_hash does not match the file on disk). Read it again, then reapply your change.`,
        'hash_mismatch',
      );
    }
    if (err.code === 'invalid_path') return new ToolError(`Invalid path "${rel}": ${err.message}. Use a path relative to the content folder, without "..", dot-folders or a leading "/".`, 'invalid_path');
    return new ToolError(err.message, err.code);
  }
  return err;
}

/**
 * Throws a ToolError when `text` contains a credential (or one of the `exact` values, such as the MCP token).
 * @param {string} text @param {string} rel @param {(string | null | undefined)[]} [exact]
 */
export function refuseSecrets(text, rel, exact) {
  const found = findSecrets(text, { exact });
  if (found.length) {
    throw new ToolError(
      `Refused to write ${rel}: it contains what looks like a secret (${found.join(', ')}). Content is committed to git and pushed; never store credentials in it. Remove the secret and try again.`,
      'secret_detected',
    );
  }
}

/** The refusal of every write in read-only mode. */
export const readOnlyError = () => new ToolError('The MCP server is in read-only mode: nothing can be written or deleted.', 'read_only');

/**
 * The file layer with every mutating call refused (reads pass through).
 * @param {import('../content-fs.mjs').ContentFs} fs
 * @returns {import('../content-fs.mjs').ContentFs}
 */
function readOnlyFs(fs) {
  const refuse = async () => {
    throw readOnlyError();
  };
  return Object.freeze({ ...fs, write: refuse, remove: refuse, removeEmptyParents: refuse });
}

/**
 * @typedef {object} ToolContext
 * @property {import('../content-fs.mjs').ContentFs} fs the content folder's file layer (paths must be cleaned first);
 *   in read-only mode its write / remove refuse, so even a binary write a tool does itself cannot slip through
 * @property {<T>(fn: () => T | Promise<T>) => Promise<T>} serial the folder's write queue (shared with the app's API)
 * @property {boolean} readOnly write tools are hidden and refused
 * @property {boolean} demo the folder is the throw-away demo copy
 * @property {(text: string, rel: string) => void} refuseSecrets throws when text holds a credential or the MCP token
 * @property {() => string} today the local date, `YYYY-MM-DD`
 * @property {() => string} now the current time, ISO 8601 (log entries, approval times); same clock as `today`
 * @property {(text: string) => string} hash SHA-256 hex of a text
 * @property {(prefix?: string) => Promise<string[]>} list files under a content-relative prefix (recursive, sorted)
 * @property {(rel: string) => Promise<{ text: string, hash: string } | null>} readText null when missing
 * @property {(rel: string, text: string, opts?: WriteOptions) => Promise<{ hash: string, created: boolean }>} writeText
 * @property {(rel: string, fn: (current: string | null) => string | null | Promise<string | null>, opts?: WriteOptions) => Promise<{ hash: string, created: boolean, changed: boolean, text: string | null }>} updateText
 *   read-modify-write inside the queue; `fn` returning null (or the same text) writes nothing
 * @property {(rels: string[], fn: (current: Record<string, string | null>) => Record<string, string | null> | Promise<Record<string, string | null>>, opts?: { expectedHashes?: Record<string, string | undefined>, scan?: boolean }) => Promise<Record<string, { hash: string, created: boolean, changed: boolean }>>} updateTexts
 *   the same for several files at once (one queue slot); `fn` returns the new texts of the files to write
 * @property {(rel: string, opts?: { expectedHash?: string, dir?: boolean }) => Promise<boolean>} remove false when it did not exist
 * @property {() => Promise<{ path: string, kind: string }[]>} changes uncommitted changes (git status)
 * @property {() => Promise<{ slug: string, meta: Record<string, any>, hash: string }[]>} projects every valid project
 * @property {(slug: string) => Promise<{ slug: string, meta: Record<string, any>, hash: string }>} requireProject throws a ToolError for an unknown project
 *
 * @typedef {object} WriteOptions
 * @property {string} [expectedHash] refuse when the file on disk is not this version (missing file = hash of '')
 * @property {boolean} [scan] scan for secrets (default true)
 * @property {boolean} [mustExist] refuse when the file does not exist
 * @property {boolean} [mustNotExist] refuse when the file exists
 */

/**
 * @param {{ api: import('../api.mjs').ApiHandler, readOnly?: boolean, now?: () => Date, secrets?: () => (string | null | undefined)[] }} options
 *   `secrets`: exact values no write may contain (the MCP token)
 * @returns {ToolContext}
 */
export function createToolContext({ api, readOnly = false, now = () => new Date(), secrets = () => [] }) {
  const serial = api.serial;
  // Read-only mode is enforced here, in one place, for every write path: the text helpers below and the raw file
  // layer handed to tools (binary writes). The registry also hides write tools; this is the second line.
  const cfs = readOnly ? readOnlyFs(api.fs) : api.fs;

  async function readText(rel) {
    try {
      const buf = await cfs.read(rel);
      if (!buf) return null;
      const text = buf.toString('utf8');
      return { text, hash: hashText(text) };
    } catch (e) {
      throw toToolError(e, rel);
    }
  }

  function checkText(rel, text, opts) {
    if (Buffer.byteLength(text, 'utf8') > MAX_TEXT_BYTES) {
      throw new ToolError(`Refused to write ${rel}: text files are limited to ${MAX_TEXT_BYTES} bytes.`, 'too_large');
    }
    if (opts.scan !== false) refuseSecrets(text, rel, secrets());
  }

  async function updateText(rel, fn, opts = {}) {
    if (readOnly) throw readOnlyError();
    return serial(async () => {
      let current;
      try {
        const buf = await cfs.read(rel);
        current = buf ? buf.toString('utf8') : null;
      } catch (e) {
        throw toToolError(e, rel);
      }
      if (opts.mustExist && current === null) throw new ToolError(`${rel} does not exist.`, 'not_found');
      if (opts.mustNotExist && current !== null) throw new ToolError(`${rel} already exists.`, 'exists');
      if (opts.expectedHash && hashText(current ?? '') !== opts.expectedHash.trim().toLowerCase()) {
        throw toToolError(new HttpError(409, 'changed', 'file_changed'), rel);
      }
      const next = await fn(current);
      if (next === null || next === current) {
        return { hash: hashText(current ?? ''), created: false, changed: false, text: current };
      }
      checkText(rel, next, opts);
      try {
        await cfs.write(rel, next);
      } catch (e) {
        throw toToolError(e, rel);
      }
      return { hash: hashText(next), created: current === null, changed: true, text: next };
    });
  }

  async function updateTexts(rels, fn, opts = {}) {
    if (readOnly) throw readOnlyError();
    return serial(async () => {
      /** @type {Record<string, string | null>} */
      const current = {};
      for (const rel of rels) {
        try {
          const buf = await cfs.read(rel);
          current[rel] = buf ? buf.toString('utf8') : null;
        } catch (e) {
          throw toToolError(e, rel);
        }
        const expected = opts.expectedHashes?.[rel];
        if (expected && hashText(current[rel] ?? '') !== expected.trim().toLowerCase()) {
          throw toToolError(new HttpError(409, 'changed', 'file_changed'), rel);
        }
      }
      const next = await fn({ ...current });
      const writes = Object.entries(next).filter(([rel, text]) => text !== null && text !== current[rel]);
      for (const [rel, text] of writes) checkText(rel, /** @type {string} */ (text), opts);
      /** @type {Record<string, { hash: string, created: boolean, changed: boolean }>} */
      const out = {};
      for (const rel of new Set([...rels, ...Object.keys(next)])) {
        const text = next[rel] ?? current[rel] ?? '';
        out[rel] = { hash: hashText(text), created: false, changed: false };
      }
      for (const [rel, text] of writes) {
        try {
          await cfs.write(rel, /** @type {string} */ (text));
        } catch (e) {
          throw toToolError(e, rel);
        }
        out[rel] = { hash: hashText(/** @type {string} */ (text)), created: current[rel] === null || current[rel] === undefined, changed: true };
      }
      return out;
    });
  }

  async function projects() {
    const files = await cfs.list(PROJECTS_DIR);
    const slugs = files.map((f) => /^projects\/([^/]+)\/project\.json$/.exec(f)?.[1]).filter(Boolean);
    const out = [];
    for (const slug of slugs) {
      const file = await readText(projectPath(slug, 'project.json'));
      const meta = file && parseProjectMeta(file.text);
      if (meta) out.push({ slug, meta, hash: file.hash });
    }
    const ao = (p) => p.meta.order ?? Number.MAX_SAFE_INTEGER;
    return out.sort((a, b) => ao(a) - ao(b) || a.meta.name.localeCompare(b.meta.name));
  }

  return {
    fs: cfs,
    serial,
    readOnly,
    demo: Boolean(api.demo),
    refuseSecrets: (text, rel) => refuseSecrets(text, rel, secrets()),
    today: () => todayKey(now()),
    now: () => now().toISOString(),
    hash: hashText,
    async list(prefix = '') {
      try {
        return await cfs.list(prefix);
      } catch (e) {
        throw toToolError(e, prefix);
      }
    },
    readText,
    async writeText(rel, text, opts = {}) {
      const r = await updateText(rel, () => text, opts);
      return { hash: r.hash, created: r.created };
    },
    updateText,
    updateTexts,
    async remove(rel, opts = {}) {
      if (readOnly) throw readOnlyError();
      return serial(async () => {
        try {
          const exists = (await cfs.size(rel)) !== null;
          if (!exists && !opts.dir) return false;
          await cfs.remove(rel, { dir: opts.dir, baseHash: opts.expectedHash });
          return true;
        } catch (e) {
          throw toToolError(e, rel);
        }
      });
    },
    changes: () => api.changes(),
    projects,
    async requireProject(slug) {
      const file = await readText(projectPath(slug, 'project.json'));
      const meta = file && parseProjectMeta(file.text);
      if (!meta) {
        const known = (await projects()).map((p) => p.slug);
        throw new ToolError(
          `Unknown project "${slug}". Known projects: ${known.length ? known.join(', ') : '(none)'}. Use project_list to see them.`,
          'unknown_project',
        );
      }
      return { slug, meta, hash: /** @type {{ hash: string }} */ (file).hash };
    },
  };
}
