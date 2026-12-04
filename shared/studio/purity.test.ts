// shared/ runs in the browser and in Node: its modules may import only each other.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return entry.name.endsWith('.mjs') ? [path] : [];
  });
}

describe('shared studio modules', () => {
  const files = sources(root);

  it('are type-checked and documented', () => {
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text.startsWith('// @ts-check\n//'), file).toBe(true);
    }
  });

  it('import nothing but relative .mjs modules', () => {
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/^\s*(?:import|export)\b[^'"]*?from\s+['"]([^'"]+)['"]/gm)) {
        expect(m[1], `${file}: ${m[1]}`).toMatch(/^\.\.?\/.*\.mjs$/);
      }
      expect(text, file).not.toMatch(/\bimport\s*\(/);
      expect(text, file).not.toMatch(/\brequire\s*\(/);
    }
  });

  it('use no Node or DOM globals', () => {
    const banned =
      /\b(?:(?:process|Buffer|window|document|navigator|localStorage|sessionStorage|crypto|globalThis)\.[A-Za-z_]|(?:fetch|setTimeout|setInterval)\s*\(|__dirname|__filename)/;
    for (const file of files) {
      const code = readFileSync(file, 'utf8')
        .replace(/`[^`]*`|'[^'\n]*'|"[^"\n]*"/g, "''") // string contents (kit text) are not code
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
        .join('\n');
      expect(banned.exec(code)?.[0], file).toBeUndefined();
    }
  });

  it('read no clock', () => {
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/Date\.now|new Date\(\)/);
    }
  });
});
