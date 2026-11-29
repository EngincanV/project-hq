import type { Milestone } from '../../data';
import {
  activeMilestone,
  countByMilestone,
  formatDay,
  isOverdue,
  joinMilestone,
  milestoneIdFromName,
  milestoneIds,
  milestoneProgress,
  splitMilestone,
  stripMilestone,
  todayDate,
} from './milestones';

const ids = new Set(['v1.5', 'public-beta', 'v2']);

describe('milestoneIdFromName', () => {
  it('lower-cases, keeps dots and dashes the rest', () => {
    expect(milestoneIdFromName('v1.5', [])).toBe('v1.5');
    expect(milestoneIdFromName('Public beta', [])).toBe('public-beta');
    expect(milestoneIdFromName('  Sürüm 2.0 — İlk çıkış! ', [])).toBe('surum-2.0-ilk-cikis');
    expect(milestoneIdFromName('V1.5_rc', [])).toBe('v1.5_rc');
    expect(milestoneIdFromName('.hidden', [])).toBe('hidden');
  });

  it('falls back to "milestone" and makes ids unique', () => {
    expect(milestoneIdFromName('🚀', [])).toBe('milestone');
    expect(milestoneIdFromName('v1.5', ['v1.5'])).toBe('v1.5-2');
    expect(milestoneIdFromName('v1.5', ['v1.5', 'v1.5-2'])).toBe('v1.5-3');
  });
});

describe('splitMilestone / joinMilestone', () => {
  it('splits a known trailing tag', () => {
    expect(splitMilestone('Daily challenge mode @v1.5', ids)).toEqual({ title: 'Daily challenge mode', milestone: 'v1.5' });
    expect(splitMilestone('Beta signup\t@public-beta', ids)).toEqual({ title: 'Beta signup', milestone: 'public-beta' });
    expect(splitMilestone('@v2', ids)).toEqual({ title: '', milestone: 'v2' });
    expect(splitMilestone('Mention @v1.5 then @v2', ids)).toEqual({ title: 'Mention @v1.5 then', milestone: 'v2' });
  });

  it('keeps unknown or non-trailing @words in the title', () => {
    expect(splitMilestone('Ask @alice', ids)).toEqual({ title: 'Ask @alice', milestone: null });
    expect(splitMilestone('@v1.5 first', ids)).toEqual({ title: '@v1.5 first', milestone: null });
    expect(splitMilestone('mail me@v1.5', ids)).toEqual({ title: 'mail me@v1.5', milestone: null });
    expect(splitMilestone('Upper @V2', ids)).toEqual({ title: 'Upper @V2', milestone: null });
    expect(splitMilestone('Anything @v1.5', new Set())).toEqual({ title: 'Anything @v1.5', milestone: null });
    expect(stripMilestone('Plain', ids)).toBe('Plain');
  });

  it('joins title and milestone', () => {
    expect(joinMilestone(' Fix ', 'v1.5')).toBe('Fix @v1.5');
    expect(joinMilestone('', 'v2')).toBe('@v2');
    expect(joinMilestone('Plain ', null)).toBe('Plain');
    const { title, milestone } = splitMilestone(joinMilestone('Ask @alice', 'v2'), ids);
    expect({ title, milestone }).toEqual({ title: 'Ask @alice', milestone: 'v2' });
  });
});

const milestones: Milestone[] = [
  { id: 'v1.4', name: 'v1.4', released: '2026-10-01' },
  { id: 'v1.5', name: 'v1.5', due: '2026-12-15' },
  { id: 'v2', name: 'v2.0' },
];

describe('progress', () => {
  it('counts top-level tagged task lines per milestone', () => {
    const md = [
      '# Roadmap',
      '## Now',
      '- [ ] Daily challenge @v1.5',
      '  - [x] nested @v1.5 (a detail, ignored)',
      '- [x] Haptics @v1.5',
      '* [X] Old thing @v1.4',
      '- [ ] Untagged',
      '- [ ] Ask @alice',
      '```',
      '- [x] in code @v1.5',
      '```',
      '- [ ] @v2',
    ].join('\r\n');
    expect(milestoneProgress(md, milestones)).toEqual({
      'v1.4': { done: 1, total: 1 },
      'v1.5': { done: 1, total: 2 },
      v2: { done: 0, total: 1 },
    });
    expect(milestoneProgress('', milestones).v2).toEqual({ done: 0, total: 0 });
  });

  it('ignores task lines before the first ## heading, like the board', () => {
    const md = '# Roadmap\n- [x] Preamble @v1.5\n```\n## not a heading\n```\n- [ ] Still preamble @v1.5\n## Now\n- [ ] Card @v1.5\n';
    expect(milestoneProgress(md, milestones)['v1.5']).toEqual({ done: 0, total: 1 });
  });

  it('countByMilestone works on card lists', () => {
    expect(countByMilestone([{ title: 'A @v2', done: true }, { title: 'B', done: true }], milestones).v2).toEqual({
      done: 1,
      total: 1,
    });
    expect(milestoneIds(undefined).size).toBe(0);
  });
});

describe('activeMilestone', () => {
  it('picks the open milestone with the earliest due date; no date sorts last', () => {
    expect(activeMilestone(milestones)?.id).toBe('v1.5');
    expect(
      activeMilestone([
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B', due: '2027-01-01' },
        { id: 'c', name: 'C', due: '2026-12-01' },
      ])?.id,
    ).toBe('c');
  });

  it('breaks ties by list order and ignores released ones', () => {
    expect(activeMilestone([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }])?.id).toBe('a');
    expect(
      activeMilestone([
        { id: 'a', name: 'A', due: '2026-12-01' },
        { id: 'b', name: 'B', due: '2026-12-01' },
      ])?.id,
    ).toBe('a');
    expect(activeMilestone([{ id: 'a', name: 'A', due: '2020-01-01', released: '2020-01-02' }])).toBeNull();
    expect(activeMilestone(undefined)).toBeNull();
  });
});

describe('dates', () => {
  it('today, overdue and formatting', () => {
    expect(todayDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(isOverdue({ id: 'a', name: 'A', due: '2026-11-28' }, '2026-11-29')).toBe(true);
    expect(isOverdue({ id: 'a', name: 'A', due: '2026-11-29' }, '2026-11-29')).toBe(false);
    expect(isOverdue({ id: 'a', name: 'A', due: '2026-11-01', released: '2026-11-02' }, '2026-11-29')).toBe(false);
    expect(isOverdue({ id: 'a', name: 'A' }, '2026-11-29')).toBe(false);
    expect(formatDay('2026-12-15', 'en')).toMatch(/Dec/);
    expect(formatDay('soon', 'en')).toBe('soon');
  });
});
