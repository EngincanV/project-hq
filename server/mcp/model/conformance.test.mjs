// Format drift guard: the server's plain-JS models (server/mcp/model/*.mjs) must behave exactly like the app's
// TypeScript reference implementations in src/ on every demo file and on tricky inputs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as tsRoadmap from '../../../src/features/roadmap/model';
import * as tsRoadmapOps from '../../../src/features/roadmap/operations';
import * as tsMilestones from '../../../src/features/project-shared/milestones';
import * as tsPlan from '../../../src/features/planner/model';
import * as tsPlanOps from '../../../src/features/planner/operations';
import * as tsDates from '../../../src/features/planner/dates';
import * as tsProjects from '../../../src/data/projects';
import * as tsTypes from '../../../src/data/types';
import * as tsSlug from '../../../src/data/slug';
import * as tsNotes from '../../../src/features/notes/notes';
import * as roadmap from './roadmap.mjs';
import * as plan from './plan.mjs';
import * as projects from './projects.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const content = path.join(repo, 'content');

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}
const demoFiles = walk(content);
const read = (p) => fs.readFileSync(p, 'utf8');
const roadmaps = demoFiles.filter((f) => f.endsWith(`${path.sep}roadmap.md`));
const plans = demoFiles.filter((f) => /plan[\\/]\d{4}-\d{2}\.md$/.test(f));
const metas = demoFiles.filter((f) => f.endsWith(`${path.sep}project.json`));
const notes = demoFiles.filter((f) => f.includes(`${path.sep}notes${path.sep}`) && f.endsWith('.md'));

const TRICKY = [
  '',
  '\n',
  '# Only a title',
  '# Title\r\n\r\n## Now\r\n- [ ] A\r\n  detail\r\n\r\n- [x] B\r\n',
  '## No final newline\n- [ ] x',
  'intro\n\n```\n## not a heading\n- [ ] not a card\n```\n## Real ##\n- [X] Done card\n  ```\n  code\n  ```\n\n  more\n\nplain para\n* [ ] star bullet\n   + [ ] deep\n    - [ ] too deep\n### Sub\n- [ ]\n- [ ] dup\n- [ ] dup\n',
  '## A\n- [ ] one @v1\n- [ ] two @v1 @v2\n## A\n## \n##\n~~~\n## fenced\n',
];

describe('roadmap model conformance', () => {
  for (const file of [...roadmaps, ...plans]) {
    it(`parse/serialise ${path.relative(content, file)}`, () => {
      const text = read(file);
      const mine = roadmap.parseRoadmap(text);
      expect(mine).toEqual(tsRoadmap.parseRoadmap(text));
      expect(roadmap.serializeRoadmap(mine)).toBe(text);
    });
  }
  it('tricky inputs round-trip identically', () => {
    for (const text of TRICKY) {
      const mine = roadmap.parseRoadmap(text);
      expect(mine).toEqual(tsRoadmap.parseRoadmap(text));
      expect(roadmap.serializeRoadmap(mine)).toBe(tsRoadmap.serializeRoadmap(tsRoadmap.parseRoadmap(text)));
    }
  });
  it('details helpers and starter roadmap match', () => {
    const lines = ['    a', '', '      b', '\tc'];
    expect(roadmap.detailsToText(lines)).toBe(tsRoadmap.detailsToText(lines));
    for (const t of ['x\n\n y\n', '\r\n\r\nz  \r\n', '']) expect(roadmap.textToDetails(t)).toEqual(tsRoadmap.textToDetails(t));
    const starter = { roadmapTitle: 'Roadmap', columns: ['Now', 'Next', 'Later'], firstItem: 'Add your first roadmap item' };
    expect(roadmap.starterRoadmap()).toBe(tsRoadmap.starterRoadmap(starter));
  });
  it('card operations match on every demo roadmap', () => {
    const ids = new Set(['v1.4', 'v1.5', 'v2']);
    for (const text of [...roadmaps.map(read), ...TRICKY]) {
      const mine = roadmap.parseRoadmap(text);
      const ref = tsRoadmap.parseRoadmap(text);
      const cards = mine.columns.flatMap((c) => roadmap.columnCards(c));
      const cols = mine.columns.map((c) => c.id);
      const same = (a, b) => expect(roadmap.serializeRoadmap(a)).toBe(tsRoadmap.serializeRoadmap(b));
      for (const col of [...cols, 'missing#0']) same(roadmap.addCard(mine, col, ' New card '), tsRoadmapOps.addCard(ref, col, ' New card '));
      for (const card of cards) {
        same(roadmap.toggleCard(mine, card.id), tsRoadmapOps.toggleCard(ref, card.id));
        same(roadmap.toggleCard(mine, card.id, true), tsRoadmapOps.toggleCard(ref, card.id, true));
        same(roadmap.editCard(mine, card.id, { title: 'Renamed', details: ['  x'] }), tsRoadmapOps.editCard(ref, card.id, { title: 'Renamed', details: ['  x'] }));
        same(roadmap.deleteCard(mine, card.id), tsRoadmapOps.deleteCard(ref, card.id));
        for (const col of cols) for (const i of [0, 1, 99]) same(roadmap.moveCard(mine, card.id, col, i), tsRoadmapOps.moveCard(ref, card.id, col, i));
        for (const m of ['v1.5', 'v2', null]) same(roadmap.setCardMilestone(mine, card.id, m, ids), tsRoadmapOps.setCardMilestone(ref, card.id, m, ids));
      }
    }
  });
  it('milestone tags split and join the same way', () => {
    const ids = new Set(['v1.5', 'beta']);
    for (const t of ['Ship @v1.5', '@v1.5', 'Mail me@v1.5', 'A @other', 'B\t@beta', 'x @beta @v1.5']) {
      expect(roadmap.splitMilestone(t, ids)).toEqual(tsMilestones.splitMilestone(t, ids));
    }
    for (const [t, m] of [['A', 'v1'], ['', 'v1'], [' B ', null]]) expect(roadmap.joinMilestone(t, m)).toBe(tsMilestones.joinMilestone(t, m));
  });
});

describe('plan model conformance', () => {
  const slugs = new Set(['ledgerbird', 'pebble-quest', 'plantpal']);
  const docs = Object.fromEntries(plans.map((f) => [path.basename(f, '.md'), read(f)]));
  it('items match on every demo month', () => {
    for (const [month, text] of Object.entries(docs)) {
      expect(plan.planItems(plan.parsePlan(text), month, slugs)).toEqual(tsPlan.planItems(tsPlan.parsePlan(text), month, slugs));
    }
  });
  it('operations match on every demo month and on empty files', () => {
    const all = { ...docs, '2027-01': '', '2027-02': '# 2027-02\n\nnotes\n' };
    for (const [month, text] of Object.entries(all)) {
      const mine = plan.parsePlan(text);
      const ref = tsPlan.parsePlan(text);
      const same = (a, b) => expect(plan.serializePlan(a)).toBe(tsPlan.serializePlan(b));
      for (const day of ['01', '15', '23', '28', '30']) {
        const date = `${month}-${day}`;
        if (!plan.isDateKey(date)) continue;
        same(plan.addItem(mine, date, 'New item #ledgerbird'), tsPlanOps.addItem(ref, date, 'New item #ledgerbird'));
        same(plan.addItem(mine, date, 'First', 0), tsPlanOps.addItem(ref, date, 'First', 0));
      }
      const items = plan.planItems(mine, month, slugs);
      for (const item of items) {
        same(plan.toggleItem(mine, item.id, !item.done), tsPlanOps.toggleItem(ref, item.id, !item.done));
        same(plan.setItemText(mine, item.id, 'Edited #plantpal'), tsPlanOps.setItemText(ref, item.id, 'Edited #plantpal'));
        same(plan.deleteItem(mine, item.id), tsPlanOps.deleteItem(ref, item.id));
        for (const to of [`${month}-02`, `${month}-27`, '2031-05-05']) {
          const parsedMine = Object.fromEntries(Object.entries(all).map(([m, t]) => [m, plan.parsePlan(t)]));
          const parsedRef = Object.fromEntries(Object.entries(all).map(([m, t]) => [m, tsPlan.parsePlan(t)]));
          const a = plan.updateItem(parsedMine, { month, id: item.id }, 'Moved', to);
          const b = tsPlanOps.updateItem(parsedRef, { month, id: item.id }, 'Moved', to);
          expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
          for (const m of Object.keys(a)) same(a[m], b[m]);
        }
      }
    }
  });
  it('tags and dates match', () => {
    for (const t of ['Fix #ledgerbird', '#plantpal', 'Talk about #unknown', 'x#ledgerbird']) {
      expect(plan.splitTag(t, slugs)).toEqual(tsPlan.splitTag(t, slugs));
    }
    expect(plan.joinTag(' A ', 'x')).toBe(tsPlan.joinTag(' A ', 'x'));
    for (const d of ['2026-02-29', '2028-02-29', '2026-13-01', '2026-1-1', '2026-12-31']) expect(plan.isDateKey(d)).toBe(tsDates.isDateKey(d));
    for (const n of [-400, -1, 0, 1, 31, 365]) expect(plan.addDays('2026-12-31', n)).toBe(tsDates.addDays('2026-12-31', n));
    expect(plan.monthsBetween('2026-11-30', '2027-02-01')).toEqual(tsDates.monthsBetween('2026-11-30', '2027-02-01'));
    expect(plan.diffDays('2026-01-01', '2027-03-01')).toBe(tsDates.diffDays('2026-01-01', '2027-03-01'));
    expect(plan.addMonths('2026-12', 1)).toBe(tsDates.addMonths('2026-12', 1));
    expect(plan.todayKey(new Date(2026, 0, 5, 23, 59))).toBe(tsDates.todayKey(new Date(2026, 0, 5, 23, 59)));
  });
});

describe('project and note helpers conformance', () => {
  it('parseProjectMeta matches on every demo project.json and tricky inputs', () => {
    const texts = [
      ...metas.map(read),
      '{}', '[]', 'nope', '{"name":" "}',
      '{"name":"X","type":"rocket","status":"done","color":"url(x)","emoji":3,"extra":{"a":1},"milestones":[{"id":"V1","name":"a"},{"id":"v1","name":"b","due":"2026-02-30","x":1},{"id":"v1","name":"dup"}]}',
    ];
    for (const t of texts) expect(projects.parseProjectMeta(t)).toEqual(tsProjects.parseProjectMeta(t));
  });
  it('slugs, modules and starter files match', () => {
    for (const s of ['Rock & Roll', 'Günlük Ödev', '  ', 'Ça va? Ünïcødé', 'x'.repeat(80) + ' y', 'İstanbul ışık']) {
      expect(projects.slugify(s)).toBe(tsSlug.slugify(s));
      expect(projects.uniqueSlug(s, ['rock-roll', 'project'])).toBe(tsSlug.uniqueSlug(s, ['rock-roll', 'project']));
    }
  });
  it('project types, statuses and default modules match for every type', () => {
    // A new type in src/data/types.ts must be added here too, or this fails instead of drifting silently.
    expect([...projects.PROJECT_TYPES]).toEqual([...tsTypes.PROJECT_TYPES]);
    expect([...projects.PROJECT_STATUSES]).toEqual([...tsTypes.PROJECT_STATUSES]);
    for (const t of tsTypes.PROJECT_TYPES) expect(projects.defaultModules(t)).toEqual(tsProjects.defaultModules(t));
    expect(projects.defaultModules('content')).toEqual({ studio: true });
  });
  it('a project.json of every type parses the same way', () => {
    for (const t of [...tsTypes.PROJECT_TYPES, 'unknown']) {
      const text = JSON.stringify({ name: 'X', type: t });
      expect(projects.parseProjectMeta(text)).toEqual(tsProjects.parseProjectMeta(text));
    }
  });
  it('note titles and snippets match on every demo note', () => {
    const texts = [...notes.map(read), '', 'no heading', '# T\n\n---\n> quote **bold** [link](x) ![img](y)\n', '#   Spaced title ##\n' + 'w'.repeat(200)];
    for (const t of texts) {
      expect(projects.noteTitle(t, 'file')).toBe(tsNotes.noteTitle(t, 'file'));
      expect(projects.noteSnippet(t)).toBe(tsNotes.noteSnippet(t));
    }
  });
});
