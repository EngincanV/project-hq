import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DEMO_ANCHOR, daysBetween, prepareDemoRoot, shiftDate, shiftMilestoneDates, shiftPlanFiles } from './demo.mjs';
import { PROJECT_DIR } from './env.mjs';

describe('demo plan shifting', () => {
  it('counts and shifts calendar days', () => {
    expect(daysBetween('2026-11-23', '2026-12-01')).toBe(8);
    expect(daysBetween('2026-11-23', '2026-11-01')).toBe(-22);
    expect(shiftDate('2026-11-28', 8)).toBe('2026-12-06');
    expect(shiftDate('2024-03-01', -1)).toBe('2024-02-29');
  });

  it('keeps files untouched for a zero offset', () => {
    const files = { '2026-11.md': '# 2026-11\n\n## 2026-11-23\n- [ ] A\n' };
    expect(shiftPlanFiles(files, 0)).toEqual(files);
  });

  it('moves day sections and regroups them by month', () => {
    const files = {
      '2026-11.md': '# 2026-11\n\n## 2026-11-23\n- [ ] A #x\n  detail\n\n## 2026-11-30\n- [x] B\n',
    };
    expect(shiftPlanFiles(files, 3)).toEqual({
      '2026-11.md': '# 2026-11\n\n## 2026-11-26\n- [ ] A #x\n  detail\n',
      '2026-12.md': '# 2026-12\n\n## 2026-12-03\n- [x] B\n',
    });
  });
});

describe('demo milestone shifting', () => {
  const PROJECT = `{
  "schema": 1,
  "name": "Pebble Quest",
  "future": { "due": "2026-01-01", "note": "[not] {an} array" },
  "milestones": [
    { "id": "v1.4", "name": "v1.4", "due": "2026-11-10", "released": "2026-11-12", "extra": true },
    { "id": "v1.5", "name": "v1.5", "due": "2026-12-18" },
    { "id": "v2", "name": "v2 \\"due\\": \\"2026-01-01\\"" },
    { "id": "bad", "name": "Bad", "due": "2026-02-30", "released": "soon" }
  ],
  "links": []
}
`;

  it('moves due and released dates and leaves everything else byte-identical', () => {
    const out = shiftMilestoneDates(PROJECT, 10);
    expect(out).toBe(
      PROJECT.replace('"due": "2026-11-10", "released": "2026-11-12"', '"due": "2026-11-20", "released": "2026-11-22"').replace(
        '"due": "2026-12-18"',
        '"due": "2026-12-28"',
      ),
    );
    const back = shiftMilestoneDates(out, -10);
    expect(back).toBe(PROJECT);
  });

  it('crosses month and year boundaries', () => {
    const text = '{"name":"A","milestones":[{"id":"a","name":"A","due":"2026-12-30"}]}';
    expect(shiftMilestoneDates(text, 3)).toBe('{"name":"A","milestones":[{"id":"a","name":"A","due":"2027-01-02"}]}');
  });

  it('returns the text unchanged when there is nothing to shift', () => {
    const noMilestones = '{\n  "name": "A",\n  "due": "2026-01-01"\n}\n';
    expect(shiftMilestoneDates(noMilestones, 5)).toBe(noMilestones);
    expect(shiftMilestoneDates(PROJECT, 0)).toBe(PROJECT);
    const undated = '{ "milestones": [{ "id": "a", "name": "A" }, "junk", null] }';
    expect(shiftMilestoneDates(undated, 5)).toBe(undated);
    expect(shiftMilestoneDates('{"milestones": {"due": "2026-01-01"}}', 5)).toBe('{"milestones": {"due": "2026-01-01"}}');
  });

  it('never throws on invalid JSON or odd values', () => {
    for (const text of ['{ not json', '', 'null', '[1,2]', '"str"', '42']) {
      expect(shiftMilestoneDates(text, 5)).toBe(text);
    }
  });

  it('falls back to a full rewrite when the dates cannot be patched in place', () => {
    // A nested "due" inside a milestone is not a milestone date; the in-place patch would move it too.
    const text = '{"milestones":[{"id":"a","name":"A","due":"2026-01-01","meta":{"due":"2026-01-01"}}],"x":1}\n';
    const out = shiftMilestoneDates(text, 1);
    expect(JSON.parse(out)).toEqual({
      milestones: [{ id: 'a', name: 'A', due: '2026-01-02', meta: { due: '2026-01-01' } }],
      x: 1,
    });
    expect(out.endsWith('\n')).toBe(true);
  });
});

describe('prepareDemoRoot', () => {
  it('shifts milestone dates in the copy only', () => {
    const today = new Date(2027, 0, 10);
    const days = daysBetween(DEMO_ANCHOR, '2027-01-10');
    const root = prepareDemoRoot({ projectDir: PROJECT_DIR, today });
    try {
      for (const slug of fs.readdirSync(path.join(PROJECT_DIR, 'content', 'projects'))) {
        const original = path.join(PROJECT_DIR, 'content', 'projects', slug, 'project.json');
        if (!fs.existsSync(original)) continue;
        const source = fs.readFileSync(original, 'utf8');
        const copy = fs.readFileSync(path.join(root, 'content', 'projects', slug, 'project.json'), 'utf8');
        expect(copy).toBe(shiftMilestoneDates(source, days));
        const before = JSON.parse(source).milestones ?? [];
        const after = JSON.parse(copy).milestones ?? [];
        before.forEach((m, i) => {
          if (m.due) expect(after[i].due).toBe(shiftDate(m.due, days));
          if (m.released) expect(after[i].released).toBe(shiftDate(m.released, days));
        });
      }
      const pebble = JSON.parse(fs.readFileSync(path.join(root, 'content', 'projects', 'pebble-quest', 'project.json'), 'utf8'));
      expect(pebble.milestones.find((m) => m.id === 'v1.5').due).toBe(shiftDate('2026-12-18', days));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('copies the bundled demo content and moves the plan to today', () => {
    const root = prepareDemoRoot({ projectDir: PROJECT_DIR, today: new Date(2027, 0, 10) });
    try {
      const projects = fs.readdirSync(path.join(root, 'content', 'projects'));
      expect(projects.length).toBeGreaterThan(0);
      const plan = fs.readdirSync(path.join(root, 'content', 'plan'));
      expect(plan).toContain('2027-01.md');
      expect(fs.readFileSync(path.join(root, 'content', 'plan', '2027-01.md'), 'utf8')).toContain('## 2027-01-10');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
