import type { Project } from '../../data';
import { cardMilestones, openCards, plannedKey, roadmapCards, type BacklogProject } from './useBacklog';

describe('openCards', () => {
  const md = '# R\n\n## Now\n- [ ] Daily challenge @v1.5\n- [x] Done @v1.5\n- [ ] Ask @alice\n- [ ] @v1.5\n- [ ] Plain\n';

  it('splits off the tag of a known milestone, keeps other @words, skips done and empty cards', () => {
    expect(openCards(md, new Set(['v1.5']))).toEqual([
      { title: 'Daily challenge', milestone: 'v1.5' },
      { title: 'Ask @alice', milestone: null },
      { title: 'Plain', milestone: null },
    ]);
    expect(plannedKey('app', openCards(md, new Set(['v1.5']))[0].title)).toBe(plannedKey('app', 'Daily challenge'));
  });

  it('keeps titles as written when the project has no milestones', () => {
    expect(openCards(md).map((c) => c.title)).toEqual(['Daily challenge @v1.5', 'Ask @alice', '@v1.5', 'Plain']);
    expect(openCards(md).every((c) => c.milestone === null)).toBe(true);
  });

  it('roadmapCards keeps done cards with their state', () => {
    expect(roadmapCards(md, new Set(['v1.5'])).filter((c) => c.done)).toEqual([{ title: 'Done', milestone: 'v1.5', done: true }]);
  });
});

describe('cardMilestones', () => {
  const project: Project = {
    slug: 'app',
    meta: {
      schema: 1,
      name: 'App',
      type: 'mobile-app',
      status: 'building',
      milestones: [
        { id: 'v1', name: 'v1.0', released: '2026-10-01' },
        { id: 'v2', name: 'v2.0' },
      ],
    },
  };
  const backlog: BacklogProject[] = [
    {
      project,
      cards: [
        { title: 'Open', milestone: 'v2' },
        { title: 'Plain', milestone: null },
        { title: 'Twice', milestone: null },
      ],
      doneCards: [
        { title: 'Shipped', milestone: 'v1' },
        { title: 'Twice', milestone: 'v2' },
        { title: 'Unknown', milestone: 'nope' },
      ],
    },
  ];

  it('maps open and done cards to their milestone by project and title', () => {
    const map = cardMilestones(backlog);
    expect(map.get(plannedKey('app', 'Open'))?.name).toBe('v2.0');
    expect(map.get(plannedKey('app', 'Shipped'))?.name).toBe('v1.0');
    expect(map.has(plannedKey('app', 'Plain'))).toBe(false);
    expect(map.has(plannedKey('other', 'Open'))).toBe(false);
    // The first card with a title decides; an id the project does not define is no milestone.
    expect(map.has(plannedKey('app', 'Twice'))).toBe(false);
    expect(map.has(plannedKey('app', 'Unknown'))).toBe(false);
  });
});
