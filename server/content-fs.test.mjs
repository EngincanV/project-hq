// The content folder's file layer: path safety, atomic writes, base-hash checks, listing and deletes.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanRelPath, createContentFs, HttpError, sha256 } from './content-fs.mjs';

let root;
let cfs;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-cfs-test-'));
  fs.mkdirSync(path.join(root, 'content'));
  cfs = createContentFs({ root, contentDir: 'content' });
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const abs = (rel) => path.join(root, 'content', ...rel.split('/'));

describe('cleanRelPath', () => {
  it('accepts content-relative paths and strips a trailing slash', () => {
    expect(cleanRelPath('projects/a/notes/x.md')).toBe('projects/a/notes/x.md');
    expect(cleanRelPath('projects/')).toBe('projects');
    expect(cleanRelPath('', { allowEmpty: true })).toBe('');
  });
  it.each(['', '../x', 'a/../b', '/etc/passwd', 'C:/x', 'a\\b', 'a//b', '.git/config', 'a/.hidden', './a', 'a\0b', 7, null])(
    'refuses %j',
    (p) => {
      expect(() => cleanRelPath(p)).toThrow(HttpError);
    },
  );
});

describe('createContentFs', () => {
  it('refuses a content folder outside the root', () => {
    expect(() => createContentFs({ root, contentDir: '../elsewhere' })).toThrow(/inside root/);
  });

  it('writes atomically, creates folders, reads and lists (dot entries skipped)', async () => {
    await cfs.write('projects/a/notes/x.md', 'hello');
    await cfs.write('b.txt', Buffer.from('bytes'));
    fs.writeFileSync(path.join(root, 'content', '.hidden'), 'x');
    expect((await cfs.read('projects/a/notes/x.md')).toString()).toBe('hello');
    expect(await cfs.read('missing.md')).toBeNull();
    expect(await cfs.read('projects')).toBeNull();
    expect(await cfs.size('b.txt')).toBe(5);
    expect(await cfs.list('')).toEqual(['b.txt', 'projects/a/notes/x.md']);
    expect(await cfs.list('projects/a/notes/x.md')).toEqual(['projects/a/notes/x.md']);
    expect(await cfs.list('nope')).toEqual([]);
    expect(fs.readdirSync(abs('projects/a/notes'))).toEqual(['x.md']); // no temp file left behind
  });

  it('checks the base hash (missing file = empty)', async () => {
    await expect(cfs.write('n.md', 'one', { baseHash: sha256('') })).resolves.toBeUndefined();
    await expect(cfs.write('n.md', 'two', { baseHash: sha256('') })).rejects.toMatchObject({ status: 409, code: 'file_changed' });
    await cfs.write('n.md', 'two', { baseHash: sha256('one').toUpperCase() });
    expect(fs.readFileSync(abs('n.md'), 'utf8')).toBe('two');
    await expect(cfs.remove('n.md', { baseHash: sha256('one') })).rejects.toMatchObject({ code: 'file_changed' });
  });

  it('deletes files and folders and removes empty parents, never the content folder', async () => {
    await cfs.write('projects/a/notes/x.md', 'x');
    await expect(cfs.remove('projects/a/notes')).rejects.toMatchObject({ code: 'is_directory' });
    await cfs.remove('projects/a/notes/x.md');
    expect(fs.existsSync(abs('projects'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'content'))).toBe(true);
    await cfs.write('p/q/r.md', 'r');
    await cfs.remove('p', { dir: true });
    expect(fs.existsSync(abs('p'))).toBe(false);
    await expect(cfs.remove('never-there.md')).resolves.toBeUndefined();
  });

  it('does not follow symlinks out of the content folder or into dot-folders', async () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-cfs-outside-'));
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'secret');
    fs.symlinkSync(outside, abs('link'));
    fs.mkdirSync(abs('.git'));
    fs.symlinkSync(abs('.git'), abs('gitlink'));
    try {
      await expect(cfs.read('link/secret.txt')).rejects.toMatchObject({ code: 'invalid_path' });
      await expect(cfs.write('link/new.txt', 'x')).rejects.toMatchObject({ code: 'invalid_path' });
      await expect(cfs.write('gitlink/config', 'x')).rejects.toMatchObject({ code: 'invalid_path' });
      // deleting the link removes the link, not its target
      await cfs.remove('link');
      expect(fs.existsSync(path.join(outside, 'secret.txt'))).toBe(true);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it('stamps change when a file changes', async () => {
    await cfs.write('a.md', 'a');
    const first = await cfs.stamp();
    await cfs.write('a.md', 'ab');
    expect(await cfs.stamp()).not.toBe(first);
  });
});
