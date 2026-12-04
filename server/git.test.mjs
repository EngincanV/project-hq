// git(): a content repo's own config cannot make it run a program on every status (core.fsmonitor, I-7).
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { git } from './git.mjs';

describe('git', () => {
  it('ignores core.fsmonitor from the repository config', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-git-fsmonitor-'));
    try {
      execFileSync('git', ['init', '-q'], { cwd: dir });
      const marker = path.join(dir, 'ran');
      const hook = path.join(dir, 'hook.sh');
      fs.writeFileSync(hook, `#!/bin/sh\ntouch "${marker}"\n`, { mode: 0o755 });
      execFileSync('git', ['config', 'core.fsmonitor', hook], { cwd: dir });
      fs.writeFileSync(path.join(dir, 'a.txt'), 'a');
      const r = await git(dir, ['status', '--porcelain']);
      expect(r.code).toBe(0);
      expect(r.stdout).toMatch(/a\.txt/);
      expect(fs.existsSync(marker)).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
