import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEMO_ANCHOR,
  daysBetween,
  prepareDemoRoot,
  shiftDate,
  shiftLessonDates,
  shiftMilestoneDates,
  shiftPlanFiles,
  shiftProductionDates,
} from './demo.mjs';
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

describe('demo Studio date shifting', () => {
  const PRODUCTION = `{
  "schema": 1,
  "title": "Due \\"2026-01-01\\" in the title",
  "created": "2026-11-09",
  "updated": "2026-11-22",
  "due": "2026-12-04",
  "published": "2026-02-30",
  "custom": { "keep": "2026-11-01" },
  "stages": {
    "script": { "state": "approved", "approvedAt": "2026-11-19T17:20:00.000Z", "extra": 1 },
    "edit": { "state": "doing", "approvedAt": "yesterday" }
  },
  "log": [
    { "at": "2026-11-30T23:30:00+02:00", "by": "user", "text": "Late" },
    { "at": "2026-11-20", "by": "agent", "text": "Date only" },
    "junk"
  ]
}
`;

  it('moves production dates in place and keeps everything else byte-identical', () => {
    const out = shiftProductionDates(PRODUCTION, 3);
    expect(out).toBe(
      PRODUCTION.replace('"created": "2026-11-09"', '"created": "2026-11-12"')
        .replace('"updated": "2026-11-22"', '"updated": "2026-11-25"')
        .replace('"due": "2026-12-04"', '"due": "2026-12-07"')
        .replace('"2026-11-19T17:20:00.000Z"', '"2026-11-22T17:20:00.000Z"')
        .replace('"2026-11-30T23:30:00+02:00"', '"2026-12-03T23:30:00+02:00"')
        .replace('"at": "2026-11-20"', '"at": "2026-11-23"'),
    );
    expect(JSON.parse(out).log[1].at).toBe('2026-11-23');
    expect(shiftProductionDates(out, -3)).toBe(PRODUCTION);
  });

  it('falls back to a full rewrite when an in-place patch would move the wrong value', () => {
    // A nested "due" inside a deliverable is not a production date; patching in place would move it too.
    const text = '{"created":"2026-01-01","deliverables":{"main":{"due":"2026-01-05"}}}\n';
    const out = shiftProductionDates(text, 1);
    expect(JSON.parse(out)).toEqual({ created: '2026-01-02', deliverables: { main: { due: '2026-01-05' } } });
    expect(out.endsWith('\n')).toBe(true);
  });

  it('moves lesson dates and leaves undated or odd files alone', () => {
    const lessons = '{\n  "schema": 1,\n  "lessons": [\n    { "id": "l-1", "text": "A", "date": "2026-12-30" },\n    { "id": "l-2", "text": "B" }\n  ]\n}\n';
    expect(shiftLessonDates(lessons, 5)).toBe(lessons.replace('2026-12-30', '2027-01-04'));
    expect(shiftLessonDates(lessons, 0)).toBe(lessons);
    for (const text of ['{ not json', '', 'null', '[1]', '{"lessons": {"date": "2026-01-01"}}', '{"schema":1,"lessons":[]}']) {
      expect(shiftLessonDates(text, 5)).toBe(text);
      expect(shiftProductionDates(text, 5)).toBe(text);
    }
    expect(shiftProductionDates('{"title":"A","due":"soon"}', 5)).toBe('{"title":"A","due":"soon"}');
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

  it('shifts the dated Studio fields of every demo production and lessons file', () => {
    const today = new Date(2027, 0, 10);
    const days = daysBetween(DEMO_ANCHOR, '2027-01-10');
    const root = prepareDemoRoot({ projectDir: PROJECT_DIR, today });
    let productions = 0;
    try {
      for (const slug of fs.readdirSync(path.join(PROJECT_DIR, 'content', 'projects'))) {
        const studio = path.join('content', 'projects', slug, 'studio');
        if (!fs.existsSync(path.join(PROJECT_DIR, studio))) continue;
        const pair = (rel) => [fs.readFileSync(path.join(PROJECT_DIR, rel), 'utf8'), fs.readFileSync(path.join(root, rel), 'utf8')];
        const lessonsFile = path.join(studio, 'lessons.json');
        if (fs.existsSync(path.join(PROJECT_DIR, lessonsFile))) {
          const [source, copy] = pair(lessonsFile);
          expect(copy).toBe(shiftLessonDates(source, days));
          JSON.parse(source).lessons.forEach((l, i) => expect(JSON.parse(copy).lessons[i].date).toBe(shiftDate(l.date, days)));
        }
        const dir = path.join(studio, 'productions');
        if (!fs.existsSync(path.join(PROJECT_DIR, dir))) continue;
        for (const id of fs.readdirSync(path.join(PROJECT_DIR, dir))) {
          const [source, copy] = pair(path.join(dir, id, 'production.json'));
          productions++;
          expect(copy).toBe(shiftProductionDates(source, days));
          const before = JSON.parse(source);
          const after = JSON.parse(copy);
          // In place: the copy differs from the source only in the shifted date strings.
          expect(copy.split('\n').length).toBe(source.split('\n').length);
          expect(after.created).toBe(shiftDate(before.created, days));
          if (before.due) expect(after.due).toBe(shiftDate(before.due, days));
          if (before.published) expect(after.published).toBe(shiftDate(before.published, days));
          for (const [stageId, stage] of Object.entries(before.stages ?? {})) {
            if (stage.approvedAt) {
              expect(after.stages[stageId].approvedAt).toBe(shiftDate(stage.approvedAt.slice(0, 10), days) + stage.approvedAt.slice(10));
            }
          }
          (before.log ?? []).forEach((entry, i) => expect(after.log[i].at.slice(0, 10)).toBe(shiftDate(entry.at.slice(0, 10), days)));
        }
      }
      expect(productions).toBeGreaterThan(0);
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
