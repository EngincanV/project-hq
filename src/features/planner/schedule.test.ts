import type { PlanItem } from './model';
import { cardSchedules } from './schedule';

const TODAY = '2026-11-23';

let n = 0;
const item = (date: string, title: string, project: string | null = 'app', done = false): PlanItem => ({
  key: `${date.slice(0, 7)}/${n}`,
  month: date.slice(0, 7),
  id: String(n++),
  date,
  title,
  project,
  done,
});

describe('cardSchedules', () => {
  it('gives nothing for cards without plan items', () => {
    expect(cardSchedules([], 'app', TODAY).size).toBe(0);
  });

  it('picks today, or else the nearest later day', () => {
    const map = cardSchedules(
      [item('2026-11-23', 'Store art'), item('2026-11-24', 'Icons'), item('2026-12-03', 'Later')],
      'app',
      TODAY,
    );
    expect(map.get('Store art')).toEqual({ date: '2026-11-23', more: 0, overdue: false });
    expect(map.get('Icons')).toEqual({ date: '2026-11-24', more: 0, overdue: false });
    expect(map.get('Later')).toEqual({ date: '2026-12-03', more: 0, overdue: false });
  });

  it('counts the other planned days as +N, past leftovers included, and prefers the nearest day from today on', () => {
    const map = cardSchedules(
      [
        item('2026-11-27', 'Store art'),
        item('2026-11-20', 'Store art'),
        item('2026-11-25', 'Store art'),
        item('2026-11-25', 'Store art'), // the same day twice counts once
      ],
      'app',
      TODAY,
    );
    expect(map.get('Store art')).toEqual({ date: '2026-11-25', more: 2, overdue: false });
  });

  it('is overdue when every open plan item is on an earlier day (showing the latest of them)', () => {
    const map = cardSchedules([item('2026-11-18', 'Late'), item('2026-11-21', 'Late'), item('2026-11-25', 'Late', 'app', true)], 'app', TODAY);
    expect(map.get('Late')).toEqual({ date: '2026-11-21', more: 1, overdue: true });
  });

  it('ignores done items, so a card whose plan items are all done shows nothing', () => {
    const map = cardSchedules([item('2026-11-23', 'Shipped', 'app', true), item('2026-11-26', 'Shipped', 'app', true)], 'app', TODAY);
    expect(map.has('Shipped')).toBe(false);
  });

  it('matches only items of the project with a title (trimmed), not "work on this project" items', () => {
    const map = cardSchedules(
      [item('2026-11-23', 'Store art', 'other'), item('2026-11-23', 'Store art', null), item('2026-11-24', ''), item('2026-11-24', ' Icons ')],
      'app',
      TODAY,
    );
    expect([...map.keys()]).toEqual(['Icons']);
  });
});
