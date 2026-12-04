import { DEFAULT_STATUSES, countByFormat, groupBoard } from './board';
import { parseStudioConfig } from './model';
import { config, production } from './testFixtures';
import type { ProductionEntry } from './useProductions';

const studio = parseStudioConfig(JSON.stringify(config()))!;
const entry = (id: string, extra: Record<string, unknown> | null): ProductionEntry => ({
  id,
  path: `projects/show/studio/productions/${id}/production.json`,
  production: extra === null ? null : (production(extra) as never),
});
const active = new Set(DEFAULT_STATUSES);

describe('groupBoard', () => {
  const entries = [
    entry('a', { title: 'Alpha', stage: 'outline', due: '2026-12-20' }),
    entry('b', { title: 'Beta', stage: 'outline', due: '2026-12-10' }),
    entry('c', { title: 'Gamma', stage: 'script' }),
    entry('d', { title: 'Delta', stage: 'gone' }),
    entry('e', { title: 'Echo', format: 'podcast' }),
    entry('f', { title: 'Foxtrot', format: 'clip', stage: 'cut' }),
    entry('g', { title: 'Golf', stage: 'record', status: 'done' }),
    entry('h', null),
  ];

  it('puts productions of the format in the column of their stage, earliest due first', () => {
    const board = groupBoard(entries, studio, 'episode', active);
    expect(board.columns.map((c) => [c.stage.id, c.items.map((i) => i.entry.id)])).toEqual([
      ['outline', ['b', 'a']],
      ['script', ['c']],
      ['record', []],
    ]);
  });

  it('keeps unknown stages, unknown formats and unreadable files in Other', () => {
    const board = groupBoard(entries, studio, 'episode', active);
    expect(board.other.map((i) => [i.entry.id, i.reason])).toEqual([
      ['d', 'unknown_stage'],
      ['e', 'unknown_format'],
      ['h', 'unreadable'],
    ]);
  });

  it('filters by status and shows other formats on their own board', () => {
    expect(groupBoard(entries, studio, 'episode', new Set(['done'])).columns[2].items.map((i) => i.entry.id)).toEqual(['g']);
    expect(groupBoard(entries, studio, 'clip', active).columns[0].items.map((i) => i.entry.id)).toEqual(['f']);
  });

  it('counts productions per format', () => {
    expect(countByFormat(entries, active)).toEqual(new Map([['episode', 4], ['podcast', 1], ['clip', 1]]));
  });
});
